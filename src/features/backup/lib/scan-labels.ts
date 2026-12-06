import type { CompanionReason, DateSource, ScanIssueKind } from '@/types';

/** Plain-language labels for scan results. */

export const DATE_SOURCE_LABELS: Record<DateSource, string> = {
  'sidecar-photo-taken': 'Google Photos capture time',
  'companion-photo-taken': 'Capture time of a related file',
  filename: 'Date in the filename',
  'sidecar-creation-time': 'Google Photos upload time',
};

export const COMPANION_LABELS: Record<CompanionReason, string> = {
  'edited-copy': 'Edited copy',
  'motion-photo': 'Motion photo video',
  'live-photo': 'Live photo video',
};

export const ISSUE_LABELS: Record<ScanIssueKind, string> = {
  'directory-unreadable': 'Folder could not be opened',
  'file-unreadable': 'File could not be read',
  'json-invalid': 'Metadata file is not valid JSON',
  'json-unreadable': 'Metadata file could not be read',
  'json-too-large': 'Metadata file is too large',
};

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}
