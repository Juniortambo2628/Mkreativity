import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { DashboardProvider, DashboardShell } from '@okjt/dashboard';
import { PermissionsProvider } from '@okjt/ui';
import { dashboard } from '../../dashboard.config';
import { currentWorkspace, useWorkspaces } from '../../workspace';

/** The dashboard of the workspace you opened, with your role in it (viewers may only look). */
export default function Dashboard() {
  const { search, key } = useLocation();
  const { data: workspaces, isLoading } = useWorkspaces();
  if (isLoading) return null;
  const workspace = workspaces?.find((w) => w.slug === currentWorkspace());
  if (!workspace) return <Navigate to={dashboard.shell.logo.to} replace />;

  const permissions = { role: workspace.role, isOwner: workspace.role === 'owner', canEdit: workspace.role !== 'viewer' };
  return (
    <PermissionsProvider value={permissions}>
      <DashboardProvider dashboard={dashboard}>
        <DashboardShell>
          {/* A record picked in the search opens its page afresh, on the page already open too. */}
          <Outlet key={search.includes('pick=') ? key : 'page'} context={{ workspace }} />
        </DashboardShell>
      </DashboardProvider>
    </PermissionsProvider>
  );
}
