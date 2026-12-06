import { cn } from '@/lib/utils';

/** The app icon + wordmark used in the sidebar and mobile header. */
export function AppMark({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <img
        src="/favicon.svg"
        alt=""
        className="size-7 shrink-0 rounded-[7px] dark:ring-1 dark:ring-white/15"
        width={28}
        height={28}
      />
      <div className="min-w-0 leading-tight">
        <p className="truncate text-[13px] font-semibold tracking-[-0.01em]">Photos Organizer</p>
        <p className="truncate text-caption text-muted-foreground">for Google Takeout</p>
      </div>
    </div>
  );
}
