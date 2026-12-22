import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Pencil, Phone, Plus, Save, Trash2 } from 'lucide-react';
import {
  AdminInput, AdminRecordTable, AdminSelect, AdminTextarea, EditableFieldset, EmptyState,
  useAdminAction, useFilteredItems, useRowSelection, useSearch, useSection,
} from '@okjt/dashboard';
import api from '../../services/api';
import { FormDialog, JobPage } from '../../components/AdminParts';
import { day, partLabel, time } from '../../format';

/** Who everyone on the job calls on the day: someone on the job, with their phone. Never on the public link. */
function useContactOnSet() {
  const { data: people = [] } = useQuery({ queryKey: ['people'], queryFn: () => api.get('/people').then((res) => res.data) });
  const { data } = useQuery({ queryKey: ['call-sheet-contact'], queryFn: () => api.get('/call-sheet/contact').then((res) => res.data) });
  const [chosen, setChosen] = useState('');
  const [error, setError] = useState(null);
  useEffect(() => { if (data) setChosen(data.person_id ? String(data.person_id) : ''); }, [data]);
  const save = useAdminAction((id) => api.put('/call-sheet/contact', { person_id: id ? Number(id) : null }), {
    success: 'Saved', invalidate: [['call-sheet-contact']],
    onSuccess: () => setError(null), onError: (err) => setError(err.response?.data?.errors?.person_id?.[0] || null),
  });
  return {
    pending: save.pending,
    save: () => save.run(chosen),
    form: (
      <form onSubmit={(e) => { e.preventDefault(); save.run(chosen); }}>
        <EditableFieldset className="max-w-xl">
          <AdminSelect id="contact-on-set" label="Contact on set" value={chosen} onChange={(e) => setChosen(e.target.value)} error={error}>
            <option value="">Nobody yet</option>
            {people.map((p) => (
              <option key={p.id} value={p.id} disabled={!p.phone}>{p.name} · {p.role || partLabel(p.part)}{p.phone ? '' : ' (no phone yet)'}</option>
            ))}
          </AdminSelect>
        </EditableFieldset>
      </form>
    ),
  };
}

/** The call sheet: what happens when and where, in time order. Everyone with the job link sees it. */
export default function CallSheet() {
  const { data: items = [], isLoading } = useQuery({ queryKey: ['call-sheet'], queryFn: () => api.get('/call-sheet').then((res) => res.data) });
  const { searchQuery } = useSearch();
  const shown = useFilteredItems(items, searchQuery);
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const open = (item) => { setErrors({}); setEditing(item); };

  const save = useAdminAction(
    (item) => (item.id ? api.put(`/call-sheet/${item.id}`, item) : api.post('/call-sheet', item)),
    { success: 'Saved', invalidate: [['call-sheet']], onSuccess: () => setEditing(null), onError: (err) => setErrors(err.response?.data?.errors || {}) },
  );
  const remove = useAdminAction((id) => api.delete(`/call-sheet/${id}`), {
    confirm: 'Take this off the call sheet?', success: 'Removed from the call sheet', invalidate: [['call-sheet']],
  });
  const set = (k) => (e) => setEditing({ ...editing, [k]: e.target.value });
  const err = (k) => errors[k]?.[0];

  const contact = useContactOnSet();
  const [section, setSection] = useSection(['day', 'contact']);
  const times = (item) => `${time(item.starts_at)}${item.ends_at ? `–${time(item.ends_at)}` : ''}`;
  const severalDays = new Set(items.map((item) => day(item.starts_at))).size > 1;
  const pick = useRowSelection(section === 'day' ? shown : [], (item) => ({
    label: item.title,
    actions: [
      { id: 'edit', label: 'Edit', icon: Pencil, variant: 'secondary', onClick: () => open(item) },
      { id: 'remove', label: 'Take Off', icon: Trash2, variant: 'danger', onClick: () => remove.run(item.id) },
    ],
  }));

  return (
    <JobPage
      title="Call Sheet"
      description="What happens when, and where. Everyone with the job’s link sees it."
      search={section === 'day' ? 'Search the call sheet' : undefined}
      actions={section === 'day'
        ? [{ id: 'add-call', label: 'Add to the Call Sheet', icon: Plus, variant: 'secondary', onClick: () => open({ starts_at: '', ends_at: '', title: '', location: '', notes: '' }) }]
        : [{ id: 'save-contact', label: 'Save the Contact', icon: Save, variant: 'secondary', onClick: contact.save, disabled: contact.pending }]}
      selection={pick.selection}
      onSection={setSection}
      sections={[
        {
          id: 'day', label: 'The Day', icon: CalendarClock, count: items.length, flush: true, description: 'In time order, in Kenyan time.',
          render: () => (
            <AdminRecordTable label="Call sheet" rows={shown} detailTitle={(item) => item.title} {...pick.table}
              columns={[
                { id: 'title', label: 'What', primary: true },
                { id: 'time', label: 'Time', width: '8rem', phone: true, render: times },
                { id: 'location', label: 'Where', width: '11rem' },
                { id: 'date', label: 'Day', width: '10rem', detailOnly: !severalDays, render: (item) => day(item.starts_at) },
                { id: 'notes', label: 'Notes', detailOnly: true },
              ]}
              empty={<EmptyState icon={CalendarClock} loading={isLoading} searchQuery={searchQuery} message="Nothing on the call sheet yet." />} />
          ),
        },
        { id: 'contact', label: 'Contact on Set', icon: Phone, description: 'Who everyone on the job calls on the day. Their name and phone show on the shoot day page, for the people on the job only.', render: () => contact.form },
      ]}
    >
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit the Call Sheet' : 'Add to the Call Sheet'} errors={errors} pending={save.pending}
        onSubmit={() => save.run({ ...editing, ends_at: editing.ends_at || null })}
        sections={!editing ? [] : [
          {
            id: 'when', label: 'What and When', hint: 'In Kenyan time', fields: ['title', 'starts_at', 'ends_at'],
            content: (<>
              <AdminInput id="call-title" label="What" placeholder="Hair and make-up" value={editing.title} onChange={set('title')} error={err('title')} required />
              <div className="grid gap-4 sm:grid-cols-2">
                <AdminInput id="call-starts" type="datetime-local" label="Starts" value={editing.starts_at} onChange={set('starts_at')} error={err('starts_at')} required />
                <AdminInput id="call-ends" type="datetime-local" label="Ends (optional)" value={editing.ends_at || ''} onChange={set('ends_at')} error={err('ends_at')} />
              </div>
            </>),
          },
          {
            id: 'where', label: 'Where and Notes', hint: 'Both optional', fields: ['location', 'notes'],
            content: (<>
              <AdminInput id="call-location" label="Where" placeholder="Villa 2" value={editing.location || ''} onChange={set('location')} error={err('location')} />
              <AdminTextarea id="call-notes" label="Notes" rows={4} value={editing.notes || ''} onChange={set('notes')} error={err('notes')} />
            </>),
          },
        ]} />
    </JobPage>
  );
}
