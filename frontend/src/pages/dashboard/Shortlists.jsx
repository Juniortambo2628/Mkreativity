import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, CircleCheck, MapPin, Plus, Undo2, Users, X } from 'lucide-react';
import {
  AdminInput, AdminModal, AdminPageHero, AdminPageLayout, AdminSectionCard, AdminSelect, AdminSummaryCards, AdminTextarea,
  DeleteButton, EmptyState, useAdminAction,
} from '@okjt/dashboard';
import api from '../../services/api';
import { Pill } from '../../components/Parts.jsx';
import { AuthPhoto, OutlineButton, QuietButton, SaveButton } from '../../components/AdminParts';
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
  const count = (kind, status) => options.filter((o) => o.kind === kind && (!status || o.status === status)).length;
  const can = data?.can_edit;

  return (
    <AdminPageLayout
      hero={<AdminPageHero title="Shortlists" breadcrumb="Shortlists" description="The places and people you’re considering, with photos and links, in one place. Choose or drop each one; the job keeps who decided and when. A chosen place goes on the brief, and a chosen person joins the job." />}
      summary={<AdminSummaryCards cards={[
        { label: 'Places to decide', value: data ? count('location', 'option') : '–', icon: MapPin },
        { label: 'People to decide', value: data ? count('talent', 'option') : '–', icon: Users },
        { label: 'Chosen', value: data ? options.filter((o) => o.status === 'chosen').length : '–', icon: CircleCheck },
      ]} />}
      actions={can ? OPTION_KINDS.map((k) => ({ id: `add-${k.value}`, label: `Add a ${k.one}`, icon: Plus, onClick: () => open({ kind: k.value }) })) : []}
    >
      <div className="space-y-6">
        {OPTION_KINDS.map((k) => {
          const list = options.filter((o) => o.kind === k.value);
          return (
            <AdminSectionCard key={k.value} title={k.label}>
              {list.length === 0 ? (
                <EmptyState icon={k.value === 'location' ? MapPin : Users} loading={isLoading}
                  message={k.value === 'location' ? 'No places yet. Add each place you’re thinking of, with a photo or a link.' : 'No people yet. Add each model, creator or crew member you’re thinking of.'} />
              ) : (
                <ul className="divide-y divide-line">
                  {list.map((o) => (
                    <li key={o.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:gap-4">
                      {o.has_photo && <AuthPhoto path={`/shortlists/${o.id}/photo?v=${o.photo_version}`} alt={o.name} className="h-20 w-20 shrink-0 rounded-xl object-cover" />}
                      <button type="button" onClick={() => can && open(o)} disabled={!can} className="min-w-0 flex-1 text-left">
                        <span className="block font-semibold text-ink">{o.name}</span>
                        <span className="mt-1 block text-sm text-soft">{[o.part && partLabel(o.part), o.detail].filter(Boolean).join(' · ') || 'No notes'}</span>
                        <span className="mt-1 block text-sm text-soft">
                          {o.status === 'option' ? `Added${o.added_by ? ` by ${o.added_by}` : ''}, ${day(o.created_at)}` : `${OPTION_STATUS[o.status].label} by ${o.decided_by || 'someone no longer on the job'}, ${day(o.decided_at)}`}
                          {o.decision_note ? `: ${o.decision_note}` : ''}
                        </span>
                        {o.link && <a href={o.link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="mt-1 inline-block text-sm font-medium text-accent-strong hover:underline">Open the link</a>}
                      </button>
                      <span className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                        <Pill tone={OPTION_STATUS[o.status].tone}>{OPTION_STATUS[o.status].label}</Pill>
                        {can && o.status === 'option' && <>
                          <OutlineButton icon={Check} onClick={() => decide.run({ id: o.id, status: 'chosen' })}>Choose</OutlineButton>
                          <QuietButton icon={X} onClick={() => decide.run({ id: o.id, status: 'dropped' })}>Drop</QuietButton>
                        </>}
                        {can && o.status === 'chosen' && !o.used_at && <OutlineButton icon={Plus} onClick={() => use.run(o.id)}>{optionKind(o.kind).use}</OutlineButton>}
                        {o.used_at && <Pill tone="info">{optionKind(o.kind).used}</Pill>}
                        {can && o.status !== 'option' && <QuietButton icon={Undo2} onClick={() => decide.run({ id: o.id, status: 'option' })}>Undo</QuietButton>}
                        {can && <DeleteButton onClick={() => remove.run(o.id)} />}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </AdminSectionCard>
          );
        })}
      </div>

      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? editing.name : `Add a ${optionKind(editing?.kind || 'location').one}`}>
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
    </AdminPageLayout>
  );
}
