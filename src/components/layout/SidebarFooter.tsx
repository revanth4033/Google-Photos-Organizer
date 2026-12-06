import { ShieldCheck } from 'lucide-react';
import { InstallAppButton } from '@/components/shared/InstallAppButton';

export function SidebarFooter() {
  return (
    <div className="flex flex-col gap-3">
      <InstallAppButton />
      <div className="flex items-start gap-2 rounded-md px-2.5 text-caption text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-px size-3.5 shrink-0 text-success" />
        <p>Everything is processed on this device. Nothing is uploaded.</p>
      </div>
    </div>
  );
}
