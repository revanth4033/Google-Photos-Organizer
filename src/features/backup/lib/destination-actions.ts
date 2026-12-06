import { toast } from 'sonner';
import { getBrowserCapabilities } from '@/lib/browser-support';
import {
  inspectDestination,
  pickDestinationDirectory,
  queryHandlePermission,
  requestHandlePermission,
  toFileAccessError,
} from '@/lib/filesystem';
import { destinationHandleRepository } from '@/lib/storage';
import { useBackupDraftStore } from '@/stores';
import type { DestinationState } from '@/types';

/**
 * Destination folder workflow. These functions coordinate the filesystem
 * layer, IndexedDB persistence and the draft store; components call them
 * from event handlers.
 */

const store = () => useBackupDraftStore.getState();

async function buildSelectedState(handle: FileSystemDirectoryHandle): Promise<DestinationState> {
  const permission = await queryHandlePermission(handle, 'readwrite');
  if (permission !== 'granted') {
    return { status: 'selected', folder: { name: handle.name, handle, permission, inspection: null } };
  }
  try {
    const inspection = await inspectDestination(handle);
    return { status: 'selected', folder: { name: handle.name, handle, permission, inspection } };
  } catch (error) {
    if (toFileAccessError(error).code === 'not-found') return { status: 'unavailable', name: handle.name };
    throw error;
  }
}

let restorePromise: Promise<void> | null = null;

/**
 * Restore the remembered destination on startup. Permission is only queried,
 * never requested — Chrome requires a user gesture to prompt, so a folder
 * that needs re-approval is shown with a "Reconnect" action instead.
 */
export function restoreDestination(): Promise<void> {
  restorePromise ??= (async () => {
    const caps = getBrowserCapabilities();
    if (!caps.indexedDb || !caps.directoryPicker) return;
    if (store().destination.status !== 'empty') return;

    store().setDestination({ status: 'restoring' });
    try {
      const handle = await destinationHandleRepository.load();
      const next: DestinationState = handle ? await buildSelectedState(handle) : { status: 'empty' };
      // The user may have picked a folder while we were restoring.
      if (store().destination.status === 'restoring') store().setDestination(next);
    } catch (error) {
      console.error('Failed to restore destination folder', error);
      if (store().destination.status === 'restoring') store().setDestination({ status: 'empty' });
    }
  })();
  return restorePromise;
}

/** Let the user pick a destination folder. Call from a click handler. */
export async function chooseDestination(): Promise<void> {
  try {
    const handle = await pickDestinationDirectory();
    if (!handle) return; // cancelled

    store().setDestination(await buildSelectedState(handle));

    try {
      await destinationHandleRepository.save(handle);
    } catch (error) {
      console.warn('Could not remember destination folder', error);
    }
  } catch (error) {
    toast.error('Could not use that folder', { description: toFileAccessError(error).message });
  }
}

/** Re-request access to a remembered folder. Must be called from a click handler. */
export async function reconnectDestination(): Promise<boolean> {
  const { destination } = store();
  if (destination.status !== 'selected') return false;

  try {
    const permission = await requestHandlePermission(destination.folder.handle, 'readwrite');
    if (permission !== 'granted') {
      store().updateDestinationFolder({ permission });
      toast.warning('Folder access was not granted', {
        description: 'Choose the folder again, or allow access when Chrome asks.',
      });
      return false;
    }
    store().setDestination(await buildSelectedState(destination.folder.handle));
    return store().destination.status === 'selected';
  } catch (error) {
    toast.error('Could not reconnect to the folder', { description: toFileAccessError(error).message });
    return false;
  }
}

/**
 * Forget the remembered destination. Does not touch the folder itself.
 * The UI updates only once the handle is deleted from IndexedDB, so the app
 * never shows "forgotten" for a folder that would come back on reload.
 */
export async function forgetDestination(): Promise<void> {
  try {
    await destinationHandleRepository.clear();
    store().setDestination({ status: 'empty' });
  } catch (error) {
    console.error('Could not clear remembered destination', error);
    toast.error('Could not forget the folder', { description: 'Browser storage is unavailable. Try again.' });
  }
}
