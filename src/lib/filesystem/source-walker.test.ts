import { describe, expect, it } from 'vitest';
import { createFakeDirectory, failingDirectory, mediaFile } from '@/services/scan/testing/fake-fs';
import { walkDirectory, type WalkEvent } from './source-walker';

async function collect(iterable: AsyncIterable<WalkEvent>): Promise<string[]> {
  const out: string[] = [];
  for await (const event of iterable) out.push(`${event.type}:${event.path.join('/')}`);
  return out;
}

describe('walkDirectory', () => {
  it('lists every file once and skips operating-system folders', async () => {
    const { root, stats } = createFakeDirectory('Root', {
      'a.jpg': mediaFile(),
      Sub: { 'b.jpg': mediaFile(), Deeper: { 'c.jpg': mediaFile() } },
      __MACOSX: { '._a.jpg': mediaFile() },
    });
    const events = await collect(walkDirectory(root));
    expect(events.filter((e) => e.startsWith('file:')).sort()).toEqual(['file:Sub/Deeper/c.jpg', 'file:Sub/b.jpg', 'file:a.jpg']);
    expect(events).toContain('directory-skipped:__MACOSX');
    expect(stats.listings).toBe(3); // Root, Sub, Deeper — never __MACOSX
    expect(stats.statCalls).toBe(0); // walking never opens files
  });

  it('reports an unreadable sub-folder and carries on', async () => {
    const { root } = createFakeDirectory('Root', { Locked: failingDirectory('NotAllowedError'), 'a.jpg': mediaFile() });
    const events = await collect(walkDirectory(root));
    expect(events).toContain('directory-error:Locked');
    expect(events).toContain('file:a.jpg');
  });

  it('stops when the signal is aborted', async () => {
    const { root } = createFakeDirectory('Root', { 'a.jpg': mediaFile() });
    const controller = new AbortController();
    controller.abort();
    await expect(collect(walkDirectory(root, { signal: controller.signal }))).rejects.toMatchObject({ name: 'AbortError' });
  });
});
