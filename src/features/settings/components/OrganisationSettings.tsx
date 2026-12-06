import { Badge } from '@/components/ui/badge';
import { SettingsRow, SettingsSection } from './SettingsLayout';

/**
 * Placeholders only: these options become configurable once the scanning and
 * organisation engines exist. The descriptions state the behaviour that will
 * apply by default, so nothing here pretends to be adjustable yet.
 */
export function OrganisationSettings() {
  const planned = <Badge variant="muted">Coming later</Badge>;

  return (
    <SettingsSection
      id="organisation"
      title="Organisation"
      description="How files are sorted. These options become available with organisation."
    >
      <SettingsRow
        label="Duplicate handling"
        description="Existing files are never overwritten. Choosing how duplicates are detected and kept will be available here."
        control={planned}
      />
      <SettingsRow
        label="Capture date"
        description="Dates come from Google Photos metadata first, then a related file’s metadata, the filename, and finally the upload time. Files without a reliable date go to Unknown Date."
        control={planned}
      />
    </SettingsSection>
  );
}
