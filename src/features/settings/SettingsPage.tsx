import { PageHeader } from '@/components/layout/PageHeader';
import { AboutSettings } from './components/AboutSettings';
import { BrowserSupportSettings } from './components/BrowserSupportSettings';
import { GeneralSettings } from './components/GeneralSettings';
import { OrganisationSettings } from './components/OrganisationSettings';
import { PrivacySettings } from './components/PrivacySettings';

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Preferences are saved in this browser." />
      <div className="space-y-section">
        <GeneralSettings />
        <OrganisationSettings />
        <PrivacySettings />
        <BrowserSupportSettings />
        <AboutSettings />
      </div>
    </>
  );
}
