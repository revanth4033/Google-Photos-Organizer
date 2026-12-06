import { createBrowserRouter } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { RouteErrorPage } from '@/components/shared/RouteErrorPage';
import { ActivityPage } from '@/features/activity/ActivityPage';
import { NewBackupPage } from '@/features/backup/NewBackupPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { NotFoundPage } from '@/components/shared/NotFoundPage';
import { paths } from './paths';

export const router = createBrowserRouter([
  {
    path: paths.dashboard,
    Component: AppShell,
    ErrorBoundary: RouteErrorPage,
    children: [
      { index: true, Component: DashboardPage },
      { path: paths.newBackup.slice(1), Component: NewBackupPage },
      { path: paths.activity.slice(1), Component: ActivityPage },
      { path: paths.settings.slice(1), Component: SettingsPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
