import { Folder } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { chooseDestination, forgetDestination } from '@/features/backup/lib/destination-actions';
import { useBrowserCapabilities } from '@/hooks/use-browser-capabilities';
import { supportsBackupWorkflow } from '@/lib/browser-support';
import { useBackupDraftStore, usePreferencesStore } from '@/stores';
import type { ThemePreference } from '@/types';
import { SettingsRow, SettingsSection } from './SettingsLayout';

const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match system' },
];

function isThemePreference(value: string): value is ThemePreference {
  return THEME_OPTIONS.some((o) => o.value === value);
}

function DefaultDestinationRow() {
  const destination = useBackupDraftStore((s) => s.destination);
  const supported = supportsBackupWorkflow(useBrowserCapabilities());

  const description =
    destination.status === 'selected' ? (
      <span className="flex items-center gap-1.5">
        <Folder aria-hidden className="size-3.5" />
        <span className="font-medium text-foreground">{destination.folder.name}</span>
        {destination.folder.permission !== 'granted' && ' · access will be requested when needed'}
      </span>
    ) : destination.status === 'unavailable' ? (
      `“${destination.name}” can no longer be found.`
    ) : (
      'Not set. The folder you choose for a backup is remembered here.'
    );

  return (
    <SettingsRow
      label="Default destination"
      description={description}
      control={
        <>
          {(destination.status === 'selected' || destination.status === 'unavailable') && (
            <Button variant="ghost" size="sm" onClick={() => void forgetDestination()}>
              Forget
            </Button>
          )}
          <Button variant="outline" size="sm" disabled={!supported} onClick={() => void chooseDestination()}>
            {destination.status === 'selected' ? 'Change…' : 'Choose…'}
          </Button>
        </>
      }
    />
  );
}

export function GeneralSettings() {
  const theme = usePreferencesStore((s) => s.theme);
  const setTheme = usePreferencesStore((s) => s.setTheme);

  return (
    <SettingsSection id="general" title="General" description="Where backups go and how the app looks.">
      <DefaultDestinationRow />
      <SettingsRow
        label="Appearance"
        htmlFor="theme-select"
        description="Light is the default."
        control={
          <Select value={theme} onValueChange={(value) => isThemePreference(value) && setTheme(value)}>
            <SelectTrigger id="theme-select" size="sm" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {THEME_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
    </SettingsSection>
  );
}
