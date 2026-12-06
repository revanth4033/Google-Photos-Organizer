/**
 * Browser filesystem access layer. All File System Access API calls live in
 * this module; React components and stores never call the raw APIs directly.
 */
export { checkArchive, hasZipSignature, type ArchiveCheckResult } from './archive-check';
export { filesToArchiveCandidates, pickArchivesWithFilePicker, ZIP_INPUT_ACCEPT } from './archive-pickers';
export {
  getFolderRelationship,
  inspectDestination,
  pickDestinationDirectory,
  pickSourceDirectory,
  readFileHandleSize,
  showFolderInPicker,
  type ComparableDirectory,
  type FolderRelationship,
} from './directory';
export {
  FileAccessError,
  isAbortError,
  toFileAccessError,
  unsupportedError,
  type FileAccessErrorCode,
} from './errors';
export { listFolderNames, type DestinationDirectoryLike } from './organise-io';
export { queryHandlePermission, requestHandlePermission, type AccessMode } from './permissions';
export {
  throwIfAborted,
  walkDirectory,
  type ReadableFileLike,
  type WalkableDirectory,
  type WalkableFile,
  type WalkEvent,
  type WalkOptions,
} from './source-walker';
