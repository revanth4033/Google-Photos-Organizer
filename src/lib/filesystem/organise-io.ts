import { toFileAccessError } from './errors';
import { throwIfAborted } from './source-walker';

/**
 * File operations used by the organisation engine, written against the
 * minimal slice of the File System Access API they need. Real
 * `FileSystemDirectoryHandle`s satisfy these interfaces; tests pass strict
 * in-memory fakes.
 *
 * Source side: lookups only (`getDirectoryHandle` / `getFileHandle` are
 * always called WITHOUT `{ create: true }`) and chunked reads. Nothing here
 * can write to the source.
 *
 * Destination side: creates folders and new files, writes through
 * `createWritable()` (data goes to a temporary file and only replaces the
 * target on `close()`), and never overwrites a file that has content.
 */

/** Bytes read or written per step. Bounds memory per in-flight file. */
export const COPY_CHUNK_BYTES = 8 * 1024 * 1024;

export interface ChunkReadable {
  readonly size: number;
  readonly lastModified: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

export interface SourceFileLike {
  getFile(): Promise<ChunkReadable>;
}

export interface SourceDirectoryLike {
  getDirectoryHandle(name: string): Promise<SourceDirectoryLike>;
  getFileHandle(name: string): Promise<SourceFileLike>;
}

export interface WritableLike {
  write(data: ArrayBuffer): Promise<void>;
  close(): Promise<void>;
  abort(reason?: unknown): Promise<void>;
}

export interface DestinationFileLike {
  getFile(): Promise<ChunkReadable>;
  createWritable(): Promise<WritableLike>;
}

export interface DestinationDirectoryLike {
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DestinationDirectoryLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<DestinationFileLike>;
  removeEntry(name: string): Promise<void>;
  values(): AsyncIterable<{ readonly kind: 'file' | 'directory'; readonly name: string }>;
}

/** Which side of the copy an error came from, so the engine can tell "source file missing" from "destination full". */
export class CopyStageError extends Error {
  readonly side: 'source' | 'destination';
  readonly code: string;

  constructor(side: 'source' | 'destination', error: unknown) {
    const normalised = toFileAccessError(error);
    super(normalised.message, { cause: error });
    this.name = 'CopyStageError';
    this.side = side;
    this.code = normalised.code;
  }
}

function isAbort(error: unknown, signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true && error instanceof DOMException && error.name === 'AbortError';
}

async function stage<T>(side: 'source' | 'destination', signal: AbortSignal | undefined, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isAbort(error, signal) || error instanceof CopyStageError) throw error;
    throw new CopyStageError(side, error);
  }
}

/** Caches directory lookups so each source folder is resolved once, not once per file. */
export class SourceResolver {
  private readonly directories = new Map<string, Promise<SourceDirectoryLike>>();
  private readonly root: SourceDirectoryLike;

  constructor(root: SourceDirectoryLike) {
    this.root = root;
  }

  private directory(segments: readonly string[]): Promise<SourceDirectoryLike> {
    if (segments.length === 0) return Promise.resolve(this.root);
    const key = segments.join('/');
    let cached = this.directories.get(key);
    if (!cached) {
      const parentSegments = segments.slice(0, -1);
      const name = segments[segments.length - 1] ?? '';
      cached = this.directory(parentSegments).then((parent) => parent.getDirectoryHandle(name));
      cached.catch(() => this.directories.delete(key)); // let a later attempt retry
      this.directories.set(key, cached);
    }
    return cached;
  }

  /** Open a source file by its `/`-joined path. Throws CopyStageError('source'). */
  async open(path: string, signal?: AbortSignal): Promise<ChunkReadable> {
    const segments = path.split('/');
    const name = segments.pop() ?? '';
    return stage('source', signal, async () => {
      const directory = await this.directory(segments);
      const handle = await directory.getFileHandle(name);
      return handle.getFile();
    });
  }
}

/** Creates destination folders on demand, once each. */
export class DestinationFolders {
  private readonly folders = new Map<string, Promise<DestinationDirectoryLike>>();
  private readonly root: DestinationDirectoryLike;

  constructor(root: DestinationDirectoryLike) {
    this.root = root;
  }

  get(segments: readonly string[], signal?: AbortSignal): Promise<DestinationDirectoryLike> {
    const key = segments.join('/');
    let cached = this.folders.get(key);
    if (!cached) {
      cached = stage('destination', signal, async () => {
        let directory = this.root;
        for (const segment of segments) directory = await directory.getDirectoryHandle(segment, { create: true });
        return directory;
      });
      cached.catch(() => this.folders.delete(key));
      this.folders.set(key, cached);
    }
    return cached;
  }
}

/** The existing file with this exact name, or null. Never creates anything. */
export async function findExistingFile(directory: DestinationDirectoryLike, name: string): Promise<DestinationFileLike | null> {
  try {
    return await directory.getFileHandle(name);
  } catch (error) {
    if (toFileAccessError(error).code === 'not-found') return null; // NotFound, or a folder with that name (TypeMismatch)
    throw new CopyStageError('destination', error);
  }
}

/** Names of the entries in a destination folder, or an empty list if it doesn't exist. Read-only. */
export async function listFolderNames(root: DestinationDirectoryLike, segments: readonly string[]): Promise<string[]> {
  let directory = root;
  try {
    for (const segment of segments) directory = await directory.getDirectoryHandle(segment);
  } catch (error) {
    if (toFileAccessError(error).code === 'not-found') return [];
    throw toFileAccessError(error);
  }
  const names: string[] = [];
  for await (const entry of directory.values()) names.push(entry.name);
  return names;
}

/** SHA-256 over the list of per-chunk SHA-256 digests. Uses the native WebCrypto digest; memory stays at one chunk. */
export class ChunkedHasher {
  private readonly digests: ArrayBuffer[] = [];

  async add(chunk: ArrayBuffer): Promise<void> {
    this.digests.push(await crypto.subtle.digest('SHA-256', chunk));
  }

  async hex(): Promise<string> {
    const all = new Uint8Array(this.digests.length * 32);
    this.digests.forEach((d, i) => all.set(new Uint8Array(d), i * 32));
    const final = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
    return Array.from(final, (b) => b.toString(16).padStart(2, '0')).join('');
  }
}

export interface CopyOptions {
  readonly signal?: AbortSignal;
  readonly chunkBytes?: number;
  /** Hash the source while copying (checksum verification). */
  readonly hash?: boolean;
  readonly onBytes?: (bytes: number) => void;
}

/**
 * Stream `source` into `target` in fixed-size chunks. Data is written to a
 * temporary file and only becomes visible under the target name when
 * `close()` succeeds. On any failure or cancellation the write is aborted,
 * so a half-written file is never left under the final name.
 * Returns the source checksum when `hash` is set.
 */
export async function copyChunked(source: ChunkReadable, target: DestinationFileLike, options: CopyOptions = {}): Promise<string | null> {
  const { signal, chunkBytes = COPY_CHUNK_BYTES, hash = false, onBytes } = options;
  const hasher = hash ? new ChunkedHasher() : null;
  const writable = await stage('destination', signal, () => target.createWritable());
  try {
    for (let offset = 0; offset < source.size; offset += chunkBytes) {
      throwIfAborted(signal);
      const end = Math.min(offset + chunkBytes, source.size);
      const chunk = await stage('source', signal, () => source.slice(offset, end).arrayBuffer());
      if (chunk.byteLength !== end - offset) {
        throw new CopyStageError('source', new DOMException('The source file changed while it was being copied.', 'NotReadableError'));
      }
      if (hasher) await hasher.add(chunk);
      await stage('destination', signal, () => writable.write(chunk));
      onBytes?.(chunk.byteLength);
    }
    throwIfAborted(signal);
    await stage('destination', signal, () => writable.close());
  } catch (error) {
    await writable.abort(error).catch(() => undefined);
    throw error;
  }
  return hasher ? hasher.hex() : null;
}

/** Checksum of a file, read in chunks. */
export async function checksumChunked(
  file: ChunkReadable,
  side: 'source' | 'destination',
  options: Pick<CopyOptions, 'signal' | 'chunkBytes'> = {},
): Promise<string> {
  const { signal, chunkBytes = COPY_CHUNK_BYTES } = options;
  const hasher = new ChunkedHasher();
  for (let offset = 0; offset < file.size; offset += chunkBytes) {
    throwIfAborted(signal);
    const end = Math.min(offset + chunkBytes, file.size);
    await hasher.add(await stage(side, signal, () => file.slice(offset, end).arrayBuffer()));
  }
  return hasher.hex();
}

/** Stat a destination file (verification). */
export function statDestination(file: DestinationFileLike, signal?: AbortSignal): Promise<ChunkReadable> {
  return stage('destination', signal, () => file.getFile());
}

/** Remove a file — used ONLY for an empty placeholder this run created itself. */
export function removeOwnEmptyFile(directory: DestinationDirectoryLike, name: string): Promise<void> {
  return directory.removeEntry(name);
}
