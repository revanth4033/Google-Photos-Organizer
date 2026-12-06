import type { ScanProgress } from '@/types';
import type { ScanOutcome, ScanWorkerRequest, ScanWorkerResponse } from './protocol';

export interface RunningScan {
  readonly outcome: Promise<ScanOutcome>;
  /** Ask the worker to stop. The outcome then resolves as `cancelled`. */
  cancel(): void;
}

/** How long to wait for the worker to acknowledge a cancel before terminating it. */
const CANCEL_GRACE_MS = 3000;

/**
 * Start a scan in a dedicated Web Worker so the page stays responsive.
 * The source handle is cloned into the worker; read permission must already
 * be granted (it is requested on the page, inside the user's click).
 */
export function startScanInWorker(
  source: FileSystemDirectoryHandle,
  onProgress: (progress: ScanProgress) => void,
): RunningScan {
  const worker = new Worker(new URL('./scan.worker.ts', import.meta.url), { type: 'module', name: 'takeout-scan' });
  const send = (message: ScanWorkerRequest) => worker.postMessage(message);

  let settle: (outcome: ScanOutcome) => void = () => undefined;
  let settled = false;
  let cancelTimer: ReturnType<typeof setTimeout> | null = null;

  const outcome = new Promise<ScanOutcome>((resolve) => {
    settle = (value) => {
      if (settled) return;
      settled = true;
      if (cancelTimer) clearTimeout(cancelTimer);
      worker.terminate();
      resolve(value);
    };
  });

  worker.addEventListener('message', (event: MessageEvent<ScanWorkerResponse>) => {
    const message = event.data;
    switch (message.type) {
      case 'progress':
        if (!settled) onProgress(message.progress);
        break;
      case 'completed':
        settle({ status: 'completed', result: message.result });
        break;
      case 'cancelled':
        settle({ status: 'cancelled' });
        break;
      case 'failed':
        settle({ status: 'failed', code: message.code, message: message.message });
        break;
    }
  });

  worker.addEventListener('error', (event) => {
    console.error('Scan worker error', event.message);
    settle({ status: 'failed', code: 'unknown', message: 'The scanner stopped unexpectedly. Please try again.' });
  });

  send({ type: 'start', source });

  return {
    outcome,
    cancel() {
      if (settled) return;
      send({ type: 'cancel' });
      cancelTimer ??= setTimeout(() => settle({ status: 'cancelled' }), CANCEL_GRACE_MS);
    },
  };
}
