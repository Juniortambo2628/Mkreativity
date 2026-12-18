import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Plus } from 'lucide-react';
import { AuthError, AuthField, AuthSubmit, useAuth } from '@okjt/dashboard';
import AuthLayout from '../components/AuthLayout';
import api from '../services/api';
import { openWorkspace, useWorkspaces } from '../workspace';
import { roleLabel } from '../dashboard.config';

/** Your jobs: open one, or start a new one. */
export default function Workspaces() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const { data: workspaces = [], isLoading } = useWorkspaces();
  const [name, setName] = useState('');
  const [error, setError] = useState(null);

  const open = (slug) => {
    openWorkspace(slug);
    navigate('/dashboard');
  };

  const create = useMutation({
    mutationFn: () => api.post('/jobs', { name }).then((res) => res.data),
    onSuccess: (created) => {
      // In the list before the dashboard looks for it there.
      queryClient.setQueryData(['workspaces'], (list = []) => [...list, created]);
      open(created.slug);
    },
    onError: (err) => setError(err.response?.data?.message || 'Something went wrong. Try again.'),
  });

  return (
    <AuthLayout
      title="Your jobs"
      subtitle={user ? `Signed in as ${user.email}.` : null}
      footer={<button type="button" onClick={logout} className="hover:text-body">Sign out</button>}
    >
      {!isLoading && workspaces.length > 0 && (
        <ul className="mb-8 space-y-2">
          {workspaces.map((w) => (
            <li key={w.id}>
              <button type="button" onClick={() => open(w.slug)} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white px-5 py-4 text-left hover:border-accent">
                <span>
                  <span className="block text-sm font-semibold text-ink">{w.name}</span>
                  <span className="block text-xs text-muted">{roleLabel(w.role)}</span>
                </span>
                <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <AuthError>{error}</AuthError>
      <form onSubmit={(e) => { e.preventDefault(); setError(null); create.mutate(); }} className="space-y-4">
        <AuthField id="new-workspace" label="Start a new job" placeholder="Job name" value={name} onChange={(e) => setName(e.target.value)} required />
        <AuthSubmit loading={create.isPending}><Plus className="h-4 w-4" aria-hidden="true" /> Create</AuthSubmit>
      </form>
      {!isLoading && workspaces.length === 0 && <p className="mt-6 text-sm text-muted">Jobs you start or are invited to show up here.</p>}
    </AuthLayout>
  );
}
