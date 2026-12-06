import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { paths } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { formatBytes, formatCount } from '@/lib/utils';
import { selectLatestCompletedScan, useSessionStore } from '@/stores';
import { GettingStarted } from './components/GettingStarted';
import { LibraryOverview } from './components/LibraryOverview';
import { OutputStructurePreview } from './components/OutputStructurePreview';
import { deriveLibraryStats } from './lib/library-stats';

export function DashboardPage() {
  const sessions = useSessionStore((s) => s.sessions);
  const loadError = useSessionStore((s) => s.error);
  const latestScan = useSessionStore(selectLatestCompletedScan);
  const stats = deriveLibraryStats(sessions);
  const hasData = stats.some((s) => s.key === 'files' && s.value !== null);
  const scanNote = latestScan?.summary
    ? `Latest scan: ${formatCount(latestScan.summary.mediaCount)} photos and videos (${formatBytes(latestScan.summary.mediaBytes)}), ready to organise from New Backup.`
    : null;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Turn Google Takeout exports into a tidy, year-by-year photo library on your Mac."
        actions={
          <Button asChild size="lg">
            <Link to={paths.newBackup}>
              <Plus />
              Start New Backup
            </Link>
          </Button>
        }
      />

      <div className="space-y-section">
        <LibraryOverview stats={stats} hasData={hasData} scanNote={scanNote} />
        {loadError && <p className="text-caption text-destructive">{loadError}</p>}

        <div className="grid gap-section lg:grid-cols-[1fr_minmax(0,22rem)] lg:gap-10">
          {!hasData && <GettingStarted />}
          <OutputStructurePreview />
        </div>
      </div>
    </>
  );
}
