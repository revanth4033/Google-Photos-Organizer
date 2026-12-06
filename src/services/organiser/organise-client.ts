import type { OrganiseProgress } from '@/types';
import type { OrganiseOutcome, OrganiseStartRequest, OrganiseWorkerRequest, OrganiseWorkerResponse } from './protocol';

export interface RunningOrganise {
  readonly outcome: Promise<OrganiseOutcome>;
  /** Ask the worker to stop after the files in flight. */
  cancel(): void;
}

/**
 * Run an organisation in a dedicated Web Worker. Both handles are cloned into
 * the worker; permission must already be granted (it is requested on the
 * page, inside the user's click).
 *
 * Cancelling never terminates the worker mid-write: the worker aborts the
 * in-flight writes cleanly (so no half-written file is committed), records
 * each file's status, and then reports `cancelled`.
 */
export function startOrganiseInWorker(
  request: Omit<OrganiseStartRequest, 'type'>,
  onProgress: (progress: OrganiseProgress) => void,
): RunningOrganise {
  const worker = new Worker(new URL('./organise.worker.ts', import.meta.url), { type: 'module', name: 'organise' });
  const send = (message: OrganiseWorkerRequest) => worker.postMessage(message);

  let settled = false;
  let settle: (outcome: OrganiseOutcome) => void = () => undefined;
  const outcome = new Promise<OrganiseOutcome>((resolve) => {
    settle = (value) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      resolve(value);
    };
  });

  worker.addEventListener('message', (event: MessageEvent<OrganiseWorkerResponse>) => {
    const message = event.data;
    switch (message.type) {
      case 'progress':
        if (!settled) onProgress(message.progress);
        break;
      case 'finished':
      case 'cancelled':
        settle({ status: message.type, counts: message.counts, years: message.years });
        break;
      case 'stopped':
        settle({ status: 'stopped', reason: message.reason, message: message.message, counts: message.counts, years: message.years });
        break;
      case 'failed':
        settle({ status: 'failed', message: message.message });
        break;
    }
  });

  worker.addEventListener('error', (event) => {
    console.error('Organise worker error', event.message);
    settle({ status: 'failed', message: 'The copy engine stopped unexpectedly. Your progress was saved; you can resume.' });
  });

  send({ type: 'start', ...request });

  return {
    outcome,
    cancel() {
      if (!settled) send({ type: 'cancel' });
    },
  };
}
