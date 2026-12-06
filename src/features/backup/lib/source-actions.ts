import { toast } from 'sonner';
import { getBrowserCapabilities } from '@/lib/browser-support';
import {
  pickSourceDirectory,
  queryHandlePermission,
  requestHandlePermission,
  toFileAccessError,
} from '@/lib/filesystem';
import { sourceHandleRepository } from '@/lib/storage';
import { useBackupDraftStore } from '@/stores';
import type { SourceState } from '@/types';

/**
 * Source (extracted Takeout folder) workflow. Read permission only: the
 * app never asks to write to the source folder. Components call these from
 * event handlers.
 */

const store = () => useBackupDraftStore.getState();

async function buildSelectedState(handle: FileSystemDirectoryHandle): Promise<SourceState> {
  const permission = await queryHandlePermission(handle, 'read');
  return { status: 'selected', folder: { name: handle.name, handle, permission } };
}

let restorePromise: Promise<void> | null = null;

/**
 * Restore the remembered source folder on startup. Permission is only
 * queried, never requested (that needs a click), so a folder needing
 * re-approval shows an "Allow access" action instead.
 */
export function restoreSource(): Promise<void> {
  restorePromise ??= (async () => {
    const caps = getBrowserCapabilities();
    if (!caps.indexedDb || !caps.directoryPicker) return;
    if (store().source.status !== 'empty') return;

    store().setSource({ status: 'restoring' });
    try {
      const handle = await sourceHandleRepository.load();
      const next: SourceState = handle ? await buildSelectedState(handle) : { status: 'empty' };
      if (store().source.status === 'restoring') store().setSource(next);
    } catch (error) {
      console.error('Failed to restore source folder', error);
      if (store().source.status === 'restoring') store().setSource({ status: 'empty' });
    }
  })();
  return restorePromise;
}

/** Let the user pick the Takeout folder. Call from a click handler. */
export async function chooseSource(): Promise<void> {
  try {
    const handle = await pickSourceDirectory();
    if (!handle) return; // cancelled

    store().setSource(await buildSelectedState(handle));
    try {
      await sourceHandleRepository.save(handle);
    } catch (error) {
      console.warn('Could not remember source folder', error);
    }
  } catch (error) {
    toast.error('Could not use that folder', { description: toFileAccessError(error).message });
  }
}

/**
 * Re-request read access to the remembered folder. Must be called from a
 * click handler. Returns true once access is granted.
 */
export async function reconnectSource(): Promise<boolean> {
  const { source } = store();
  if (source.status !== 'selected') return false;

  try {
    const permission = await requestHandlePermission(source.folder.handle, 'read');
    store().updateSourceFolder({ permission });
    if (permission !== 'granted') {
      toast.warning('Access to the Takeout folder was not granted', {
        description: 'Choose the folder again, or allow access when Chrome asks.',
      });
      return false;
    }
    return true;
  } catch (error) {
    const normalised = toFileAccessError(error);
    if (normalised.code === 'not-found') store().setSource({ status: 'unavailable', name: source.folder.name });
    toast.error('Could not reconnect to the Takeout folder', { description: normalised.message });
    return false;
  }
}

/** Mark the source as needing re-approval (e.g. after access was lost mid-scan). */
export async function refreshSourcePermission(): Promise<void> {
  const { source } = store();
  if (source.status !== 'selected') return;
  try {
    store().updateSourceFolder({ permission: await queryHandlePermission(source.folder.handle, 'read') });
  } catch {
    store().updateSourceFolder({ permission: 'prompt' });
  }
}

/** Forget the remembered source. Does not touch the folder itself. */
export async function forgetSource(): Promise<void> {
  try {
    await sourceHandleRepository.clear();
    store().setSource({ status: 'empty' });
  } catch (error) {
    console.error('Could not clear remembered source', error);
    toast.error('Could not forget the folder', { description: 'Browser storage is unavailable. Try again.' });
  }
}
