import { AppMark } from './AppMark';
import { SidebarFooter } from './SidebarFooter';
import { SidebarNav } from './SidebarNav';

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-sidebar flex-col border-r bg-surface-sunken md:flex">
      <div className="flex h-16 items-center px-4">
        <AppMark />
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2">
        <SidebarNav />
      </div>
      <div className="px-3 pb-4">
        <SidebarFooter />
      </div>
    </aside>
  );
}
