import { RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { usePwaStore } from '@/stores';

/** Non-blocking notice that a new version is ready. The user chooses when to reload. */
export function PwaUpdateBanner() {
  const updateAvailable = usePwaStore((s) => s.updateAvailable);
  const applyUpdate = usePwaStore((s) => s.applyUpdate);
  const dismissUpdate = usePwaStore((s) => s.dismissUpdate);
  const [updating, setUpdating] = useState(false);

  if (!updateAvailable || !applyUpdate) return null;

  return (
    <div role="status" className="flex items-center justify-between gap-3 border-b bg-brand-subtle px-page-sm py-2 md:px-page">
      <p className="flex items-center gap-2 text-body">
        <RefreshCw aria-hidden className="size-4 text-brand" />
        A new version of Photos Organizer is available.
      </p>
      <div className="flex items-center gap-1">
        <Button
          size="sm"
          disabled={updating}
          onClick={() => {
            setUpdating(true);
            void applyUpdate();
          }}
        >
          {updating ? 'Updating…' : 'Reload to update'}
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={dismissUpdate}>
          <X />
        </Button>
      </div>
    </div>
  );
}
