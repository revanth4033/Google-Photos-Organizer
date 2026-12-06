import type { DateCandidate } from '@/types';

/**
 * Dates embedded in filenames by cameras and apps, for example:
 *   IMG_20210314_093000.jpg                    Android camera
 *   PXL_20220704_181500123.MP                  Pixel (milliseconds after the time)
 *   VID_20220306_141000(1).mp4
 *   20220512_083000(0).jpg                     Samsung
 *   IMG-20220415-WA0007.jpeg                   WhatsApp (date only)
 *   Screenshot_2022-10-05-09-15-45-200_com.example.app.jpg
 *   Screenshot_20221108-193045_Messages.png
 *   Photo 2021-08-14 11.47.58.jpg
 *
 * These are wall-clock times with no time zone, so they are interpreted in
 * the scanning device's local time zone. A filename date is a fallback: it
 * never overrides a Google Photos `photoTakenTime`.
 */

const DATE_PATTERN =
  /(?<!\d)((?:19|20)\d{2})([-_.]?)(0[1-9]|1[0-2])\2(0[1-9]|[12]\d|3[01])(?:[-_ .T]?([01]\d|2[0-3])([-_.:]?)([0-5]\d)\6([0-5]\d))?/u;

/** Earliest year accepted from a filename; digital cameras predate this only rarely. */
const MIN_YEAR = 1990;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function parseFilenameDate(fileName: string, now: number = Date.now()): DateCandidate | null {
  const stem = fileName.normalize('NFC');
  const match = DATE_PATTERN.exec(stem);
  if (!match) return null;

  const [fragment, y, , mo, d, h, , mi, s] = match;
  if (!y || !mo || !d) return null;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  if (year < MIN_YEAR || !isValidCalendarDate(year, month, day)) return null;

  // A date-only match must not be glued to further digits (e.g. part of a long number).
  if (h === undefined) {
    const next = stem.charAt(match.index + fragment.length);
    if (/\d/.test(next)) return null;
  }

  const hasTime = h !== undefined && mi !== undefined && s !== undefined;
  const timestamp = hasTime
    ? new Date(year, month - 1, day, Number(h), Number(mi), Number(s)).getTime()
    : new Date(year, month - 1, day).getTime();
  if (timestamp > now + 24 * 60 * 60 * 1000) return null;

  return {
    source: 'filename',
    timestamp,
    year,
    precision: hasTime ? 'second' : 'day',
    raw: fragment,
  };
}
