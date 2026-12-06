/**
 * Dormant ZIP input support. Phase 02 switched the primary input to an
 * extracted Takeout folder; these contracts and the tested archive-selection
 * rules are kept so ZIP input can be added back without starting over.
 */
export {
  compareArchives,
  describeRejection,
  findMissingTakeoutParts,
  isZipFileName,
  mergeArchiveSelection,
  parseTakeoutArchiveName,
  totalArchiveBytes,
  type MergeResult,
  type MissingParts,
} from './archive-selection';
export type { ArchiveEntry, ArchiveIndex, ArchiveReader } from './types';
