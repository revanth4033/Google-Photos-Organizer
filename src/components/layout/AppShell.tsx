import { Outlet, ScrollRestoration } from 'react-router';
import { PwaUpdateBanner } from '@/components/shared/PwaUpdateBanner';
import { MobileHeader } from './MobileHeader';
import { Sidebar } from './Sidebar';

export function AppShell() {
  return (
    <div className="min-h-dvh bg-surface">
      <Sidebar />
      <div className="flex min-h-dvh flex-col md:pl-sidebar">
        <MobileHeader />
        <PwaUpdateBanner />
        <main id="main" className="flex-1 px-page-sm pt-8 pb-16 md:px-page md:pt-10">
          <div className="mx-auto w-full max-w-content">
            <Outlet />
          </div>
        </main>
      </div>
      <ScrollRestoration />
    </div>
  );
}
