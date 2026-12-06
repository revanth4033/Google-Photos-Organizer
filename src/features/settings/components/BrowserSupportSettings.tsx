import { CircleCheck, CircleMinus, CircleX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useBrowserCapabilities } from '@/hooks/use-browser-capabilities';
import { CAPABILITY_DESCRIPTIONS, supportsBackupWorkflow } from '@/lib/browser-support';
import { SettingsSection } from './SettingsLayout';

export function BrowserSupportSettings() {
  const caps = useBrowserCapabilities();
  const ready = supportsBackupWorkflow(caps);

  return (
    <SettingsSection
      id="browser"
      title="Browser support"
      description="Features this app needs. Google Chrome on macOS supports all of them."
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <p className="font-medium">This browser</p>
        <Badge variant={ready ? 'success' : 'warning'}>{ready ? 'Fully supported' : 'Limited support'}</Badge>
      </div>
      <ul>
        {CAPABILITY_DESCRIPTIONS.map(({ key, label, purpose, required }) => {
          const available = caps[key];
          const Icon = available ? CircleCheck : required ? CircleX : CircleMinus;
          return (
            <li key={key} className="flex items-start gap-3 px-4 py-2.5 not-last:border-b">
              <Icon
                aria-hidden
                className={
                  available ? 'mt-0.5 size-4 shrink-0 text-success' : required ? 'mt-0.5 size-4 shrink-0 text-destructive' : 'mt-0.5 size-4 shrink-0 text-subtle-foreground'
                }
              />
              <div className="min-w-0 flex-1">
                <p>
                  {label}
                  <span className="sr-only">{available ? ': available' : ': unavailable'}</span>
                </p>
                <p className="text-caption text-muted-foreground">{purpose}</p>
              </div>
              {!required && <span className="text-caption text-subtle-foreground">Optional</span>}
            </li>
          );
        })}
      </ul>
    </SettingsSection>
  );
}
