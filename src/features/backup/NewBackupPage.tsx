import { PageHeader } from '@/components/layout/PageHeader';
import { BrowserSupportNotice } from '@/components/shared/BrowserSupportNotice';
import { useBackupDraftStore } from '@/stores';
import type { WorkflowStep } from '@/types';
import { BackupProgressSteps } from './components/BackupProgressSteps';
import { ContinueBar } from './components/ContinueBar';
import { DestinationSelection } from './components/DestinationSelection';
import { ScanProgressView } from './components/ScanProgressView';
import { ScanResultsView } from './components/ScanResultsView';
import { OrganiseCompleteView } from './components/OrganiseCompleteView';
import { OrganiseProgressView } from './components/OrganiseProgressView';
import { OrganiseSetupView } from './components/OrganiseSetupView';
import { PreviousScanNotice, ScanFailureAlert, StartScanProblemAlert, UnfinishedBackupNotice } from './components/ScanStatusNotices';
import { SourceSelection } from './components/SourceSelection';
import { useStartScan } from './hooks/use-start-scan';

const DESCRIPTIONS = {
  'select-sources': 'Choose your extracted Google Takeout folder and where the organised library should be saved.',
  scanning: 'Reading your Takeout folder. Nothing is copied, moved or changed.',
  'scan-results': 'What was found in your Takeout folder.',
  'organise-setup': 'Review where everything will go, then start copying.',
  organising: 'Copying your photos and videos. Your Takeout folder is not changed.',
  'organise-complete': 'The result of organising your library.',
} as const satisfies Record<WorkflowStep, string>;

export function NewBackupPage() {
  const step = useBackupDraftStore((s) => s.step);
  const setStep = useBackupDraftStore((s) => s.setStep);
  const { run, checking, problem } = useStartScan();

  return (
    <>
      <PageHeader title="New Backup" description={DESCRIPTIONS[step]} actions={<BackupProgressSteps step={step} />} />

      {step === 'scanning' ? (
        <ScanProgressView />
      ) : step === 'organise-setup' ? (
        <OrganiseSetupView onBack={() => setStep('scan-results')} />
      ) : step === 'organising' ? (
        <OrganiseProgressView />
      ) : step === 'organise-complete' ? (
        <OrganiseCompleteView />
      ) : step === 'scan-results' ? (
        <ScanResultsView onScanAgain={() => void run()} scanning={checking} />
      ) : (
        <>
          <div className="space-y-section">
            <BrowserSupportNotice />
            <UnfinishedBackupNotice />
            <PreviousScanNotice />
            <SourceSelection disabled={checking} />
            <DestinationSelection disabled={checking} />
            {problem && <StartScanProblemAlert problem={problem} />}
            <ScanFailureAlert />
          </div>
          <ContinueBar checking={checking} onStart={() => void run()} />
        </>
      )}
    </>
  );
}
