import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Plus } from 'lucide-react';
import {
  AdminInput, AdminListPanel, AdminModal, AdminPageHero, AdminPageLayout, AdminSectionCard, AdminSelect, AdminTextarea, EditableFieldset,
  DeleteButton, EmptyState, useAdminAction, useFilteredItems, useSearch,
} from '@okjt/dashboard';
import api from '../../services/api';
import { SaveButton } from '../../components/AdminParts';
import { day, partLabel, time } from '../../format';

/** Who everyone on the job calls on the day: someone on the job, with their phone. Never on the public link. */
function ContactOnSet() {
  const { data: people = [] } = useQuery({ queryKey: ['people'], queryFn: () => api.get('/people').then((res) => res.data) });
  const { data } = useQuery({ queryKey: ['call-sheet-contact'], queryFn: () => api.get('/call-sheet/contact').then((res) => res.data) });
  const [chosen, setChosen] = useState('');
  const [error, setError] = useState(null);
  useEffect(() => { if (data) setChosen(data.person_id ? String(data.person_id) : ''); }, [data]);
  const save = useAdminAction((id) => api.put('/call-sheet/contact', { person_id: id ? Number(id) : null }), {
    success: 'Saved', invalidate: [['call-sheet-contact']],
    onSuccess: () => setError(null), onError: (err) => setError(err.response?.data?.errors?.person_id?.[0] || null),
  });
  return (
    <AdminSectionCard className="mb-4" title="Contact on set" description="Who everyone on the job calls on the day. Their name and phone show on the shoot day page, for the people on the job only.">
      <form onSubmit={(e) => { e.preventDefault(); save.run(chosen); }}>
        <EditableFieldset className="flex flex-wrap items-end gap-3 p-5">
          <div className="min-w-[16rem] flex-1">
            <AdminSelect id="contact-on-set" label="Contact on set" value={chosen} onChange={(e) => setChosen(e.target.value)} error={error}>
              <option value="">Nobody yet</option>
              {people.map((p) => (
                <option key={p.id} value={p.id} disabled={!p.phone}>{p.name} · {p.role || partLabel(p.part)}{p.phone ? '' : ' (no phone yet)'}</option>
              ))}
            </AdminSelect>
          </div>
          <SaveButton pending={save.pending} />
        </EditableFieldset>
      </form>
    </AdminSectionCard>
  );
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

  return (
    <AdminPageLayout
      fill
      hero={<AdminPageHero title="Call sheet" breadcrumb="Call sheet" description="What happens when, and where. Everyone with the job link sees it." />}
      search="Search the call sheet"
      actions={[{ id: 'add-call', label: 'Add to the call sheet', icon: Plus, onClick: () => open({ starts_at: '', ends_at: '', title: '', location: '', notes: '' }) }]}
    >
      <ContactOnSet />
      <AdminListPanel>
        {shown.length === 0 ? (
          <EmptyState icon={CalendarClock} loading={isLoading} searchQuery={searchQuery} message="Nothing on the call sheet yet." />
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 px-5 py-4">
                <button type="button" onClick={() => open(item)} className="min-w-0 text-left">
                  <span className="block text-sm text-soft">{day(item.starts_at)} · {time(item.starts_at)}{item.ends_at ? `–${time(item.ends_at)}` : ''}</span>
                  <span className="mt-1 block font-semibold text-ink">{item.title}</span>
                  {(item.location || item.notes) && <span className="mt-1 block truncate text-sm text-soft">{[item.location, item.notes].filter(Boolean).join(' · ')}</span>}
                </button>
                <DeleteButton onClick={() => remove.run(item.id)} />
              </li>
            ))}
          </ul>
        )}
      </AdminListPanel>

      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit the call sheet' : 'Add to the call sheet'}>
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); save.run({ ...editing, ends_at: editing.ends_at || null }); }} className="space-y-4">
            <AdminInput id="call-title" label="What" placeholder="Hair and make-up" value={editing.title} onChange={set('title')} error={err('title')} required />
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminInput id="call-starts" type="datetime-local" label="Starts" value={editing.starts_at} onChange={set('starts_at')} error={err('starts_at')} required />
              <AdminInput id="call-ends" type="datetime-local" label="Ends (optional)" value={editing.ends_at || ''} onChange={set('ends_at')} error={err('ends_at')} />
            </div>
            <AdminInput id="call-location" label="Where" placeholder="Villa 2" value={editing.location || ''} onChange={set('location')} error={err('location')} />
            <AdminTextarea id="call-notes" label="Notes" rows={3} value={editing.notes || ''} onChange={set('notes')} error={err('notes')} />
            <div className="flex justify-end"><SaveButton pending={save.pending} /></div>
          </form>
        )}
      </AdminModal>
    </AdminPageLayout>
  );
}
