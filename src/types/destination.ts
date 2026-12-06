/** Mirrors the File System Access API's PermissionState for a handle. */
export type HandlePermission = 'granted' | 'prompt' | 'denied';

/** Read-only observations about the chosen destination folder. */
export interface DestinationInspection {
  /** True if a `Google Photos Backup` folder already exists inside the destination. */
  readonly hasExistingBackupFolder: boolean;
  /** True if the chosen folder is itself named `Google Photos Backup`. */
  readonly isNamedLikeBackupRoot: boolean;
}

/**
 * The destination folder chosen by the user. Browsers expose only the
 * folder's name, never its absolute path.
 */
export interface DestinationFolder {
  readonly name: string;
  readonly handle: FileSystemDirectoryHandle;
  readonly permission: HandlePermission;
  /** Null until inspected, or when inspection was not possible (no permission). */
  readonly inspection: DestinationInspection | null;
}

export type DestinationState =
  | { readonly status: 'empty' }
  | { readonly status: 'restoring' }
  | { readonly status: 'selected'; readonly folder: DestinationFolder }
  /** A remembered folder that can no longer be found (moved, renamed or deleted). */
  | { readonly status: 'unavailable'; readonly name: string };
