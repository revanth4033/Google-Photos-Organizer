import { describe, expect, it } from 'vitest';
import type { ScanSession } from '@/types';
import { isAbandonedScan, scanLockName, STALE_SCAN_MS } from './scan-actions';

const NOW = Date.UTC(2026, 11, 6, 12);

function session(status: ScanSession['status'], updatedAt = NOW): ScanSession {
  return {
    id: 'abc',
    kind: 'scan',
    createdAt: updatedAt,
    updatedAt,
    finishedAt: null,
    status,
    sourceName: 'Takeout',
    destinationName: 'Backup',
    progress: null,
    summary: null,
    years: [],
    hasResults: false,
    errorMessage: null,
  };
}

describe('isAbandonedScan', () => {
  it('uses Web Locks when available: no lock means the tab is gone, however recent', () => {
    expect(isAbandonedScan(session('scanning'), NOW, new Set())).toBe(true);
    expect(isAbandonedScan(session('scanning'), NOW, new Set([scanLockName('abc')]))).toBe(false);
  });

  it('falls back to the heartbeat without Web Locks', () => {
    expect(isAbandonedScan(session('scanning', NOW - 1000), NOW, null)).toBe(false);
    expect(isAbandonedScan(session('scanning', NOW - STALE_SCAN_MS - 1), NOW, null)).toBe(true);
  });

  it('never touches finished sessions', () => {
    for (const status of ['completed', 'failed', 'cancelled', 'interrupted'] as const) {
      expect(isAbandonedScan(session(status, 0), NOW, new Set())).toBe(false);
    }
  });
});
