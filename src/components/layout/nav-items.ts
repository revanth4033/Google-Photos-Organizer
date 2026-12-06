import { FolderPlus, History, LayoutGrid, Settings, type LucideIcon } from 'lucide-react';
import { paths } from '@/app/paths';

export interface NavItem {
  readonly label: string;
  readonly to: string;
  readonly icon: LucideIcon;
  /** Match only the exact path (needed for the index route). */
  readonly end?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', to: paths.dashboard, icon: LayoutGrid, end: true },
  { label: 'New Backup', to: paths.newBackup, icon: FolderPlus },
  { label: 'Activity', to: paths.activity, icon: History },
  { label: 'Settings', to: paths.settings, icon: Settings },
];
