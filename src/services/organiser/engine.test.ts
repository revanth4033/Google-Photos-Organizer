import { describe, expect, it } from 'vitest';
import type { ConflictPolicy, OrganiseItem, OrganiseProgress, ScannedMedia, VerificationLevel } from '@/types';
import { runOrganisation, type OrganiseRunOutcome } from './engine';
import { nameKey } from './naming';
import { folderKey, planOrganisation, type ExistingNames } from './plan';
import { countItems } from './summary';
import {
  createFakeDestination,
  createFakeSource,
  generateBytes,
  MemoryItemStore,
  scanned,
  sourceFile,
  type FakeDestination,
  type FakeSource,
  type FakeSourceTree,
} from './testing/fake-copy-fs';

const KB = 1024;
const MB = 1024 * KB;
/** Small chunks so multi-chunk paths are exercised with small fixtures. */
const CHUNK = 64 * KB;

const P = 'Takeout/Google Photos';

/** Source tree + matching scan records. Sizes are exact; contents are generated per seed. */
function fixture() {
  const tree: FakeSourceTree = {
    Takeout: {
      'Google Photos': {
        'Photos from 2020': { 'IMG_20200505_101010.jpg': sourceFile(10 * KB, 1) },
        'Photos from 2021': {
          'IMG_20211120_111500.jpg': sourceFile(300 * KB, 2), // multi-chunk image
          'beach🌊.mp4': sourceFile(1 * MB + 123, 3), // multi-chunk video, emoji name
          'Ünïcödé fötö.HEIC': sourceFile(50 * KB, 4),
          'scan.TIFF': sourceFile(70 * KB, 5),
        },
        'Photos from 2022': {
          'VID_20220306_141000.mp4': sourceFile(2 * MB, 6),
          'IMG-20220415-WA0007.jpeg': sourceFile(3 * KB, 7),
          'sticker.webp': sourceFile(1 * KB, 8),
          'empty.png': sourceFile(0, 9),
        },
      },
    },
  };
  const media: ScannedMedia[] = [
    scanned(`${P}/Photos from 2020/IMG_20200505_101010.jpg`, 'image', 10 * KB, 2020),
    scanned(`${P}/Photos from 2021/IMG_20211120_111500.jpg`, 'image', 300 * KB, 2021),
    scanned(`${P}/Photos from 2021/beach🌊.mp4`, 'video', 1 * MB + 123, 2021),
    scanned(`${P}/Photos from 2021/Ünïcödé fötö.HEIC`, 'image', 50 * KB, 2021),
    scanned(`${P}/Photos from 2021/scan.TIFF`, 'image', 70 * KB, 2021),
    scanned(`${P}/Photos from 2022/VID_20220306_141000.mp4`, 'video', 2 * MB, 2022),
    scanned(`${P}/Photos from 2022/IMG-20220415-WA0007.jpeg`, 'image', 3 * KB, 2022),
    scanned(`${P}/Photos from 2022/sticker.webp`, 'image', 1 * KB, null),
    scanned(`${P}/Photos from 2022/empty.png`, 'image', 0, 2022),
  ];
  return { tree, media };
}

interface Run {
  source: FakeSource;
  destination: FakeDestination;
  store: MemoryItemStore;
  outcome: OrganiseRunOutcome;
  progress: OrganiseProgress[];
}

async function organise(
  options: {
    tree?: FakeSourceTree;
    media?: ScannedMedia[];
    source?: FakeSource;
    destination?: FakeDestination;
    store?: MemoryItemStore;
    existing?: ExistingNames;
    verification?: VerificationLevel;
    conflictPolicy?: ConflictPolicy;
    signal?: AbortSignal;
    onProgress?: (p: OrganiseProgress) => void;
    concurrency?: number;
  } = {},
): Promise<Run> {
  const base = fixture();
  const source = options.source ?? createFakeSource(options.tree ?? base.tree);
  const destination = options.destination ?? createFakeDestination();
  const store = options.store ?? new MemoryItemStore(planOrganisation('s1', options.media ?? base.media, options.existing ?? new Map()));
  const progress: OrganiseProgress[] = [];
  const outcome = await runOrganisation({
    source: source.root,
    destination: destination.root,
    items: store.all(),
    store,
    verification: options.verification ?? 'size',
    conflictPolicy: options.conflictPolicy ?? 'keep-both',
    signal: options.signal,
    chunkBytes: CHUNK,
    concurrency: options.concurrency ?? 3,
    progressIntervalMs: 0,
    onProgress: (p) => {
      progress.push(p);
      options.onProgress?.(p);
    },
  });
  return { source, destination, store, outcome, progress };
}

const ROOT = 'Google Photos Backup';
const expectedBytes = (seed: number, size: number) => generateBytes(seed, 0, size);

describe('organise — folder structure and copying', () => {
  it('creates year/Images|Videos folders only where there are files, plus Unknown Date when needed', async () => {
    const { destination, outcome } = await organise();
    expect(outcome.status).toBe('finished');
    expect(destination.folders()).toEqual([
      ROOT,
      `${ROOT}/2020`,
      `${ROOT}/2020/Images`,
      `${ROOT}/2021`,
      `${ROOT}/2021/Images`,
      `${ROOT}/2021/Videos`,
      `${ROOT}/2022`,
      `${ROOT}/2022/Images`,
      `${ROOT}/2022/Videos`,
      `${ROOT}/Unknown Date`,
      `${ROOT}/Unknown Date/Images`,
    ]);
    expect(destination.files()).toEqual([
      `${ROOT}/2020/Images/IMG_20200505_101010.jpg`,
      `${ROOT}/2021/Images/IMG_20211120_111500.jpg`,
      `${ROOT}/2021/Images/scan.TIFF`,
      `${ROOT}/2021/Images/Ünïcödé fötö.HEIC`,
      `${ROOT}/2021/Videos/beach🌊.mp4`,
      `${ROOT}/2022/Images/IMG-20220415-WA0007.jpeg`,
      `${ROOT}/2022/Images/empty.png`,
      `${ROOT}/2022/Videos/VID_20220306_141000.mp4`,
      `${ROOT}/Unknown Date/Images/sticker.webp`,
    ]);
  });

  it('copies every byte exactly, keeping names, extensions, Unicode and emoji', async () => {
    const { destination, store } = await organise();
    const check: [string, number, number][] = [
      [`${ROOT}/2021/Videos/beach🌊.mp4`, 3, 1 * MB + 123],
      [`${ROOT}/2022/Videos/VID_20220306_141000.mp4`, 6, 2 * MB],
      [`${ROOT}/2021/Images/Ünïcödé fötö.HEIC`, 4, 50 * KB],
      [`${ROOT}/2021/Images/IMG_20211120_111500.jpg`, 2, 300 * KB],
      [`${ROOT}/2022/Images/empty.png`, 9, 0],
    ];
    for (const [path, seed, size] of check) expect(destination.read(path)).toEqual(expectedBytes(seed, size));
    expect(store.all().every((i) => i.status === 'verified' && i.error === null)).toBe(true);
    expect(countItems(store.all())).toMatchObject({ copiedFiles: 9, copiedImages: 7, copiedVideos: 2, failedFiles: 0, pendingFiles: 0 });
  });

  it('reads and writes in bounded chunks (no whole-file buffering) and copies a few files at a time', async () => {
    const { source, destination } = await organise({ concurrency: 2 });
    expect(source.stats.largestRead).toBeLessThanOrEqual(CHUNK);
    expect(source.stats.reads).toBeGreaterThan(40); // the 2 MB file alone is 32 chunks
    expect(destination.stats.maxOpenWritables).toBeLessThanOrEqual(2);
  });

  it('handles large files: a 200 MB video is streamed with 8 MB chunks', async () => {
    const size = 200 * MB + 7;
    const source = createFakeSource({ v: { 'big.mov': sourceFile(size, 42) } });
    const destination = createFakeDestination();
    const store = new MemoryItemStore(planOrganisation('s', [scanned('v/big.mov', 'video', size, 2022)], new Map()));
    const outcome = await runOrganisation({
      source: source.root,
      destination: destination.root,
      items: store.all(),
      store,
      verification: 'size',
      conflictPolicy: 'keep-both',
    });
    expect(outcome.status).toBe('finished');
    expect(source.stats.largestRead).toBe(8 * MB);
    const written = destination.read(`${ROOT}/2022/Videos/big.mov`);
    expect(written?.byteLength).toBe(size);
    expect(written?.subarray(size - 1000)).toEqual(generateBytes(42, size - 1000, size));
  }, 60_000);

  it('never writes to the source (the fake source throws on any write or create)', async () => {
    // The strict fake would throw on getFileHandle(name, {create}), createWritable, removeEntry, move…
    const { outcome, store } = await organise();
    expect(outcome.status).toBe('finished');
    expect(store.all().every((i) => i.error === null)).toBe(true);
  });
});

describe('organise — destination safety', () => {
  it('never overwrites an existing file: the new copy gets a numbered name', async () => {
    const destination = createFakeDestination();
    const original = new Uint8Array([1, 2, 3]);
    destination.put(`${ROOT}/2021/Videos/beach🌊.mp4`, original);
    const existing: ExistingNames = new Map([[folderKey([ROOT, '2021', 'Videos']), new Set([nameKey('beach🌊.mp4')])]]);
    const { store } = await organise({ destination, existing });

    expect(destination.read(`${ROOT}/2021/Videos/beach🌊.mp4`)).toEqual(original);
    expect(destination.read(`${ROOT}/2021/Videos/beach🌊 (1).mp4`)).toEqual(expectedBytes(3, 1 * MB + 123));
    expect(store.all().find((i) => i.name === 'beach🌊.mp4')).toMatchObject({ renamed: true, existedInDestination: true, status: 'verified' });
    expect(destination.stats.removed).toEqual([]);
  });

  it('also avoids files that appeared after planning (checked again right before writing)', async () => {
    const destination = createFakeDestination();
    destination.put(`${ROOT}/2020/Images/IMG_20200505_101010.jpg`, new Uint8Array([9]));
    const { store } = await organise({ destination }); // planned without knowing about it
    expect(destination.read(`${ROOT}/2020/Images/IMG_20200505_101010.jpg`)).toEqual(new Uint8Array([9]));
    expect(store.all()[0]).toMatchObject({ targetName: 'IMG_20200505_101010 (1).jpg', renamed: true, status: 'verified' });
  });

  it('treats names that differ only in case as the same file, as macOS does', async () => {
    const destination = createFakeDestination();
    destination.put(`${ROOT}/2021/Images/scan.tiff`, new Uint8Array([7]));
    const { store } = await organise({ destination });
    expect(destination.read(`${ROOT}/2021/Images/scan.tiff`)).toEqual(new Uint8Array([7]));
    expect(store.all().find((i) => i.name === 'scan.TIFF')?.targetName).toBe('scan (1).TIFF');
  });

  it('skip-if-identical works when the plan already knew the names were taken (the real flow)', async () => {
    const destination = createFakeDestination();
    destination.put(`${ROOT}/2021/Videos/beach🌊.mp4`, expectedBytes(3, 1 * MB + 123)); // identical
    destination.put(`${ROOT}/2021/Images/scan.TIFF`, new Uint8Array([1, 2, 3])); // different
    const existing: ExistingNames = new Map([
      [folderKey([ROOT, '2021', 'Videos']), new Set([nameKey('beach🌊.mp4')])],
      [folderKey([ROOT, '2021', 'Images']), new Set([nameKey('scan.TIFF')])],
    ]);
    const { store } = await organise({ destination, existing, conflictPolicy: 'skip-if-identical' });
    expect(store.all().find((i) => i.name === 'beach🌊.mp4')).toMatchObject({ status: 'skipped', targetName: 'beach🌊.mp4', renamed: false });
    expect(store.all().find((i) => i.name === 'scan.TIFF')).toMatchObject({ status: 'verified', targetName: 'scan (1).TIFF' });
    expect(destination.files().filter((f) => f.includes('beach'))).toEqual([`${ROOT}/2021/Videos/beach🌊.mp4`]);
  });

  it('running twice into the same destination with skip-if-identical copies nothing again', async () => {
    const destination = createFakeDestination();
    await organise({ destination });
    const before = destination.files();
    const names = new Map<string, Set<string>>();
    for (const path of before) {
      const segments = path.split('/');
      const name = segments.pop() ?? '';
      const key = folderKey(segments);
      names.set(key, (names.get(key) ?? new Set()).add(nameKey(name)));
    }
    const second = await organise({ destination, existing: names, conflictPolicy: 'skip-if-identical' });
    expect(countItems(second.store.all())).toMatchObject({ skippedFiles: 9, copiedFiles: 0 });
    expect(destination.files()).toEqual(before);
  });

  it('skip-if-identical also recognises numbered copies from an earlier run', async () => {
    const tree: FakeSourceTree = { A: { 'IMG_1.jpg': sourceFile(5000, 1) }, B: { 'IMG_1.jpg': sourceFile(5001, 2) } };
    const media = [scanned('A/IMG_1.jpg', 'image', 5000, 2021), scanned('B/IMG_1.jpg', 'image', 5001, 2021)];
    const destination = createFakeDestination();
    const first = await organise({ tree, media, destination });
    expect(first.store.all().map((i) => i.targetName)).toEqual(['IMG_1.jpg', 'IMG_1 (1).jpg']);

    const existing: ExistingNames = new Map([[folderKey([ROOT, '2021', 'Images']), new Set(['img_1.jpg', 'img_1 (1).jpg'])]]);
    const second = await organise({ tree, media, destination, existing, conflictPolicy: 'skip-if-identical' });
    expect(second.store.all().map((i) => [i.status, i.targetName])).toEqual([
      ['skipped', 'IMG_1.jpg'],
      ['skipped', 'IMG_1 (1).jpg'],
    ]);
    expect(destination.files()).toEqual([`${ROOT}/2021/Images/IMG_1 (1).jpg`, `${ROOT}/2021/Images/IMG_1.jpg`]);
  });

  it('skip-if-identical skips only byte-identical files; same name but different content is kept', async () => {
    const destination = createFakeDestination();
    destination.put(`${ROOT}/2021/Videos/beach🌊.mp4`, expectedBytes(3, 1 * MB + 123)); // identical
    const different = expectedBytes(2, 300 * KB);
    different[100] = (different[100] ?? 0) ^ 1;
    destination.put(`${ROOT}/2021/Images/IMG_20211120_111500.jpg`, different); // same size, different content
    const { store } = await organise({ destination, conflictPolicy: 'skip-if-identical' });

    expect(store.all().find((i) => i.name === 'beach🌊.mp4')).toMatchObject({ status: 'skipped', skipReason: 'identical-exists' });
    expect(store.all().find((i) => i.name === 'IMG_20211120_111500.jpg')).toMatchObject({
      status: 'verified',
      targetName: 'IMG_20211120_111500 (1).jpg',
    });
    expect(destination.files().filter((f) => f.includes('beach'))).toEqual([`${ROOT}/2021/Videos/beach🌊.mp4`]);
    expect(countItems(store.all())).toMatchObject({ copiedFiles: 8, skippedFiles: 1 });
  });
});

describe('organise — failures and verification', () => {
  it('records a missing source file as failed and carries on', async () => {
    const source = createFakeSource(fixture().tree);
    source.remove(`${P}/Photos from 2021/scan.TIFF`);
    const { store, outcome, destination } = await organise({ source });
    expect(outcome.status).toBe('finished');
    expect(store.all().find((i) => i.name === 'scan.TIFF')).toMatchObject({ status: 'failed', error: { code: 'not-found' } });
    expect(countItems(store.all())).toMatchObject({ copiedFiles: 8, failedFiles: 1 });
    expect(destination.files().some((f) => f.includes('scan'))).toBe(false); // no empty placeholder left behind
  });

  it('detects a source file that changed since the scan', async () => {
    const source = createFakeSource(fixture().tree);
    const node = source.node(`${P}/Photos from 2022/sticker.webp`);
    Object.assign(node, { size: node.size + 5 });
    const { store } = await organise({ source });
    expect(store.all().find((i) => i.name === 'sticker.webp')).toMatchObject({ status: 'failed', error: { code: 'source-changed' } });
  });

  it('size verification catches a truncated copy and leaves it in place (never deletes content)', async () => {
    const destination = createFakeDestination();
    destination.faults.truncate = new Set(['IMG_20211120_111500.jpg']);
    const { store } = await organise({ destination });
    expect(store.all().find((i) => i.name === 'IMG_20211120_111500.jpg')).toMatchObject({ status: 'failed', error: { code: 'size-mismatch' } });
    expect(destination.read(`${ROOT}/2021/Images/IMG_20211120_111500.jpg`)?.byteLength).toBe(300 * KB - 1);
    expect(destination.stats.removed).toEqual([]);
  });

  it('checksum verification catches corruption that size checks cannot', async () => {
    const sizeOnly = createFakeDestination();
    sizeOnly.faults.corrupt = new Set(['beach🌊.mp4']);
    const a = await organise({ destination: sizeOnly, verification: 'size' });
    expect(a.store.all().find((i) => i.name === 'beach🌊.mp4')?.status).toBe('verified'); // the limit of size checks

    const withChecksum = createFakeDestination();
    withChecksum.faults.corrupt = new Set(['beach🌊.mp4']);
    const b = await organise({ destination: withChecksum, verification: 'checksum' });
    expect(b.store.all().find((i) => i.name === 'beach🌊.mp4')).toMatchObject({ status: 'failed', error: { code: 'checksum-mismatch' } });
    const good = b.store.all().find((i) => i.name === 'VID_20220306_141000.mp4');
    expect(good?.status).toBe('verified');
    expect(good?.checksum).toMatch(/^[0-9a-f]{64}$/);
  });

  it('a failed write leaves no committed file and no empty placeholder', async () => {
    const destination = createFakeDestination();
    destination.faults.failClose = new Set(['sticker.webp']);
    const { store } = await organise({ destination });
    expect(store.all().find((i) => i.name === 'sticker.webp')?.status).toBe('failed');
    expect(destination.files().some((f) => f.includes('sticker'))).toBe(false);
    expect(destination.stats.removed).toEqual([`${ROOT}/Unknown Date/Images/sticker.webp`]); // only its own empty placeholder
  });
});

describe('organise — stopping, cancelling and resuming', () => {
  it('stops when the disk is full, then resumes without duplicating or recopying', async () => {
    const destination = createFakeDestination();
    destination.faults.quotaBytes = 1 * MB;
    const store = new MemoryItemStore(planOrganisation('s1', fixture().media, new Map()));
    const first = await organise({ destination, store, concurrency: 1 });
    expect(first.outcome).toMatchObject({ status: 'stopped', reason: 'no-space' });
    const afterFirst = countItems(store.all());
    expect(afterFirst.copiedFiles).toBeGreaterThan(0);
    expect(afterFirst.copiedFiles).toBeLessThan(9);
    expect(destination.files().every((f) => (destination.read(f)?.byteLength ?? 0) > 0 || f.endsWith('empty.png'))).toBe(true);

    const verifiedBefore = store.all().filter((i) => i.status === 'verified').map((i) => i.index);
    const writablesBefore = destination.stats.writablesOpened;
    destination.faults.quotaBytes = undefined; // space freed
    const second = await organise({ destination, store, concurrency: 1 });
    expect(second.outcome.status).toBe('finished');
    expect(countItems(store.all())).toMatchObject({ copiedFiles: 9, failedFiles: 0, renamedFiles: 0 });
    expect(destination.files()).toHaveLength(9); // no "(1)" duplicates
    expect(destination.stats.writablesOpened - writablesBefore).toBe(9 - verifiedBefore.length); // verified files not recopied
  });

  it('stops when destination access is revoked, and resumes after reconnecting', async () => {
    const destination = createFakeDestination();
    const store = new MemoryItemStore(planOrganisation('s1', fixture().media, new Map()));
    let revoked = false;
    const first = await organise({
      destination,
      store,
      concurrency: 1,
      onProgress: (p) => {
        if (!revoked && p.copiedFiles >= 3) {
          revoked = true;
          destination.faults.revoked = true;
        }
      },
    });
    expect(first.outcome).toMatchObject({ status: 'stopped', reason: 'destination-permission' });
    expect(countItems(store.all()).failedFiles).toBe(0); // nothing is blamed on individual files

    destination.faults.revoked = false;
    const second = await organise({ destination, store });
    expect(second.outcome.status).toBe('finished');
    expect(countItems(store.all())).toMatchObject({ copiedFiles: 9, renamedFiles: 0 });
    expect(destination.files()).toHaveLength(9);
  });

  it('stops when source access is revoked', async () => {
    const source = createFakeSource(fixture().tree);
    source.revoked = true;
    const { outcome } = await organise({ source });
    expect(outcome).toMatchObject({ status: 'stopped', reason: 'source-permission' });
  });

  it('cancels cleanly: nothing half-written is committed, and resume finishes the rest', async () => {
    const destination = createFakeDestination();
    const store = new MemoryItemStore(planOrganisation('s1', fixture().media, new Map()));
    const controller = new AbortController();
    const first = await organise({
      destination,
      store,
      concurrency: 1,
      signal: controller.signal,
      onProgress: (p) => {
        if (p.copiedFiles >= 2 && p.bytesDone > p.copiedBytes) controller.abort(); // mid-file
      },
    });
    expect(first.outcome.status).toBe('cancelled');
    for (const item of store.all()) {
      const written = destination.read([...item.targetFolder, item.targetName].join('/'));
      if (item.status === 'verified') expect(written?.byteLength).toBe(item.size);
      else expect(written === null || written.byteLength === 0).toBe(true);
    }

    const second = await organise({ destination, store });
    expect(second.outcome.status).toBe('finished');
    expect(countItems(store.all())).toMatchObject({ copiedFiles: 9, renamedFiles: 0 });
    expect(destination.files()).toHaveLength(9);
  });

  it('recovers a tab that closed after a copy was committed but before it was recorded', async () => {
    const destination = createFakeDestination();
    const [planned] = planOrganisation('s1', [fixture().media[2] as ScannedMedia], new Map());
    if (!planned) throw new Error('no item');
    destination.put(`${ROOT}/2021/Videos/beach🌊.mp4`, expectedBytes(3, 1 * MB + 123));
    const store = new MemoryItemStore([{ ...planned, status: 'copying', attempts: 1 }]);
    const { outcome } = await organise({ destination, store, verification: 'checksum' });
    expect(outcome.status).toBe('finished');
    expect(store.all()[0]).toMatchObject({ status: 'verified', targetName: 'beach🌊.mp4', renamed: false });
    expect(destination.stats.writablesOpened).toBe(0); // verified, not copied again
  });

  it('recovers a tab that closed mid-copy, reusing its own empty placeholder', async () => {
    const destination = createFakeDestination();
    const [planned] = planOrganisation('s1', [fixture().media[2] as ScannedMedia], new Map());
    if (!planned) throw new Error('no item');
    destination.put(`${ROOT}/2021/Videos/beach🌊.mp4`, new Uint8Array(0));
    const store = new MemoryItemStore([{ ...planned, status: 'copying', attempts: 1 }]);
    await organise({ destination, store });
    expect(store.all()[0]).toMatchObject({ status: 'verified', targetName: 'beach🌊.mp4' });
    expect(destination.files()).toEqual([`${ROOT}/2021/Videos/beach🌊.mp4`]);
    expect(destination.read(`${ROOT}/2021/Videos/beach🌊.mp4`)).toEqual(expectedBytes(3, 1 * MB + 123));
  });

  it('retries failed files once the problem is fixed, leaving verified files alone', async () => {
    const tree = fixture().tree;
    const source = createFakeSource(tree);
    const scanNode = source.node(`${P}/Photos from 2021/scan.TIFF`);
    scanNode.statError = 'NotReadableError';
    const store = new MemoryItemStore(planOrganisation('s1', fixture().media, new Map()));
    const destination = createFakeDestination();
    await organise({ source, destination, store });
    expect(countItems(store.all())).toMatchObject({ copiedFiles: 8, failedFiles: 1 });

    delete scanNode.statError;
    const before = destination.stats.writablesOpened;
    const retry = await organise({ source, destination, store });
    expect(retry.outcome.status).toBe('finished');
    expect(countItems(store.all())).toMatchObject({ copiedFiles: 9, failedFiles: 0 });
    expect(destination.stats.writablesOpened - before).toBe(1);
    expect(store.all().find((i) => i.name === 'scan.TIFF')?.attempts).toBe(1); // the failed attempt never got as far as writing
  });

  it('the final check catches a copy that disappeared after it was verified', async () => {
    const destination = createFakeDestination();
    const base = new MemoryItemStore(planOrganisation('s1', fixture().media, new Map()));
    const store = Object.assign(base, {
      save(item: OrganiseItem) {
        base.items.set(item.index, item);
        if (item.status === 'verified' && item.name === 'sticker.webp') destination.remove(`${ROOT}/Unknown Date/Images/sticker.webp`);
        return Promise.resolve();
      },
    });
    const { outcome } = await organise({ destination, store });
    expect(outcome.status).toBe('finished');
    expect(store.all().find((i) => i.name === 'sticker.webp')).toMatchObject({ status: 'failed', error: { code: 'missing-after-copy' } });
  });
});

describe('organise — progress and scale', () => {
  it('reports progress per file and never counts a file as copied before it is verified', async () => {
    const { progress, store } = await organise();
    expect(progress[0]).toMatchObject({ phase: 'copying', copiedFiles: 0, totalFiles: 9 });
    expect(progress.some((p) => p.phase === 'final-check')).toBe(true);
    const copied = progress.map((p) => p.copiedFiles);
    expect(copied).toEqual([...copied].sort((a, b) => a - b)); // monotonic
    expect(progress.some((p) => p.currentFolder === '2021 · Videos')).toBe(true);
    expect(progress.every((p) => p.etaMs === null)).toBe(true); // too quick for a reliable estimate
    expect(progress[progress.length - 1]).toMatchObject({ copiedFiles: 9, pendingFiles: 0 });
    expect(store.saves).toBeGreaterThanOrEqual(18); // `copying` then `verified`, per file
  });

  it('organises a large inventory (5,000 files) in bounded batches', async () => {
    const tree: Record<string, FakeSourceTree> = {};
    const media: ScannedMedia[] = [];
    for (let f = 0; f < 20; f += 1) {
      const folder: Record<string, ReturnType<typeof sourceFile>> = {};
      for (let i = 0; i < 250; i += 1) {
        const name = `IMG_${f}_${i}.jpg`;
        folder[name] = sourceFile(200, f * 1000 + i);
        media.push(scanned(`Takeout/Album ${f}/${name}`, i % 10 === 0 ? 'video' : 'image', 200, 2010 + (f % 5)));
      }
      tree[`Album ${f}`] = folder;
    }
    const started = performance.now();
    const { outcome, store, destination } = await organise({ tree: { Takeout: tree }, media, concurrency: 4 });
    expect(outcome.status).toBe('finished');
    expect(countItems(store.all())).toMatchObject({ totalFiles: 5000, copiedFiles: 5000 });
    expect(destination.stats.maxOpenWritables).toBeLessThanOrEqual(4);
    expect(destination.folders()).toHaveLength(1 + 5 + 10);
    expect(performance.now() - started).toBeLessThan(30_000);
  }, 60_000);
});
