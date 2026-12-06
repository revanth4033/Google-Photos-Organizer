import { describe, expect, it } from 'vitest';
import { getFolderRelationship, type ComparableDirectory } from './directory';

/** A folder in a fake tree, identified by its path. */
interface FakeFolder extends ComparableDirectory<FakeFolder> {
  readonly path: string;
}

function folder(path: string): FakeFolder {
  return {
    path,
    isSameEntry: (other) => Promise.resolve(other.path === path),
    resolve: (other) =>
      Promise.resolve(other.path.startsWith(`${path}/`) ? other.path.slice(path.length + 1).split('/') : null),
  };
}

describe('getFolderRelationship', () => {
  it('blocks the same folder', async () => {
    expect(await getFolderRelationship(folder('/D/Takeout'), folder('/D/Takeout'))).toBe('same');
  });
  it('blocks a destination inside the Takeout folder', async () => {
    expect(await getFolderRelationship(folder('/D/Takeout'), folder('/D/Takeout/Out'))).toBe('destination-inside-source');
  });
  it('blocks a Takeout folder inside the output folder (recursive copy)', async () => {
    expect(await getFolderRelationship(folder('/D/Out/Google Photos Backup/T'), folder('/D/Out'))).toBe('source-inside-output');
  });
  it('allows separate folders, and a source elsewhere inside the destination', async () => {
    expect(await getFolderRelationship(folder('/D/Takeout'), folder('/E/Backup'))).toBe('separate');
    expect(await getFolderRelationship(folder('/D/Takeout'), folder('/D'))).toBe('separate');
  });
});
