import { isIgnoredDirectoryName } from '@/services/media/registry';
import { toFileAccessError, type FileAccessError } from './errors';

/**
 * Incremental, read-only traversal of a directory tree.
 *
 * The walker is written against the minimal slice of the File System Access
 * API it needs, so `FileSystemDirectoryHandle` satisfies it directly and
 * tests can pass in-memory fakes. It never creates, writes, moves or deletes
 * anything, and it never reads file contents. Each directory is listed
 * exactly once, and entries are yielded as they are listed, so memory use
 * does not depend on folder size.
 */

export interface ReadableFileLike {
  readonly size: number;
  readonly lastModified: number;
  text(): Promise<string>;
}

export interface WalkableFile {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<ReadableFileLike>;
}

export interface WalkableDirectory {
  readonly kind: 'directory';
  readonly name: string;
  values(): AsyncIterable<WalkableDirectory | WalkableFile>;
}

export type WalkEvent =
  /** `path` includes the file name as its last segment. */
  | { readonly type: 'file'; readonly path: readonly string[]; readonly file: WalkableFile }
  /** Emitted when a directory has been fully listed. */
  | { readonly type: 'directory'; readonly path: readonly string[] }
  | { readonly type: 'directory-skipped'; readonly path: readonly string[] }
  | { readonly type: 'directory-error'; readonly path: readonly string[]; readonly error: FileAccessError };

export interface WalkOptions {
  readonly signal?: AbortSignal;
  /** Called before each directory is listed, for progress display. */
  readonly onEnterDirectory?: (path: readonly string[]) => void;
}

export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new DOMException('The scan was cancelled.', 'AbortError');
}

/**
 * Depth-first walk using an explicit stack (no recursion limit). Errors
 * listing a sub-directory are yielded and the walk continues; an error
 * listing the root itself is thrown, since nothing could be scanned.
 */
export async function* walkDirectory(root: WalkableDirectory, options: WalkOptions = {}): AsyncGenerator<WalkEvent> {
  const { signal, onEnterDirectory } = options;
  const stack: { directory: WalkableDirectory; path: readonly string[] }[] = [{ directory: root, path: [] }];

  while (stack.length > 0) {
    throwIfAborted(signal);
    const next = stack.pop();
    if (!next) break;
    const { directory, path } = next;
    onEnterDirectory?.(path);

    try {
      for await (const entry of directory.values()) {
        throwIfAborted(signal);
        const entryPath = [...path, entry.name];
        if (entry.kind === 'directory') {
          if (isIgnoredDirectoryName(entry.name)) yield { type: 'directory-skipped', path: entryPath };
          else stack.push({ directory: entry, path: entryPath });
        } else {
          yield { type: 'file', path: entryPath, file: entry };
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && signal?.aborted) throw error;
      const normalised = toFileAccessError(error);
      if (path.length === 0) throw normalised;
      yield { type: 'directory-error', path, error: normalised };
      continue;
    }
    yield { type: 'directory', path };
  }
}
