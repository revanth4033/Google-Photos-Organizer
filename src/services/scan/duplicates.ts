import type { DuplicateNameGroup } from '@/types';

/**
 * Report media files that share a filename (ignoring case and Unicode
 * normalisation) across different folders, e.g. the same photo in
 * `Photos from 2021/` and in an album folder.
 *
 * This is information only. Identical names do not prove identical content
 * (cameras reuse names such as IMG_0001.jpg), so nothing is skipped, merged
 * or deleted. `sameSize` is a hint for a later content-based check.
 */
export function findDuplicateNames(
  files: readonly { readonly name: string; readonly path: string; readonly size: number }[],
): DuplicateNameGroup[] {
  const groups = new Map<string, { path: string; size: number }[]>();
  const firstName = new Map<string, string>();

  for (const file of files) {
    const key = file.name.normalize('NFC').toLowerCase();
    const list = groups.get(key);
    if (list) list.push({ path: file.path, size: file.size });
    else {
      groups.set(key, [{ path: file.path, size: file.size }]);
      firstName.set(key, file.name);
    }
  }

  const result: DuplicateNameGroup[] = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const sorted = list.sort((a, b) => a.path.localeCompare(b.path));
    result.push({
      name: firstName.get(key) ?? key,
      files: sorted,
      sameSize: sorted.every((f) => f.size === sorted[0]?.size),
    });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
