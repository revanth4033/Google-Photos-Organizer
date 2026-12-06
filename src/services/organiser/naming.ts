/**
 * File-name collision handling.
 *
 * macOS volumes (APFS, HFS+) are case-insensitive and ignore Unicode
 * normalisation differences by default, so `IMG_1.JPG` and `img_1.jpg`
 * collide. Names are therefore compared through `nameKey`.
 */

export function nameKey(name: string): string {
  return name.normalize('NFC').toLowerCase();
}

/** `IMG_1234.jpg`, 1 → `IMG_1234 (1).jpg`; `README`, 2 → `README (2)`. The original name is otherwise preserved exactly. */
export function withCounter(name: string, counter: number): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return `${name} (${counter})`;
  return `${name.slice(0, dot)} (${counter})${name.slice(dot)}`;
}

/**
 * The original name if it is free, otherwise the lowest-numbered
 * `name (n).ext` that is. `isTaken` receives the candidate name.
 */
export function firstFreeName(name: string, isTaken: (candidate: string) => boolean): string {
  if (!isTaken(name)) return name;
  for (let counter = 1; ; counter += 1) {
    const candidate = withCounter(name, counter);
    if (!isTaken(candidate)) return candidate;
  }
}
