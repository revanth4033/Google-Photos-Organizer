import type { ScannedMedia } from '@/types';

/**
 * Contract between the scanner (Phase 02) and the organiser (Phase 03).
 *
 * The scanner produces `ScannedMedia` records whose `date` field holds the
 * resolved capture date and every candidate considered. Phase 03 may refine
 * dates (EXIF, video container metadata) through date-resolution.ts before
 * organising; the record shape stays the same.
 */
export type ResolvedMedia = ScannedMedia;

export type { TakeoutSidecarData, TakeoutTimestamp } from './sidecar-content';
