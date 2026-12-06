export { findCompanions, type CompanionCandidate, type CompanionMatch } from './companions';
export {
  collectDateCandidates,
  DATE_SOURCE_CONFIDENCE,
  DATE_SOURCE_PRIORITY,
  localYear,
  resolveCaptureDate,
  type DateInputs,
} from './date-resolution';
export { parseFilenameDate } from './filename-date';
export { MAX_SIDECAR_BYTES, parseEpochSeconds, parseTakeoutJson, type ParsedTakeoutJson } from './sidecar-content';
export { matchSidecars, type MatchableMedia, type MatchableSidecar, type MatchResult } from './sidecar-matcher';
export { insertDuplicateCounter, parseSidecarName, type SidecarNameInfo } from './sidecar-names';
export type { ResolvedMedia, TakeoutSidecarData, TakeoutTimestamp } from './types';
