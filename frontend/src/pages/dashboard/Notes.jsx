import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react';
import { AdminInput, AdminModal, AdminRecordTable, AdminTextarea, EmptyState, useAdminAction, useFilteredItems, useRowSelection, useSearch } from '@okjt/dashboard';
import api from '../../services/api';
import { JobPage, SaveButton } from '../../components/AdminParts';

/** Notes on the job: decisions, reminders and anything worth writing down. */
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

  const pick = useRowSelection(shown, (note) => ({
    label: note.title,
    actions: [
      { id: 'edit', label: 'Edit', icon: Pencil, variant: 'secondary', onClick: () => setEditing(note) },
      { id: 'delete', label: 'Delete', icon: Trash2, variant: 'danger', onClick: () => remove.run(note.id) },
    ],
  }));

  return (
    <JobPage
      title="Notes"
      description="Decisions, reminders and anything worth writing down."
      search="Search notes"
      actions={[{ id: 'add-note', label: 'Add a Note', icon: Plus, variant: 'secondary', onClick: () => setEditing({ title: '', body: '' }) }]}
      selection={pick.selection}
      sections={[{
        id: 'notes', label: 'Notes', icon: NotebookPen, count: notes.length, flush: true,
        render: () => (
          <AdminRecordTable label="Notes" rows={shown} detailTitle={(note) => note.title} {...pick.table}
            columns={[
              { id: 'title', label: 'Title', primary: true },
              { id: 'body', label: 'Note', render: (note) => note.body, detail: (note) => note.body && <span className="whitespace-pre-line">{note.body}</span> },
            ]}
            empty={<EmptyState icon={NotebookPen} loading={isLoading} searchQuery={searchQuery} message="No notes yet." />} />
        ),
      }]}
    >
      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit Note' : 'Add a Note'}>
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); save.run(editing); }} className="space-y-4">
            <AdminInput id="note-title" label="Title" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} required />
            <AdminTextarea id="note-body" label="Note" rows={6} value={editing.body || ''} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
            <div className="flex justify-end">
              <SaveButton pending={save.pending} />
            </div>
          </form>
        )}
      </AdminModal>
    </JobPage>
  );
}
