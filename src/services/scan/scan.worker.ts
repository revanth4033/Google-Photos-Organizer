import { toFileAccessError } from '@/lib/filesystem/errors';
import type { ScanFailureCode, ScanWorkerRequest, ScanWorkerResponse } from './protocol';
import { scanTakeoutFolder } from './scanner';

/**
 * Dedicated worker that runs the folder scan off the UI thread. It receives
 * a directory handle (permission was granted on the page, which is shared by
 * the worker) and only reads from it.
 */

/** The slice of DedicatedWorkerGlobalScope used here (the app compiles against the DOM lib, not the worker lib). */
interface ScanWorkerScope {
  postMessage(message: ScanWorkerResponse): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<ScanWorkerRequest>) => void): void;
}

const scope = self as unknown as ScanWorkerScope;

let controller: AbortController | null = null;

const post = (message: ScanWorkerResponse) => scope.postMessage(message);

function failureCode(error: unknown): ScanFailureCode {
  const { code } = toFileAccessError(error);
  return code === 'permission-denied' || code === 'not-found' ? code : 'unknown';
}

async function run(source: FileSystemDirectoryHandle): Promise<void> {
  controller?.abort();
  const current = new AbortController();
  controller = current;
  try {
    const result = await scanTakeoutFolder(source, {
      signal: current.signal,
      onProgress: (progress) => post({ type: 'progress', progress }),
    });
    post({ type: 'completed', result });
  } catch (error) {
    if (current.signal.aborted) {
      post({ type: 'cancelled' });
      return;
    }
    console.error('Scan failed', error);
    post({ type: 'failed', code: failureCode(error), message: toFileAccessError(error).message });
  } finally {
    if (controller === current) controller = null;
  }
}

scope.addEventListener('message', (event) => {
  const request = event.data;
  if (request.type === 'start') void run(request.source);
  else controller?.abort();
});
