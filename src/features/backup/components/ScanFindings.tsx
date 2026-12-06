import { formatBytes } from '@/lib/utils';
import type { ScanResult } from '@/types';
import { COMPANION_LABELS, DATE_SOURCE_LABELS, ISSUE_LABELS } from '../lib/scan-labels';
import { Finding, Muted } from './Findings';

/** Every category the scan reports, so nothing is silently dropped. */
export function ScanFindings({ result }: { result: ScanResult }) {
  const unknownDate = result.media.filter((m) => m.date.status === 'unknown');
  const withoutMetadata = result.media.filter((m) => m.metadataStatus === 'none');
  const companion = result.media.filter((m) => m.metadataStatus === 'companion');
  const lowConfidence = result.media.filter((m) => m.date.confidence === 'low');
  const yearDiffers = result.media.filter((m) => m.folderYear !== null && m.date.year !== null && m.folderYear !== m.date.year);
  const unmatchedJson = result.json.filter((j) => j.status === 'unmatched');
  const otherJson = result.json.filter((j) => j.status === 'not-media-metadata');
  const unreadable = result.issues.filter((i) => i.kind === 'file-unreadable' || i.kind === 'directory-unreadable');
  const errors = result.issues.filter((i) => i.kind !== 'file-unreadable' && i.kind !== 'directory-unreadable');

  return (
    <ul className="divide-y rounded-lg border bg-surface shadow-panel" aria-label="Scan findings">
      <Finding
        title="Unknown date"
        description="No reliable capture date was found. These would go to the Unknown Date folder."
        tone="warning"
        items={unknownDate}
        itemKey={(m) => m.path}
        render={(m) => m.path}
      />
      <Finding
        title="Media without metadata"
        description="No Google Photos JSON file, and no related file to borrow a date from."
        tone="warning"
        items={withoutMetadata}
        itemKey={(m) => m.path}
        render={(m) => (
          <>
            {m.path} <Muted>· {m.date.source ? DATE_SOURCE_LABELS[m.date.source].toLowerCase() : 'no date'}</Muted>
          </>
        )}
      />
      <Finding
        title="Unmatched metadata files"
        description="Google Photos JSON files whose photo or video wasn’t found in the selected folder."
        tone="warning"
        items={unmatchedJson}
        itemKey={(j) => j.path}
        render={(j) => (
          <>
            {j.path}
            {j.title && j.title !== j.name && <Muted> · title “{j.title}”</Muted>}
          </>
        )}
      />
      <Finding
        title="Possible duplicate filenames"
        description="The same filename in more than one folder. Not necessarily the same photo; nothing is skipped."
        items={result.duplicates}
        itemKey={(g) => g.name}
        render={(g) => (
          <div className="space-y-0.5">
            <p className="font-sans font-medium">
              {g.name}{' '}
              <Muted>
                · {g.files.length} files{g.sameSize ? ' · same size' : ' · different sizes'}
              </Muted>
            </p>
            {g.files.map((f) => (
              <p key={f.path} className="pl-3">
                {f.path} <Muted>· {formatBytes(f.size)}</Muted>
              </p>
            ))}
          </div>
        )}
      />
      <Finding
        title="Files that could not be read"
        description="Skipped because of a permission or disk error. Everything else was scanned."
        tone="danger"
        items={unreadable}
        itemKey={(i) => `${i.kind}:${i.path}`}
        render={(i) => (
          <>
            {i.path} <Muted>· {i.message}</Muted>
          </>
        )}
      />
      <Finding
        title="Scanning errors"
        description="Metadata files that were damaged, unreadable or unexpectedly large."
        tone="danger"
        items={errors}
        itemKey={(i) => `${i.kind}:${i.path}`}
        render={(i) => (
          <>
            {i.path} <Muted>· {ISSUE_LABELS[i.kind]}</Muted>
          </>
        )}
      />
      <Finding
        title="Unsupported files"
        description="Not a recognised photo or video format. They are listed, not processed."
        items={result.unsupported}
        itemKey={(u) => u.path}
        render={(u) => u.path}
      />
      <Finding
        title="Dated from a related file"
        description="Edited copies, motion photos and live photos share the metadata of their original."
        items={companion}
        itemKey={(m) => m.path}
        render={(m) => (
          <>
            {m.path} <Muted>· {m.companionReason ? COMPANION_LABELS[m.companionReason].toLowerCase() : ''}</Muted>
          </>
        )}
      />
      <Finding
        title="Dated from upload time"
        description="Only the Google Photos upload time was available, so the year may be later than when it was taken."
        items={lowConfidence}
        itemKey={(m) => m.path}
        render={(m) => m.path}
      />
      <Finding
        title="Year differs from Google’s folder"
        description="Google’s “Photos from” folders use UTC; this app uses your Mac’s time zone, e.g. photos taken just after midnight on 1 January."
        items={yearDiffers}
        itemKey={(m) => m.path}
        render={(m) => (
          <>
            {m.path}{' '}
            <Muted>
              · folder {m.folderYear} → {m.date.year}
            </Muted>
          </>
        )}
      />
      <Finding
        title="Other Takeout JSON"
        description="Album details and other files that don’t describe a single photo or video. Left as they are."
        items={otherJson}
        itemKey={(j) => j.path}
        render={(j) => j.path}
      />
    </ul>
  );
}
