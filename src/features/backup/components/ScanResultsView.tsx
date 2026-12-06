import { ArrowLeft, ArrowRight, CircleCheck, Info, RotateCw } from 'lucide-react';
import { Section } from '@/components/layout/Section';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatBytes, formatCount, formatDateTime, formatDuration } from '@/lib/utils';
import { useScanStore } from '@/stores';
import type { ScanSummary, YearSummary } from '@/types';
import { openOrganiseSetup } from '../lib/organise-actions';
import { backToSelection } from '../lib/scan-actions';
import { plural } from '../lib/scan-labels';
import { ScanFindings } from './ScanFindings';
import { Stat } from './Stat';
import { YearTable } from './YearTable';

function yearRange(years: readonly YearSummary[]): string | undefined {
  const known = years.flatMap((y) => (y.year === null ? [] : [y.year]));
  if (known.length === 0) return undefined;
  const min = Math.min(...known);
  const max = Math.max(...known);
  return min === max ? String(min) : `${min}–${max}`;
}

function LibraryStats({ summary, years }: { summary: ScanSummary; years: readonly YearSummary[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border shadow-panel sm:grid-cols-3 xl:grid-cols-6">
      <Stat label="Images" value={formatCount(summary.imageCount)} />
      <Stat label="Videos" value={formatCount(summary.videoCount)} />
      <Stat label="Total media" value={formatCount(summary.mediaCount)} />
      <Stat label="Total size" value={formatBytes(summary.mediaBytes)} />
      <Stat label="Years detected" value={formatCount(summary.yearCount)} detail={yearRange(years)} />
      <Stat label="Unknown date" value={formatCount(summary.unknownDateCount)} />
    </dl>
  );
}

function MetadataStats({ summary }: { summary: ScanSummary }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border shadow-panel sm:grid-cols-4">
      <Stat
        label="JSON metadata files"
        value={formatCount(summary.jsonCount)}
        detail={summary.jsonNotMediaMetadata > 0 ? `${formatCount(summary.jsonNotMediaMetadata)} not per-photo` : undefined}
      />
      <Stat label="Matched to media" value={formatCount(summary.jsonMatched)} />
      <Stat label="Unmatched metadata" value={formatCount(summary.jsonUnmatched)} />
      <Stat
        label="Media without metadata"
        value={formatCount(summary.mediaWithoutMetadata)}
        detail={
          summary.mediaWithCompanionMetadata > 0
            ? `+${formatCount(summary.mediaWithCompanionMetadata)} dated from a related file`
            : undefined
        }
      />
      <Stat
        label="Possible duplicate names"
        value={formatCount(summary.duplicateNameGroups)}
        detail={summary.duplicateNameGroups > 0 ? `${formatCount(summary.duplicateNameFiles)} files involved` : undefined}
      />
      <Stat label="Unsupported files" value={formatCount(summary.unsupportedCount)} />
      <Stat label="Could not be read" value={formatCount(summary.unreadableCount)} />
      <Stat
        label="Scanning errors"
        value={formatCount(summary.issueCount - summary.unreadableCount)}
        detail={
          summary.ignoredCount > 0
            ? `${formatCount(summary.ignoredCount)} system ${plural(summary.ignoredCount, 'file')} ignored`
            : undefined
        }
      />
    </dl>
  );
}

export function ScanResultsView({ onScanAgain, scanning }: { onScanAgain: () => void; scanning: boolean }) {
  const result = useScanStore((s) => s.result);
  const session = useScanStore((s) => s.resultSession);

  if (!result) {
    return (
      <div className="space-y-stack">
        <p className="text-muted-foreground">No scan results to show.</p>
        <Button variant="outline" onClick={backToSelection}>
          <ArrowLeft />
          Back to selection
        </Button>
      </div>
    );
  }

  const { summary, years } = result;

  return (
    <div className="space-y-section">
      <div className="flex flex-wrap items-start gap-3">
        <CircleCheck aria-hidden className="mt-1 size-5 shrink-0 text-success" />
        <div className="min-w-[min(100%-2rem,24rem)] flex-1 space-y-0.5">
          <h2 className="text-title">Scan complete</h2>
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">{result.rootName}</span> · {formatCount(summary.fileCount)} files in{' '}
            {formatCount(summary.directoryCount)} folders · {formatDateTime(result.finishedAt)} · took{' '}
            {formatDuration(result.finishedAt - result.startedAt)}
          </p>
        </div>
        <div className="ml-8 flex flex-wrap gap-2 sm:ml-0">
          <Button variant="outline" onClick={backToSelection}>
            <ArrowLeft />
            Back
          </Button>
          <Button variant="outline" onClick={onScanAgain} disabled={scanning}>
            <RotateCw />
            Scan again
          </Button>
          <Button onClick={openOrganiseSetup} disabled={scanning || summary.mediaCount === 0}>
            Continue to Organise
            <ArrowRight />
          </Button>
        </div>
      </div>

      <Alert variant="info">
        <Info />
        <AlertTitle>Nothing has been copied or changed yet</AlertTitle>
        <AlertDescription>
          <p>
            This is an inventory of your Takeout folder. Next, <span className="font-medium">Continue to Organise</span>{' '}
            copies these photos and videos into year folders{session ? ` in “${session.destinationName}”` : ''}. You’ll see
            a summary and confirm before anything is written.
          </p>
        </AlertDescription>
      </Alert>

      <Section id="library-summary" title="Library" description="Counted from the files found in the selected folder.">
        <LibraryStats summary={summary} years={years} />
      </Section>

      <Section id="year-breakdown" title="By year" description="Based on each file’s capture date, not on Google’s folder names.">
        <YearTable years={years} />
      </Section>

      <Section id="metadata-summary" title="Metadata and checks" description="How Google Photos JSON files were matched, and anything that needs attention.">
        <MetadataStats summary={summary} />
        <ScanFindings result={result} />
      </Section>
    </div>
  );
}
