import type {
  ChunkReadable,
  DestinationDirectoryLike,
  DestinationFileLike,
  SourceDirectoryLike,
  SourceFileLike,
  WritableLike,
} from '@/lib/filesystem/organise-io';
import type { MediaKind, OrganiseItem, ScannedMedia } from '@/types';
import type { OrganiseItemStore } from '../engine';

/**
 * Test doubles for the organisation engine. Tests only.
 *
 * Source: strictly read-only. Any member other than lookups and reads, and
 * any lookup with `{ create: true }`, throws. File bytes are generated on
 * demand from a seed, so a "large" file costs no memory; every slice read
 * is recorded so tests can check chunk sizes.
 *
 * Destination: an in-memory folder tree with the same commit semantics as
 * Chrome — `getFileHandle({create:true})` makes an empty file, writes go to
 * a temporary buffer, and only `close()` replaces the file's content.
 * Failures can be injected.
 */

// ── Source ──────────────────────────────────────────────────────────────────

export interface FakeSourceFile {
  readonly kind: 'file';
  readonly size: number;
  readonly seed: number;
  /** DOMException name thrown by getFile(). */
  statError?: string;
}

export interface FakeSourceTree {
  readonly [name: string]: FakeSourceFile | FakeSourceTree;
}

export interface SourceStats {
  bytesRead: number;
  largestRead: number;
  reads: number;
}

export function byteAt(seed: number, offset: number): number {
  return (seed * 131 + offset * 7 + (offset >> 8)) & 0xff;
}

export function generateBytes(seed: number, start: number, end: number): Uint8Array {
  const out = new Uint8Array(end - start);
  for (let i = start; i < end; i += 1) out[i - start] = byteAt(seed, i);
  return out;
}

export const sourceFile = (size: number, seed = size): FakeSourceFile => ({ kind: 'file', size, seed });

function isSourceFile(node: FakeSourceFile | FakeSourceTree): node is FakeSourceFile {
  return 'seed' in node && typeof node.seed === 'number';
}

function strict<T extends object>(target: T, allowed: readonly PropertyKey[], label: string): T {
  const set = new Set<PropertyKey>([...allowed, 'then']);
  return new Proxy(target, {
    get(obj, property, receiver) {
      if (!set.has(property)) throw new Error(`Source write/unsupported access: "${String(property)}" on ${label}`);
      return Reflect.get(obj, property, receiver) as unknown;
    },
  });
}

function domError(name: string, message = `Simulated ${name}`): DOMException {
  return new DOMException(message, name);
}

export interface FakeSource {
  readonly root: SourceDirectoryLike;
  readonly stats: SourceStats;
  /** When true, every lookup fails with NotAllowedError (permission revoked). */
  revoked: boolean;
  /** Look up a file node to mutate it (e.g. delete, change size). */
  node(path: string): FakeSourceFile;
  remove(path: string): void;
}

export function createFakeSource(tree: FakeSourceTree): FakeSource {
  const stats: SourceStats = { bytesRead: 0, largestRead: 0, reads: 0 };
  const state = { revoked: false };

  const makeFile = (node: FakeSourceFile, name: string): SourceFileLike =>
    strict<SourceFileLike>(
      {
        getFile() {
          if (state.revoked) return Promise.reject(domError('NotAllowedError'));
          if (node.statError) return Promise.reject(domError(node.statError));
          const size = node.size;
          const file: ChunkReadable = {
            size,
            lastModified: 1_700_000_000_000,
            slice(start, end) {
              return {
                arrayBuffer() {
                  if (state.revoked) return Promise.reject(domError('NotAllowedError'));
                  const bytes = generateBytes(node.seed, start, Math.min(end, size));
                  stats.bytesRead += bytes.byteLength;
                  stats.largestRead = Math.max(stats.largestRead, bytes.byteLength);
                  stats.reads += 1;
                  return Promise.resolve(bytes.buffer as ArrayBuffer);
                },
              };
            },
          };
          return Promise.resolve(file);
        },
      },
      ['getFile'],
      `source file "${name}"`,
    );

  const makeDirectory = (node: FakeSourceTree, name: string): SourceDirectoryLike =>
    strict<SourceDirectoryLike>(
      {
        getDirectoryHandle(child: string, ...rest: unknown[]) {
          if (rest.length > 0) throw new Error(`Source lookup must not pass options (got ${JSON.stringify(rest)})`);
          if (state.revoked) return Promise.reject(domError('NotAllowedError'));
          const found = node[child];
          if (!found) return Promise.reject(domError('NotFoundError'));
          if (isSourceFile(found)) return Promise.reject(domError('TypeMismatchError'));
          return Promise.resolve(makeDirectory(found, child));
        },
        getFileHandle(child: string, ...rest: unknown[]) {
          if (rest.length > 0) throw new Error(`Source lookup must not pass options (got ${JSON.stringify(rest)})`);
          if (state.revoked) return Promise.reject(domError('NotAllowedError'));
          const found = node[child];
          if (!found) return Promise.reject(domError('NotFoundError'));
          if (!isSourceFile(found)) return Promise.reject(domError('TypeMismatchError'));
          return Promise.resolve(makeFile(found, child));
        },
      },
      ['getDirectoryHandle', 'getFileHandle'],
      `source directory "${name}"`,
    );

  const locate = (path: string): { parent: Record<string, FakeSourceFile | FakeSourceTree>; name: string } => {
    const segments = path.split('/');
    const name = segments.pop() ?? '';
    let parent = tree as Record<string, FakeSourceFile | FakeSourceTree>;
    for (const segment of segments) parent = parent[segment] as Record<string, FakeSourceFile | FakeSourceTree>;
    return { parent, name };
  };

  return {
    root: makeDirectory(tree, 'Takeout'),
    stats,
    get revoked() {
      return state.revoked;
    },
    set revoked(value: boolean) {
      state.revoked = value;
    },
    node(path) {
      const { parent, name } = locate(path);
      return parent[name] as FakeSourceFile;
    },
    remove(path) {
      const { parent, name } = locate(path);
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete parent[name];
    },
  };
}

// ── Destination ─────────────────────────────────────────────────────────────

interface DestFile {
  kind: 'file';
  content: Uint8Array;
}
interface DestDir {
  kind: 'directory';
  children: Map<string, DestFile | DestDir>;
}

export interface DestinationFaults {
  /** Fail writes with QuotaExceededError once this many bytes have been written in total. */
  quotaBytes?: number;
  /** Fail every operation with NotAllowedError. */
  revoked?: boolean;
  /** Names whose writes silently corrupt one byte (simulates a bad copy that keeps the size). */
  corrupt?: Set<string>;
  /** Names whose commit silently drops the last byte (simulates a truncated copy). */
  truncate?: Set<string>;
  /** Fail `close()` for these names with a generic error. */
  failClose?: Set<string>;
}

export interface DestinationStats {
  writablesOpened: number;
  maxOpenWritables: number;
  bytesWritten: number;
  removed: string[];
}

export interface FakeDestination {
  readonly root: DestinationDirectoryLike;
  readonly stats: DestinationStats;
  readonly faults: DestinationFaults;
  /** Pre-populate a file (e.g. an existing backup). */
  put(path: string, content: Uint8Array): void;
  read(path: string): Uint8Array | null;
  /** All file paths, sorted. */
  files(): string[];
  /** All folder paths, sorted. */
  folders(): string[];
  remove(path: string): void;
}

export function createFakeDestination(): FakeDestination {
  const root: DestDir = { kind: 'directory', children: new Map() };
  const stats: DestinationStats = { writablesOpened: 0, maxOpenWritables: 0, bytesWritten: 0, removed: [] };
  const faults: DestinationFaults = {};
  let openWritables = 0;
  let totalWritten = 0;

  const key = (name: string) => name.normalize('NFC').toLowerCase(); // macOS: case- and normalisation-insensitive

  function find(dir: DestDir, name: string): [string, DestFile | DestDir] | undefined {
    for (const entry of dir.children) if (key(entry[0]) === key(name)) return entry;
    return undefined;
  }

  const check = () => (faults.revoked ? Promise.reject(domError('NotAllowedError')) : null);

  function makeFile(file: DestFile, name: string, pathLabel: string): DestinationFileLike {
    return {
      getFile() {
        const denied = check();
        if (denied) return denied;
        const snapshot = file.content;
        return Promise.resolve({
          size: snapshot.byteLength,
          lastModified: 1,
          slice: (start: number, end: number) => ({
            arrayBuffer: () => Promise.resolve(snapshot.slice(start, Math.min(end, snapshot.byteLength)).buffer),
          }),
        });
      },
      createWritable() {
        const denied = check();
        if (denied) return denied;
        stats.writablesOpened += 1;
        openWritables += 1;
        stats.maxOpenWritables = Math.max(stats.maxOpenWritables, openWritables);
        const parts: Uint8Array[] = [];
        let done = false;
        const finish = () => {
          if (!done) openWritables -= 1;
          done = true;
        };
        const writable: WritableLike = {
          write(data) {
            if (faults.revoked) return Promise.reject(domError('NotAllowedError'));
            if (faults.quotaBytes !== undefined && totalWritten + data.byteLength > faults.quotaBytes) {
              return Promise.reject(domError('QuotaExceededError'));
            }
            totalWritten += data.byteLength;
            stats.bytesWritten += data.byteLength;
            parts.push(new Uint8Array(data.slice(0)));
            return Promise.resolve();
          },
          close() {
            finish();
            if (faults.revoked) return Promise.reject(domError('NotAllowedError'));
            if (faults.failClose?.has(name)) return Promise.reject(new Error('Simulated close failure'));
            const length = parts.reduce((n, p) => n + p.byteLength, 0);
            let content = new Uint8Array(length);
            let offset = 0;
            for (const p of parts) {
              content.set(p, offset);
              offset += p.byteLength;
            }
            if (faults.corrupt?.has(name) && content.byteLength > 0) content[0] = (content[0] ?? 0) ^ 0xff;
            if (faults.truncate?.has(name)) content = content.slice(0, Math.max(0, content.byteLength - 1));
            file.content = content; // atomic replace
            return Promise.resolve();
          },
          abort() {
            finish();
            return Promise.resolve();
          },
        };
        return Promise.resolve(writable);
      },
      toString: () => pathLabel,
    } as DestinationFileLike;
  }

  function makeDirectory(dir: DestDir, path: string): DestinationDirectoryLike {
    return {
      getDirectoryHandle(name, options) {
        const denied = check();
        if (denied) return denied;
        const found = find(dir, name);
        if (found) {
          if (found[1].kind !== 'directory') return Promise.reject(domError('TypeMismatchError'));
          return Promise.resolve(makeDirectory(found[1], `${path}${found[0]}/`));
        }
        if (!options?.create) return Promise.reject(domError('NotFoundError'));
        const created: DestDir = { kind: 'directory', children: new Map() };
        dir.children.set(name, created);
        return Promise.resolve(makeDirectory(created, `${path}${name}/`));
      },
      getFileHandle(name, options) {
        const denied = check();
        if (denied) return denied;
        const found = find(dir, name);
        if (found) {
          if (found[1].kind !== 'file') return Promise.reject(domError('TypeMismatchError'));
          return Promise.resolve(makeFile(found[1], found[0], `${path}${found[0]}`));
        }
        if (!options?.create) return Promise.reject(domError('NotFoundError'));
        const created: DestFile = { kind: 'file', content: new Uint8Array(0) };
        dir.children.set(name, created);
        return Promise.resolve(makeFile(created, name, `${path}${name}`));
      },
      removeEntry(name) {
        const denied = check();
        if (denied) return denied;
        const found = find(dir, name);
        if (!found) return Promise.reject(domError('NotFoundError'));
        stats.removed.push(`${path}${found[0]}`);
        dir.children.delete(found[0]);
        return Promise.resolve();
      },
      async *values() {
        for (const [name, entry] of dir.children) {
          await Promise.resolve();
          yield { kind: entry.kind, name };
        }
      },
    };
  }

  function walkTo(path: string, create: boolean): { dir: DestDir; name: string } {
    const segments = path.split('/');
    const name = segments.pop() ?? '';
    let dir = root;
    for (const segment of segments) {
      let next = find(dir, segment)?.[1];
      if (!next && create) {
        next = { kind: 'directory', children: new Map() };
        dir.children.set(segment, next);
      }
      if (next?.kind !== 'directory') throw new Error(`No folder ${segment}`);
      dir = next;
    }
    return { dir, name };
  }

  function list(dir: DestDir, prefix: string, files: string[], folders: string[]) {
    for (const [name, entry] of dir.children) {
      if (entry.kind === 'file') files.push(`${prefix}${name}`);
      else {
        folders.push(`${prefix}${name}`);
        list(entry, `${prefix}${name}/`, files, folders);
      }
    }
  }

  return {
    root: makeDirectory(root, ''),
    stats,
    faults,
    put(path, content) {
      const { dir, name } = walkTo(path, true);
      dir.children.set(name, { kind: 'file', content });
    },
    read(path) {
      try {
        const { dir, name } = walkTo(path, false);
        const found = find(dir, name)?.[1];
        return found?.kind === 'file' ? found.content : null;
      } catch {
        return null;
      }
    },
    files() {
      const files: string[] = [];
      list(root, '', files, []);
      return files.sort();
    },
    folders() {
      const folders: string[] = [];
      list(root, '', [], folders);
      return folders.sort();
    },
    remove(path) {
      const { dir, name } = walkTo(path, false);
      dir.children.delete(name);
    },
  };
}

// ── Store and inventory helpers ─────────────────────────────────────────────

export class MemoryItemStore implements OrganiseItemStore {
  readonly items = new Map<number, OrganiseItem>();
  saves = 0;

  constructor(initial: readonly OrganiseItem[] = []) {
    for (const item of initial) this.items.set(item.index, item);
  }

  save(item: OrganiseItem): Promise<void> {
    this.saves += 1;
    this.items.set(item.index, item);
    return Promise.resolve();
  }

  all(): OrganiseItem[] {
    return [...this.items.values()].sort((a, b) => a.index - b.index);
  }
}

/** A scanned media record with just the fields the organiser uses. */
export function scanned(path: string, kind: MediaKind, size: number, year: number | null): ScannedMedia {
  const name = path.split('/').pop() ?? path;
  return {
    path,
    libraryPath: path,
    name,
    extension: name.split('.').pop()?.toLowerCase() ?? '',
    kind,
    size,
    lastModified: 1,
    folderYear: null,
    metadataStatus: 'sidecar',
    sidecarPath: null,
    matchMethod: 'exact',
    sidecarInvalid: false,
    companionPath: null,
    companionReason: null,
    date:
      year === null
        ? { status: 'unknown', source: null, confidence: null, timestamp: null, year: null, original: null, candidates: [] }
        : {
            status: 'resolved',
            source: 'sidecar-photo-taken',
            confidence: 'high',
            timestamp: new Date(year, 5, 15).getTime(),
            year,
            original: 'fixture',
            candidates: [],
          },
  };
}
