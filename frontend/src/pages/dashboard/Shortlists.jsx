import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, MapPin, Pencil, Plus, Trash2, Undo2, Users, X } from 'lucide-react';
import { AdminInput, AdminModal, AdminRecordTable, AdminSelect, AdminTextarea, EmptyState, useAdminAction, useRowSelection, useSection } from '@okjt/dashboard';
import { Badge } from '@okjt/ui';
import api from '../../services/api';
import { AuthPhoto, JobPage, OutLink, SaveButton } from '../../components/AdminParts';
import { day, partLabel } from '../../format';
import { OPTION_KINDS, OPTION_STATUS, TALENT_PARTS, optionKind } from '../../preproduction';

const NEW = { kind: 'location', name: '', part: 'model', detail: '', link: '' };

function asForm(o, file) {
  const form = new FormData();
  ['kind', 'name', 'part', 'detail', 'link'].forEach((k) => form.append(k, o[k] ?? ''));
  if (file) form.append('photo', file);
  return form;
}

/**
 * Shortlists: the places and people being considered for the job, in one
 * place instead of an email chain. Each is an option until someone on the
 * job chooses or drops it; the job keeps who decided and when. A chosen
 * place goes on the brief, and a chosen person joins the job.
 */
export default function Shortlists() {
  const { data, isLoading } = useQuery({ queryKey: ['shortlists'], queryFn: () => api.get('/shortlists').then((res) => res.data) });
  const options = data?.options || [];
  const [editing, setEditing] = useState(null);
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const open = (o) => { setErrors({}); setFile(null); setEditing({ ...NEW, ...o, part: o.part || 'model', detail: o.detail || '', link: o.link || '' }); };

  const save = useAdminAction(
    ({ o, f }) => api.post(o.id ? `/shortlists/${o.id}` : '/shortlists', asForm(o, f), { headers: { 'Content-Type': 'multipart/form-data' } }),
    { success: 'Saved', invalidate: [['shortlists']], onSuccess: () => setEditing(null), onError: (err) => setErrors(err.response?.data?.errors || {}) },
  );
  const decide = useAdminAction(({ id, status }) => api.post(`/shortlists/${id}/decide`, { status }), { success: (res) => res.message, invalidate: [['shortlists']] });
  const use = useAdminAction((id) => api.post(`/shortlists/${id}/use`), { success: (res) => res.message, invalidate: [['shortlists'], ['people'], ['brief']] });
  const remove = useAdminAction((id) => api.delete(`/shortlists/${id}`), { confirm: 'Take this off the shortlist?', success: 'Taken off', invalidate: [['shortlists']] });
  const set = (k) => (ev) => setEditing({ ...editing, [k]: ev.target.value });
  const err = (k) => errors[k]?.[0];
  const can = data?.can_edit;
  const [kind, setKind] = useSection(OPTION_KINDS.map((k) => k.value));
  const rows = options.filter((o) => o.kind === kind);
  const waiting = (k) => options.filter((o) => o.kind === k && o.status === 'option').length;

  const pick = useRowSelection(rows, (o) => ({
    label: o.name,
    actions: [
      { id: 'choose', label: 'Choose', icon: Check, variant: 'secondary', hidden: o.status !== 'option', onClick: () => decide.run({ id: o.id, status: 'chosen' }) },
      { id: 'drop', label: 'Drop', icon: X, hidden: o.status !== 'option', onClick: () => decide.run({ id: o.id, status: 'dropped' }) },
      { id: 'use', label: optionKind(o.kind).use, icon: Plus, variant: 'secondary', hidden: o.status !== 'chosen' || !!o.used_at, onClick: () => use.run(o.id) },
      { id: 'undo', label: 'Undo', icon: Undo2, hidden: o.status === 'option', onClick: () => decide.run({ id: o.id, status: 'option' }) },
      { id: 'edit', label: 'Edit', icon: Pencil, onClick: () => open(o) },
      { id: 'remove', label: 'Take Off', icon: Trash2, variant: 'danger', onClick: () => remove.run(o.id) },
    ],
  }));
  const columns = [
    { id: 'name', label: kind === 'location' ? 'Place' : 'Name', primary: true },
    ...(kind === 'talent' ? [{ id: 'part', label: 'As', width: '7rem', render: (o) => o.part && partLabel(o.part) }] : []),
    { id: 'status', label: 'Status', width: '9.5rem', phone: true, render: (o) => <Badge tone={OPTION_STATUS[o.status].tone}>{o.used_at ? optionKind(o.kind).used : OPTION_STATUS[o.status].label}</Badge> },
    { id: 'detail', label: 'Notes', render: (o) => o.detail },
    { id: 'photo', label: 'Photo', detailOnly: true, render: (o) => o.has_photo && <AuthPhoto path={`/shortlists/${o.id}/photo?v=${o.photo_version}`} alt={o.name} className="max-h-72 w-full max-w-sm rounded-2xl object-cover" /> },
    { id: 'link', label: 'Link', detailOnly: true, render: (o) => o.link && <OutLink href={o.link} /> },
    { id: 'added', label: 'Added', detailOnly: true, render: (o) => `${day(o.created_at)}${o.added_by ? ` by ${o.added_by}` : ''}` },
    { id: 'decided', label: 'Decided', detailOnly: true, render: (o) => o.status !== 'option' && `${OPTION_STATUS[o.status].label} by ${o.decided_by || 'someone no longer on the job'}, ${day(o.decided_at)}${o.decision_note ? `: ${o.decision_note}` : ''}` },
  ];
  const one = optionKind(kind).one;

  return (
    <JobPage
      title="Shortlists"
      description="The places and people you’re considering. The job keeps who decided, and when."
      stats={[
        { label: 'Places to Decide', value: data ? waiting('location') : '–' },
        { label: 'People to Decide', value: data ? waiting('talent') : '–' },
        { label: 'Chosen', value: data ? options.filter((o) => o.status === 'chosen').length : '–' },
      ]}
      actions={can ? [{ id: `add-${kind}`, label: kind === 'location' ? 'Add a Place' : 'Add a Person', icon: Plus, variant: 'secondary', onClick: () => open({ kind }) }] : []}
      selection={can ? pick.selection : null}
      onSection={setKind}
      sections={OPTION_KINDS.map((k) => ({
        id: k.value, label: k.label, icon: k.value === 'location' ? MapPin : Users, count: options.filter((o) => o.kind === k.value).length, flush: true,
        description: k.value === 'location' ? 'A chosen place can go straight on the brief.' : 'A chosen person can join the job straight away.',
        render: () => (
          <AdminRecordTable label={k.label} rows={rows} columns={columns} detailTitle={(o) => o.name} {...(can ? pick.table : {})}
            empty={<EmptyState icon={k.value === 'location' ? MapPin : Users} loading={isLoading} message={`No ${k.label.toLowerCase()} yet. Add each ${one} you’re thinking of, with a photo or a link.`} />} />
        ),
      }))}
    >
      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? editing.name : editing?.kind === 'talent' ? 'Add a Person' : 'Add a Place'}>
        {editing && (
          <form onSubmit={(ev) => { ev.preventDefault(); save.run({ o: editing, f: file }); }} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className={editing.kind === 'talent' ? '' : 'sm:col-span-2'}>
                <AdminInput id="option-name" label={editing.kind === 'location' ? 'The place' : 'Their name'} placeholder={editing.kind === 'location' ? 'A beach house in Diani' : 'Achieng O.'}
                  value={editing.name} onChange={set('name')} error={err('name')} required />
              </div>
              {editing.kind === 'talent' && (
                <AdminSelect id="option-part" label="As" value={editing.part} onChange={set('part')} error={err('part')}>
                  {TALENT_PARTS.map((p) => <option key={p} value={p}>{partLabel(p)}</option>)}
                </AdminSelect>
              )}
              <div className="sm:col-span-2">
                <AdminTextarea id="option-detail" label="Notes (optional)" rows={2} placeholder={editing.kind === 'location' ? 'Good evening light; the owner wants KES 30,000 a day' : 'Free on the 3rd; did the winter lookbook'}
                  value={editing.detail} onChange={set('detail')} error={err('detail')} />
              </div>
              <div className="sm:col-span-2">
                <AdminInput id="option-link" type="url" label="A link (optional)" placeholder="https://" value={editing.link} onChange={set('link')} error={err('link')} />
              </div>
              <div className="sm:col-span-2">
                <AdminInput id="option-photo" type="file" accept=".jpg,.jpeg,.png,.webp" label={editing.has_photo ? 'A new photo, to replace this one' : 'A photo (optional): JPG, PNG or WebP, up to 5 MB'}
                  onChange={(ev) => setFile(ev.target.files?.[0] || null)} error={err('photo')} />
              </div>
            </div>
            <div className="flex justify-end"><SaveButton pending={save.pending} /></div>
          </form>
        )}
      </AdminModal>
    </JobPage>
  );
}
