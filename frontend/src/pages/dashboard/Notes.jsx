import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NotebookPen, Plus } from 'lucide-react';
import {
  AdminInput, AdminListPanel, AdminModal, AdminPageHero, AdminPageLayout, AdminTextarea,
  DeleteButton, EmptyState, useAdminAction, useFilteredItems, useSearch,
} from '@okjt/dashboard';
import api from '../../services/api';

/**
 * The starter module: a list with search, add and edit in a dialog, delete
 * with a confirmation. Saving goes through useAdminAction (confirm, pending,
 * toast, refresh; hidden for viewers). Copy this page for your own modules.
 */
export default function Notes() {
  const { data: notes = [], isLoading } = useQuery({ queryKey: ['notes'], queryFn: () => api.get('/notes').then((res) => res.data) });
  const { searchQuery } = useSearch();
  const shown = useFilteredItems(notes, searchQuery);
  const [editing, setEditing] = useState(null);

  const save = useAdminAction(
    (note) => (note.id ? api.put(`/notes/${note.id}`, note) : api.post('/notes', note)),
    { success: 'Note saved', invalidate: [['notes']], onSuccess: () => setEditing(null) },
  );
  const remove = useAdminAction((id) => api.delete(`/notes/${id}`), {
    confirm: 'Delete this note?', success: 'Note deleted', invalidate: [['notes']],
  });

  return (
    <AdminPageLayout
      fill
      hero={<AdminPageHero title="Notes" breadcrumb="Notes" description="Decisions, reminders and anything worth writing down." />}
      search="Search notes"
      actions={[{ id: 'add-note', label: 'Add note', icon: Plus, onClick: () => setEditing({ title: '', body: '' }) }]}
    >
      <AdminListPanel>
        {shown.length === 0 ? (
          <EmptyState icon={NotebookPen} loading={isLoading} searchQuery={searchQuery} message="No notes yet." />
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((note) => (
              <li key={note.id} className="flex items-start justify-between gap-4 px-5 py-4">
                <button type="button" onClick={() => setEditing(note)} className="min-w-0 text-left">
                  <span className="block font-semibold text-ink">{note.title}</span>
                  {note.body && <span className="mt-1 block truncate text-sm text-soft">{note.body}</span>}
                </button>
                <DeleteButton onClick={() => remove.run(note.id)} />
              </li>
            ))}
          </ul>
        )}
      </AdminListPanel>

      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit note' : 'Add note'}>
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); save.run(editing); }} className="space-y-4">
            <AdminInput id="note-title" label="Title" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} required />
            <AdminTextarea id="note-body" label="Note" rows={6} value={editing.body || ''} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
            <div className="flex justify-end">
              <button type="submit" disabled={save.pending} className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-[color:var(--color-on-accent,#ffffff)] hover:bg-accent-strong disabled:opacity-60">Save</button>
            </div>
          </form>
        )}
      </AdminModal>
    </AdminPageLayout>
  );
}
