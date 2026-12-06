/**
 * Shared primitives for long-running local processing jobs (scanning,
 * metadata extraction, organisation).
 *
 * Design intent for later phases:
 * - Jobs run in a dedicated Web Worker so the UI thread stays responsive.
 * - Work is streamed entry-by-entry; nothing requires a whole archive or a
 *   whole video in memory.
 * - Every job is cancellable through an AbortSignal and reports progress
 *   through a throttled callback.
 */

export interface ProcessingProgress {
  /** Items handled so far. */
  readonly completed: number;
  /** Total items, when known in advance. */
  readonly total: number | null;
  readonly bytesProcessed: number;
  readonly currentItem: string | null;
}

export interface ProcessingOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: ProcessingProgress) => void;
}
