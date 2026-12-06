import { usePwaStore } from '@/stores';
import { SettingsRow, SettingsSection } from './SettingsLayout';

export function AboutSettings() {
  const isInstalled = usePwaStore((s) => s.isInstalled);

  return (
    <SettingsSection id="about" title="About" description="Application details.">
      <SettingsRow label="Application" control={<span className="text-muted-foreground">Google Photos Organizer</span>} />
      <SettingsRow
        label="Version"
        control={<span className="font-mono text-caption text-muted-foreground">{__APP_VERSION__}</span>}
      />
      <SettingsRow
        label="Running as"
        control={<span className="text-muted-foreground">{isInstalled ? 'Installed app' : 'Browser tab'}</span>}
      />
      <SettingsRow
        label="Built with"
        description="React, TypeScript, Vite, Tailwind CSS, shadcn/ui and Zustand. Works offline as a Progressive Web App."
      />
    </SettingsSection>
  );
}
