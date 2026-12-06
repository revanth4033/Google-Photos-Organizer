/**
 * Web Locks used to tell whether a long-running job is still alive.
 *
 * A tab holds a lock named after a job for as long as it runs it. The
 * browser releases the lock automatically when the tab closes or crashes,
 * so at startup "running, but nobody holds the lock" means the job was cut
 * off — even if the tab was reopened a second later.
 */

export function supportsWebLocks(): boolean {
  return typeof navigator !== 'undefined' && 'locks' in navigator;
}

/** Names of all locks currently held by any tab of this app, or null without Web Locks. */
export async function heldLockNames(): Promise<ReadonlySet<string> | null> {
  if (!supportsWebLocks()) return null;
  const snapshot = await navigator.locks.query();
  return new Set((snapshot.held ?? []).flatMap((lock) => (lock.name ? [lock.name] : [])));
}

/** Hold a lock until the returned release function is called. Resolves once the lock is held. */
export async function holdLock(name: string): Promise<() => void> {
  if (!supportsWebLocks()) return () => undefined;
  return new Promise((resolveHeld) => {
    void navigator.locks.request(name, () => new Promise<void>((release) => resolveHeld(release)));
  });
}
