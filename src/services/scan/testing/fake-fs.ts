import type { ReadableFileLike, WalkableDirectory, WalkableFile } from '@/lib/filesystem/source-walker';

/**
 * In-memory stand-ins for FileSystemDirectoryHandle / FileSystemFileHandle,
 * used by tests only.
 *
 * They are strict on purpose:
 * - Handles are wrapped in a Proxy that throws on any member other than the
 *   read-only ones the scanner may use (`kind`, `name`, `values`, `getFile`),
 *   so any attempt to create, write, move or delete fails the test.
 * - Media files refuse to have their contents read, and every read attempt
 *   is counted, so tests can prove the scanner never loads media data.
 */

export interface FakeStats {
  /** Attempts to read the contents of a media (non-JSON) file. */
  mediaContentReads: number;
  /** Successful reads of JSON contents. */
  jsonReads: number;
  /** getFile() calls. */
  statCalls: number;
  /** Directory listings started. */
  listings: number;
}

export type FakeNode = FakeFileNode | FakeDirectoryNode;

export interface FakeFileNode {
  readonly kind: 'file';
  readonly content?: string;
  readonly size?: number;
  readonly lastModified?: number;
  /** DOMException name thrown by getFile(). */
  readonly statError?: string;
  /** DOMException name thrown by text(). */
  readonly readError?: string;
}

export interface FakeDirectoryNode {
  readonly kind: 'directory';
  readonly children: Readonly<Record<string, FakeNode>>;
  /** DOMException name thrown while listing. */
  readonly listError?: string;
}

export interface FakeTree {
  readonly [name: string]: FakeNode | FakeTree;
}

const ALLOWED_FILE_MEMBERS = new Set<PropertyKey>(['kind', 'name', 'getFile', 'then']);
const ALLOWED_DIRECTORY_MEMBERS = new Set<PropertyKey>(['kind', 'name', 'values', 'then']);

function strict<T extends object>(target: T, allowed: ReadonlySet<PropertyKey>, label: string): T {
  return new Proxy(target, {
    get(obj, property, receiver) {
      if (!allowed.has(property)) {
        throw new Error(`Read-only violation: the scanner accessed "${String(property)}" on ${label}`);
      }
      return Reflect.get(obj, property, receiver) as unknown;
    },
  });
}

/** A media file with a given size. Its content can never be read. */
export const mediaFile = (size = 1000, lastModified = 1_700_000_000_000): FakeFileNode => ({ kind: 'file', size, lastModified });

/** A text/JSON file. */
export const textFile = (content: string): FakeFileNode => ({ kind: 'file', content });

/** A Google Takeout sidecar with the usual fields. Timestamps are epoch seconds. */
export function sidecarFile(
  title: string,
  photoTakenSeconds: number | null,
  creationSeconds: number | null = photoTakenSeconds === null ? null : photoTakenSeconds + 86_400,
): FakeFileNode {
  const json: Record<string, unknown> = {
    title,
    description: '',
    imageViews: '3',
    geoData: { latitude: 0, longitude: 0, altitude: 0, latitudeSpan: 0, longitudeSpan: 0 },
    url: 'https://photos.google.com/photo/fixture',
  };
  if (creationSeconds !== null) json.creationTime = { timestamp: String(creationSeconds), formatted: 'fixture' };
  if (photoTakenSeconds !== null) json.photoTakenTime = { timestamp: String(photoTakenSeconds), formatted: 'fixture' };
  return textFile(JSON.stringify(json, null, 2));
}

export const failingFile = (statError: string): FakeFileNode => ({ kind: 'file', size: 10, statError });

export const failingDirectory = (listError: string, children: FakeTree = {}): FakeDirectoryNode => ({
  kind: 'directory',
  children: normalise(children),
  listError,
});

function isNode(value: FakeNode | FakeTree): value is FakeNode {
  return 'kind' in value && (value.kind === 'file' || value.kind === 'directory') && typeof value.kind === 'string';
}

function normalise(tree: FakeTree): Record<string, FakeNode> {
  const result: Record<string, FakeNode> = {};
  for (const [name, value] of Object.entries(tree)) {
    result[name] = isNode(value) ? value : { kind: 'directory', children: normalise(value) };
  }
  return result;
}

function domError(name: string): DOMException {
  return new DOMException(`Simulated ${name}`, name);
}

function makeFile(name: string, node: FakeFileNode, stats: FakeStats): WalkableFile {
  const isJson = name.toLowerCase().endsWith('.json');
  const content = node.content ?? '';
  const size = node.size ?? new TextEncoder().encode(content).byteLength;
  const handle: WalkableFile = {
    kind: 'file',
    name,
    getFile() {
      stats.statCalls += 1;
      if (node.statError) return Promise.reject(domError(node.statError));
      const file: ReadableFileLike = {
        size,
        lastModified: node.lastModified ?? 1_700_000_000_000,
        text() {
          if (!isJson) {
            stats.mediaContentReads += 1;
            return Promise.reject(new Error(`Media content must never be read: ${name}`));
          }
          if (node.readError) return Promise.reject(domError(node.readError));
          stats.jsonReads += 1;
          return Promise.resolve(content);
        },
      };
      return Promise.resolve(file);
    },
  };
  return strict(handle, ALLOWED_FILE_MEMBERS, `file "${name}"`);
}

function makeDirectory(name: string, node: FakeDirectoryNode, stats: FakeStats): WalkableDirectory {
  const handle: WalkableDirectory = {
    kind: 'directory',
    name,
    async *values() {
      stats.listings += 1;
      if (node.listError) throw domError(node.listError);
      for (const [childName, child] of Object.entries(node.children)) {
        await Promise.resolve(); // behave like a real async iterator
        yield child.kind === 'file' ? makeFile(childName, child, stats) : makeDirectory(childName, child, stats);
      }
    },
  };
  return strict(handle, ALLOWED_DIRECTORY_MEMBERS, `directory "${name}"`);
}

export function createFakeDirectory(
  name: string,
  tree: FakeTree,
  options: { listError?: string } = {},
): { root: WalkableDirectory; stats: FakeStats } {
  const stats: FakeStats = { mediaContentReads: 0, jsonReads: 0, statCalls: 0, listings: 0 };
  const node: FakeDirectoryNode = { kind: 'directory', children: normalise(tree), listError: options.listError };
  return { root: makeDirectory(name, node, stats), stats };
}
