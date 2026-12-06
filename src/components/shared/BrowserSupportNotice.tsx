import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useBrowserCapabilities } from '@/hooks/use-browser-capabilities';
import { supportsBackupWorkflow } from '@/lib/browser-support';

/** Explains, in plain language, why the backup workflow is unavailable in this browser. */
export function BrowserSupportNotice({ className }: { className?: string }) {
  const caps = useBrowserCapabilities();
  if (supportsBackupWorkflow(caps)) return null;

  let detail: string;
  if (!caps.secureContext) {
    detail = 'Local file access only works on a secure (HTTPS) connection or on localhost.';
  } else if (!caps.directoryPicker) {
    detail = caps.isLikelyChromium
      ? 'This version of your browser can’t open folders you choose. Update Chrome to the latest version.'
      : 'This browser can’t open folders you choose. Safari and Firefox don’t support the File System Access API yet.';
  } else {
    detail = 'Some browser storage features this app relies on are unavailable, for example in a private window.';
  }

  return (
    <Alert variant="warning" className={className}>
      <TriangleAlert />
      <AlertTitle>Use Google Chrome on macOS</AlertTitle>
      <AlertDescription>
        <p>
          {detail} You can still browse the app, but you won’t be able to scan a Takeout folder.
        </p>
      </AlertDescription>
    </Alert>
  );
}
