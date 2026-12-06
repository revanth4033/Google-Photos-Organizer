import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { toFileAccessError } from '@/lib/filesystem';
import { useScanStore } from '@/stores';
import { startScan, type StartScanProblem } from '../lib/scan-actions';

/** Start Scan button state: pre-flight checks run inside the click, then the scan itself. */
export function useStartScan() {
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<StartScanProblem | null>(null);

  const run = useCallback(async () => {
    setChecking(true);
    setProblem(null);
    useScanStore.getState().clearFailure();
    try {
      const found = await startScan();
      setProblem(found);
    } catch (error) {
      console.error('Could not start the scan', error);
      toast.error('Could not start the scan', { description: toFileAccessError(error).message });
    } finally {
      setChecking(false);
    }
  }, []);

  return { run, checking, problem, dismissProblem: () => setProblem(null) };
}
