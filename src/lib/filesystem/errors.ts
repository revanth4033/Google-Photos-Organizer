export type FileAccessErrorCode =
  | 'aborted' // user dismissed a picker — not an error to surface
  | 'unsupported'
  | 'permission-denied'
  | 'not-found'
  | 'not-readable' // the file exists but its data could not be read (e.g. changed or locked)
  | 'no-space' // the destination disk (or browser quota) is full
  | 'in-use' // another writer holds the file
  | 'security'
  | 'unknown';

/** Normalised error for every File System Access failure. */
export class FileAccessError extends Error {
  readonly code: FileAccessErrorCode;

  constructor(code: FileAccessErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'FileAccessError';
    this.code = code;
  }
}

const DEFAULT_MESSAGES: Record<FileAccessErrorCode, string> = {
  aborted: 'The selection was cancelled.',
  unsupported: 'This browser does not support the required file access features.',
  'permission-denied': 'Permission to access the folder was not granted.',
  'not-found': 'The file or folder could not be found. It may have been moved, renamed or deleted.',
  'not-readable': 'The file could not be read. It may be in use, damaged, or have changed while being read.',
  'no-space': 'There is not enough free space on the destination drive.',
  'in-use': 'The file is being used by another process.',
  security: 'The browser blocked access to this location. System folders cannot be selected.',
  unknown: 'Something went wrong while accessing your files.',
};

/** Map DOMExceptions thrown by File System Access APIs onto FileAccessError codes. */
export function toFileAccessError(error: unknown): FileAccessError {
  if (error instanceof FileAccessError) return error;

  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  const code: FileAccessErrorCode =
    name === 'AbortError'
      ? 'aborted'
      : name === 'NotAllowedError'
        ? 'permission-denied'
        : name === 'NotFoundError'
          ? 'not-found'
          : name === 'SecurityError'
            ? 'security'
            : name === 'TypeMismatchError'
              ? 'not-found'
              : name === 'NotReadableError' || name === 'InvalidStateError'
                ? 'not-readable'
                : name === 'QuotaExceededError'
                  ? 'no-space'
                  : name === 'NoModificationAllowedError'
                    ? 'in-use'
                    : 'unknown';

  return new FileAccessError(code, DEFAULT_MESSAGES[code], { cause: error });
}

export function isAbortError(error: unknown): boolean {
  return error instanceof FileAccessError && error.code === 'aborted';
}

export function unsupportedError(feature: string): FileAccessError {
  return new FileAccessError('unsupported', `${feature} is not supported in this browser. Use Google Chrome on macOS.`);
}
