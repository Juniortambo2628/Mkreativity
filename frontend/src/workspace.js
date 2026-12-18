import { useQuery } from '@tanstack/react-query';
import api from './services/api';

/** The job the dashboard works on: its address (slug), remembered in this browser. */
const KEY = 'workspace';

export function currentWorkspace() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export function openWorkspace(slug) {
  try { localStorage.setItem(KEY, slug); } catch { /* private window: this visit only */ }
}

/** Your jobs: [{ id, name, slug, status, role }]. */
export function useWorkspaces() {
  return useQuery({ queryKey: ['workspaces'], queryFn: () => api.get('/jobs').then((res) => res.data) });
}
