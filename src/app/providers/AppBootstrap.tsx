import { useEffect } from 'react';
import { restoreDestination } from '@/features/backup/lib/destination-actions';
import { recoverInterruptedOrganise } from '@/features/backup/lib/organise-actions';
import { recoverInterruptedScans } from '@/features/backup/lib/scan-actions';
import { restoreSource } from '@/features/backup/lib/source-actions';
import { getBrowserCapabilities } from '@/lib/browser-support';
import { useSessionStore } from '@/stores';

/**
 * One-time startup work: restore the remembered folders, mark scans and
 * organisation runs cut off by a closed tab as interrupted, then load history.
 */
export function AppBootstrap() {
  useEffect(() => {
    if (!getBrowserCapabilities().indexedDb) return;
    void restoreSource();
    void restoreDestination();
    void Promise.all([recoverInterruptedScans(), recoverInterruptedOrganise()]).finally(() => useSessionStore.getState().load());
  }, []);

  return null;
}
