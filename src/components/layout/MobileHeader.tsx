import { Menu } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { AppMark } from './AppMark';
import { SidebarFooter } from './SidebarFooter';
import { SidebarNav } from './SidebarNav';

/** Header with a slide-over navigation menu, shown below the `md` breakpoint. */
export function MobileHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-surface-sunken/90 px-4 backdrop-blur md:hidden">
      <AppMark />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Open navigation">
            <Menu />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 gap-0 bg-surface-sunken p-0">
          <SheetHeader className="h-16 justify-center px-4">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">Move between sections of the app</SheetDescription>
            <AppMark />
          </SheetHeader>
          <div className="flex-1 px-3 py-2">
            <SidebarNav onNavigate={() => setOpen(false)} />
          </div>
          <div className="px-3 pb-4">
            <SidebarFooter />
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
