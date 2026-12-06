import { organiseItemRepository } from '@/lib/storage/organise-item-repository';
import { runOrganisation } from './engine';
import type { OrganiseStartRequest, OrganiseWorkerRequest, OrganiseWorkerResponse } from './protocol';
import { countItems, summariseItemYears } from './summary';

/**
 * Dedicated worker that copies files off the UI thread. It loads the plan
 * from IndexedDB, records every file's status there as it goes (so progress
 * survives a closed tab), and reports progress to the page.
 */

/** The slice of DedicatedWorkerGlobalScope used here (the app compiles against the DOM lib, not the worker lib). */
interface OrganiseWorkerScope {
  postMessage(message: OrganiseWorkerResponse): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<OrganiseWorkerRequest>) => void): void;
}

const scope = self as unknown as OrganiseWorkerScope;
const post = (message: OrganiseWorkerResponse) => scope.postMessage(message);

let controller: AbortController | null = null;

async function run(request: OrganiseStartRequest): Promise<void> {
  controller?.abort();
  const current = new AbortController();
  controller = current;
  try {
    const items = await organiseItemRepository.list(request.sessionId);
    const outcome = await runOrganisation({
      source: request.source,
      destination: request.destination,
      items,
      store: organiseItemRepository,
      verification: request.verification,
      conflictPolicy: request.conflictPolicy,
      signal: current.signal,
      onProgress: (progress) => post({ type: 'progress', progress }),
    });
    const summary = { counts: countItems(outcome.items), years: summariseItemYears(outcome.items, true) };
    if (outcome.status === 'stopped') post({ type: 'stopped', reason: outcome.reason, message: outcome.message, ...summary });
    else post({ type: outcome.status, ...summary });
  } catch (error) {
    console.error('Organising failed', error);
    post({ type: 'failed', message: error instanceof Error ? error.message : 'Organising stopped unexpectedly.' });
  } finally {
    if (controller === current) controller = null;
  }
}

scope.addEventListener('message', (event) => {
  const request = event.data;
  if (request.type === 'start') void run(request);
  else controller?.abort();
});
