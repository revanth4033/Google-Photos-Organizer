import type { HandlePermission } from './destination';

/**
 * The extracted Google Takeout folder chosen by the user. It is only ever
 * read: nothing inside it is created, modified, moved or deleted.
 */
export interface SourceFolder {
  readonly name: string;
  readonly handle: FileSystemDirectoryHandle;
  /** Read permission. */
  readonly permission: HandlePermission;
}

export type SourceState =
  | { readonly status: 'empty' }
  | { readonly status: 'restoring' }
  | { readonly status: 'selected'; readonly folder: SourceFolder }
  /** A remembered folder that can no longer be found (moved, renamed or deleted). */
  | { readonly status: 'unavailable'; readonly name: string };
