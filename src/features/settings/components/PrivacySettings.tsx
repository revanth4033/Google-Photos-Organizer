import { HardDrive, ShieldCheck, WifiOff } from 'lucide-react';
import { SettingsSection } from './SettingsLayout';

const POINTS = [
  {
    icon: ShieldCheck,
    title: 'Processed on this device',
    body: 'Your Takeout folder is read, never modified, entirely inside your browser on this Mac.',
  },
  {
    icon: WifiOff,
    title: 'Nothing is uploaded',
    body: 'Your photos, videos and their metadata are never sent to a server. The app has no accounts, analytics or tracking.',
  },
  {
    icon: HardDrive,
    title: 'What is stored locally',
    body: 'Your preferences, the folders you last chose, scan history and scan inventories (file names, sizes and dates — never the files themselves) are kept in this browser’s storage. Clearing site data removes them.',
  },
] as const;

export function PrivacySettings() {
  return (
    <SettingsSection id="privacy" title="Privacy" description="Your library stays on your Mac.">
      {POINTS.map(({ icon: Icon, title, body }) => (
        <div key={title} className="flex gap-3 px-4 py-3.5">
          <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          <div className="space-y-0.5">
            <p className="font-medium">{title}</p>
            <p className="text-caption text-muted-foreground">{body}</p>
          </div>
        </div>
      ))}
    </SettingsSection>
  );
}
