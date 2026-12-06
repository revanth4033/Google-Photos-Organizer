import type { MediaKind } from '@/types';

/**
 * The single source of truth for which files count as photos and videos.
 * Classification is by extension only (case-insensitive). Filenames are
 * never required to follow a camera naming convention such as `IMG_`.
 */

export interface MediaFormat {
  readonly extension: string;
  readonly kind: MediaKind;
  readonly label: string;
  /** Camera RAW formats. */
  readonly raw?: true;
}

const image = (label: string, ...extensions: string[]): MediaFormat[] =>
  extensions.map((extension) => ({ extension, kind: 'image', label }));
const rawImage = (label: string, ...extensions: string[]): MediaFormat[] =>
  extensions.map((extension) => ({ extension, kind: 'image', label, raw: true }));
const video = (label: string, ...extensions: string[]): MediaFormat[] =>
  extensions.map((extension) => ({ extension, kind: 'video', label }));

export const MEDIA_FORMATS: readonly MediaFormat[] = [
  ...image('JPEG', 'jpg', 'jpeg', 'jpe', 'jfif'),
  ...image('PNG', 'png'),
  ...image('GIF', 'gif'),
  ...image('WebP', 'webp'),
  ...image('HEIC / HEIF', 'heic', 'heif'),
  ...image('AVIF', 'avif'),
  ...image('TIFF', 'tif', 'tiff'),
  ...image('BMP', 'bmp'),
  ...rawImage('Adobe DNG', 'dng'),
  ...rawImage('Canon RAW', 'cr2', 'cr3', 'crw'),
  ...rawImage('Nikon RAW', 'nef', 'nrw'),
  ...rawImage('Sony RAW', 'arw', 'srf', 'sr2'),
  ...rawImage('Fujifilm RAW', 'raf'),
  ...rawImage('Olympus RAW', 'orf'),
  ...rawImage('Panasonic RAW', 'rw2'),
  ...rawImage('Pentax RAW', 'pef'),
  ...rawImage('Samsung RAW', 'srw'),
  ...rawImage('Leica RAW', 'rwl'),
  ...rawImage('Other RAW', 'raw', 'x3f', '3fr', 'erf', 'kdc', 'mrw', 'iiq'),
  ...video('MP4', 'mp4'),
  // Google Pixel motion photos export their video part as `NAME.MP` (an MP4 container).
  ...video('Motion photo video', 'mp'),
  ...video('QuickTime', 'mov', 'qt'),
  ...video('MPEG-4 (Apple)', 'm4v'),
  ...video('AVI', 'avi'),
  ...video('Matroska', 'mkv'),
  ...video('3GPP', '3gp', '3g2'),
  ...video('WebM', 'webm'),
  ...video('AVCHD', 'mts', 'm2ts'),
  ...video('MPEG', 'mpg', 'mpeg'),
  ...video('Windows Media', 'wmv'),
  ...video('Flash video', 'flv'),
];

const FORMATS_BY_EXTENSION: ReadonlyMap<string, MediaFormat> = new Map(MEDIA_FORMATS.map((f) => [f.extension, f]));

/**
 * Operating-system and archive-tool artefacts. They are skipped silently
 * (but counted) rather than reported as unsupported files.
 */
const IGNORED_FILE_NAMES: ReadonlySet<string> = new Set([
  '.ds_store',
  'thumbs.db',
  'ehthumbs.db',
  'desktop.ini',
  '.localized',
  'icon\r',
  '.directory',
]);

const IGNORED_DIRECTORY_NAMES: ReadonlySet<string> = new Set([
  '__macosx',
  '.spotlight-v100',
  '.fseventsd',
  '.trashes',
  '.temporaryitems',
  '.documentrevisions-v100',
  '$recycle.bin',
  'system volume information',
]);

export type FileCategory = 'image' | 'video' | 'json' | 'ignored' | 'unsupported';

export interface FileClassification {
  readonly category: FileCategory;
  /** Lower-case extension without the dot; empty when the name has none. */
  readonly extension: string;
  readonly format: MediaFormat | null;
}

/** Lower-case extension of a filename, without the dot. Dotfiles such as `.DS_Store` have none. */
export function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0 || dot === fileName.length - 1) return '';
  return fileName.slice(dot + 1).toLowerCase();
}

export function isIgnoredFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  // `._name` files are AppleDouble metadata written by macOS onto non-Apple volumes.
  return IGNORED_FILE_NAMES.has(lower) || lower.startsWith('._');
}

export function isIgnoredDirectoryName(directoryName: string): boolean {
  return IGNORED_DIRECTORY_NAMES.has(directoryName.toLowerCase());
}

export function getMediaFormat(fileName: string): MediaFormat | null {
  return FORMATS_BY_EXTENSION.get(getExtension(fileName)) ?? null;
}

export function getMediaKind(fileName: string): MediaKind | null {
  return getMediaFormat(fileName)?.kind ?? null;
}

/** Classify a file by its name alone. JSON files are never media. */
export function classifyFileName(fileName: string): FileClassification {
  const extension = getExtension(fileName);
  if (isIgnoredFileName(fileName)) return { category: 'ignored', extension, format: null };
  if (extension === 'json') return { category: 'json', extension, format: null };
  const format = FORMATS_BY_EXTENSION.get(extension) ?? null;
  if (format) return { category: format.kind, extension, format };
  return { category: 'unsupported', extension, format: null };
}
