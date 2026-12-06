import type { HandlePermission } from '@/types';
import { toFileAccessError } from './errors';

export type AccessMode = 'read' | 'readwrite';

/**
 * Check the current permission for a handle without prompting. Returns
 * `prompt` when the API is unavailable so callers fall back to requesting.
 */
export async function queryHandlePermission(
  handle: FileSystemHandle,
  mode: AccessMode,
): Promise<HandlePermission> {
  if (typeof handle.queryPermission !== 'function') return 'prompt';
  try {
    return await handle.queryPermission({ mode });
  } catch (error) {
    throw toFileAccessError(error);
  }
}

/**
 * Ask the user for permission. Must be called from a user gesture (click),
 * otherwise Chrome rejects with a SecurityError.
 */
export async function requestHandlePermission(
  handle: FileSystemHandle,
  mode: AccessMode,
): Promise<HandlePermission> {
  const current = await queryHandlePermission(handle, mode);
  if (current === 'granted') return current;
  if (typeof handle.requestPermission !== 'function') return current;
  try {
    return await handle.requestPermission({ mode });
  } catch (error) {
    throw toFileAccessError(error);
  }
}
