import type { ConflictPolicy, OrganiseCounts, OrganiseProgress, OrganiseStopReason, OrganiseYearSummary, VerificationLevel } from '@/types';

/** Messages between the page and the organise worker. Handles are structured-cloneable. */

export interface OrganiseStartRequest {
  readonly type: 'start';
  readonly sessionId: string;
  readonly source: FileSystemDirectoryHandle;
  readonly destination: FileSystemDirectoryHandle;
  readonly verification: VerificationLevel;
  readonly conflictPolicy: ConflictPolicy;
}

export type OrganiseWorkerRequest = OrganiseStartRequest | { readonly type: 'cancel' };

export interface OrganiseResultSummary {
  readonly counts: OrganiseCounts;
  readonly years: readonly OrganiseYearSummary[];
}

export type OrganiseWorkerResponse =
  | { readonly type: 'progress'; readonly progress: OrganiseProgress }
  | ({ readonly type: 'finished' } & OrganiseResultSummary)
  | ({ readonly type: 'cancelled' } & OrganiseResultSummary)
  | ({ readonly type: 'stopped'; readonly reason: OrganiseStopReason; readonly message: string } & OrganiseResultSummary)
  | { readonly type: 'failed'; readonly message: string };

export type OrganiseOutcome =
  | ({ readonly status: 'finished' | 'cancelled' } & OrganiseResultSummary)
  | ({ readonly status: 'stopped'; readonly reason: OrganiseStopReason; readonly message: string } & OrganiseResultSummary)
  | { readonly status: 'failed'; readonly message: string };
