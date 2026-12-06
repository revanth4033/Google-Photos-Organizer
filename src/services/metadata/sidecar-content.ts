import type { JsonFileKind } from '@/types';

/**
 * Reading the contents of Google Takeout JSON files. Only the fields the
 * scanner needs are extracted; the files themselves are never modified.
 *
 * A typical sidecar:
 *   {
 *     "title": "IMG_20210710_084500.jpg",
 *     "creationTime":   { "timestamp": "1631000000", "formatted": "7 Sept 2021, 07:33:20 UTC" },
 *     "photoTakenTime": { "timestamp": "1625900000", "formatted": "10 Jul 2021, 06:53:20 UTC" },
 *     "geoData": { … }, "url": "…", "googlePhotosOrigin": { … }
 *   }
 * `photoTakenTime` is the capture time (UTC epoch seconds). `creationTime`
 * is when the item was added to Google Photos, NOT when it was taken.
 */

/** Sidecars are a few KB. Anything larger is not read as a sidecar. */
export const MAX_SIDECAR_BYTES = 4 * 1024 * 1024;

export interface TakeoutTimestamp {
  /** Exactly as found in the JSON (stringified if it was a number). */
  readonly raw: string;
  /** Epoch milliseconds, or null when the value is missing, zero or implausible. */
  readonly timestampMs: number | null;
  readonly formatted: string | null;
}

export interface TakeoutSidecarData {
  readonly title: string | null;
  readonly photoTakenTime: TakeoutTimestamp | null;
  readonly creationTime: TakeoutTimestamp | null;
}

export type ParsedTakeoutJson =
  | { readonly ok: true; readonly kind: Exclude<JsonFileKind, 'invalid' | 'unreadable'>; readonly data: TakeoutSidecarData }
  | { readonly ok: false; readonly kind: 'invalid'; readonly error: string };

/** Earliest plausible capture time: 1 Jan 1900. */
const MIN_PLAUSIBLE_MS = Date.UTC(1900, 0, 1);
/** Allow modest clock skew into the future. */
const FUTURE_TOLERANCE_MS = 2 * 24 * 60 * 60 * 1000;

const SIDECAR_FIELDS = ['photoTakenTime', 'creationTime', 'geoData', 'geoDataExif', 'imageViews', 'people'] as const;
const ALBUM_METADATA_NAMES: ReadonlySet<string> = new Set([
  'metadata.json',
  'metadaten.json',
  'métadonnées.json',
  'metadatos.json',
  'metadati.json',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Convert a Takeout epoch-seconds value to milliseconds, rejecting zero and implausible dates. */
export function parseEpochSeconds(value: unknown, now: number = Date.now()): number | null {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!/^\d{1,13}$/.test(text)) return null;
  const seconds = Number(text);
  if (!Number.isSafeInteger(seconds) || seconds <= 0) return null;
  const ms = seconds * 1000;
  if (ms < MIN_PLAUSIBLE_MS || ms > now + FUTURE_TOLERANCE_MS) return null;
  return ms;
}

function readTimestamp(value: unknown, now: number): TakeoutTimestamp | null {
  if (!isRecord(value)) return null;
  const raw = value.timestamp;
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  return {
    raw: String(raw),
    timestampMs: parseEpochSeconds(raw, now),
    formatted: typeof value.formatted === 'string' ? value.formatted : null,
  };
}

function classify(json: Record<string, unknown>, fileName: string): Exclude<JsonFileKind, 'invalid' | 'unreadable'> {
  if (SIDECAR_FIELDS.some((field) => field in json)) return 'media-sidecar';
  const lowerName = fileName.normalize('NFC').toLowerCase().replace(/\(\d+\)(?=\.json$)/, '');
  if ('albumData' in json || ALBUM_METADATA_NAMES.has(lowerName)) return 'album-metadata';
  return 'other';
}

export function parseTakeoutJson(text: string, fileName: string, now: number = Date.now()): ParsedTakeoutJson {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { ok: false, kind: 'invalid', error: error instanceof Error ? error.message : 'Invalid JSON' };
  }
  if (!isRecord(value)) return { ok: false, kind: 'invalid', error: 'Expected a JSON object' };

  return {
    ok: true,
    kind: classify(value, fileName),
    data: {
      title: typeof value.title === 'string' && value.title.length > 0 ? value.title : null,
      photoTakenTime: readTimestamp(value.photoTakenTime, now),
      creationTime: readTimestamp(value.creationTime, now),
    },
  };
}
