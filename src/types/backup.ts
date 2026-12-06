import type { OrganiseSession } from './organise';
import type { ScanSession } from './scan';

/** Steps of the New Backup workflow implemented so far. Later phases extend this union. */
export type WorkflowStep =
  | 'select-sources'
  | 'scanning'
  | 'scan-results'
  | 'organise-setup'
  | 'organising'
  | 'organise-complete';

/** Every kind of session recorded in Activity: scans (Phase 02) and organisation runs (Phase 03). */
export type Session = ScanSession | OrganiseSession;
