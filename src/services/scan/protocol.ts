import type { ScanProgress, ScanResult } from '@/types';

/** Messages between the UI thread and the scan worker. Handles are structured-cloneable. */

export type ScanWorkerRequest =
  | { readonly type: 'start'; readonly source: FileSystemDirectoryHandle }
  | { readonly type: 'cancel' };

export type ScanFailureCode = 'permission-denied' | 'not-found' | 'unknown';

export type ScanWorkerResponse =
  | { readonly type: 'progress'; readonly progress: ScanProgress }
  | { readonly type: 'completed'; readonly result: ScanResult }
  | { readonly type: 'cancelled' }
  | { readonly type: 'failed'; readonly code: ScanFailureCode; readonly message: string };

export type ScanOutcome =
  | { readonly status: 'completed'; readonly result: ScanResult }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly code: ScanFailureCode; readonly message: string };
