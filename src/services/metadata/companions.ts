import type { CompanionReason, MediaKind } from '@/types';

/**
 * Some media files legitimately have no sidecar of their own because Google
 * exports one sidecar for a group of related files:
 *
 *   edited copies   IMG_1-edited.jpg            uses IMG_1.jpg's sidecar
 *   motion photos   PXL_1.MP (video part)        uses PXL_1.MP.jpg's sidecar
 *   live photos     IMG_1.MOV                    uses IMG_1.HEIC's sidecar
 *
 * This module finds such a companion in the same library folder. The
 * companion's capture time is used with lower confidence than a file's own
 * sidecar.
 */

export interface CompanionCandidate {
  readonly id: number;
  readonly folder: string;
  readonly name: string;
  readonly kind: MediaKind;
  readonly hasSidecar: boolean;
}

export interface CompanionMatch {
  readonly companionId: number;
  readonly reason: CompanionReason;
}

/** Suffixes Google Photos adds to edited copies, in several languages. */
const EDITED_SUFFIX =
  /^(.*)-(edited|bearbeitet|modifié|modifie|modificato|editado|editada|bewerkt|redigerad|redigeret|redigert|muokattu|edytowane|upravené|upraveno|düzenlendi|編集済み|편집됨|已编辑|已編輯)(\(\d+\))?$/iu;

const nfcLower = (value: string) => value.normalize('NFC').toLowerCase();

function splitName(name: string): { stem: string; extension: string } {
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? { stem: name, extension: '' } : { stem: name.slice(0, dot), extension: name.slice(dot) };
}

export function findCompanions(media: readonly CompanionCandidate[]): Map<number, CompanionMatch> {
  const withSidecar = media.filter((m) => m.hasSidecar);
  const byName = new Map<string, CompanionCandidate>();
  const byStem = new Map<string, CompanionCandidate[]>();
  for (const m of withSidecar) {
    const folder = nfcLower(m.folder);
    byName.set(`${folder}\u0000${nfcLower(m.name)}`, m);
    const stemKey = `${folder}\u0000${nfcLower(splitName(m.name).stem)}`;
    const list = byStem.get(stemKey);
    if (list) list.push(m);
    else byStem.set(stemKey, [m]);
  }

  const result = new Map<number, CompanionMatch>();
  for (const m of media) {
    if (m.hasSidecar) continue;
    const folder = nfcLower(m.folder);
    const { stem, extension } = splitName(m.name);

    // Edited copy → original with the same extension.
    const edited = EDITED_SUFFIX.exec(stem.normalize('NFC'));
    if (edited?.[1]) {
      const original = byName.get(`${folder}\u0000${nfcLower(edited[1] + extension)}`);
      if (original) {
        result.set(m.id, { companionId: original.id, reason: 'edited-copy' });
        continue;
      }
    }

    // Motion photo video part: `X.MP` ↔ `X.MP.jpg`.
    if (m.kind === 'video') {
      const still = ['.jpg', '.jpeg', '.heic']
        .map((ext) => byName.get(`${folder}\u0000${nfcLower(m.name + ext)}`))
        .find((c) => c !== undefined);
      if (still) {
        result.set(m.id, { companionId: still.id, reason: 'motion-photo' });
        continue;
      }
    }

    // Live photo: a video with the same stem as an image that has a sidecar.
    if (m.kind === 'video') {
      const image = byStem.get(`${folder}\u0000${nfcLower(stem)}`)?.find((c) => c.kind === 'image');
      if (image) result.set(m.id, { companionId: image.id, reason: 'live-photo' });
    }
  }
  return result;
}
