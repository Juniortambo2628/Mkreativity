import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { CircleCheck, CircleHelp, FileDown, Music, Plus, Replace } from 'lucide-react';
import {
  AdminCard, AdminInput, AdminListPanel, AdminModal, AdminPageHero, AdminPageLayout, AdminSelect, AdminSummaryCards, AdminTextarea,
  DeleteButton, EmptyState, useAdminAction,
} from '@okjt/dashboard';
import api from '../../services/api';
import { Pill } from '../../components/Parts.jsx';
import { OutlineButton, SaveButton } from '../../components/AdminParts';
import { day, partLabel } from '../../format';
import { EXTRA_KINDS, EXTRA_STATUS, extraKind } from '../../licence';

const NEW = { kind: 'music', name: '', detail: '', chosen_by_person_id: '', status: 'ask', proof_link: '', proof_note: '' };
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** The form as the server takes it: multipart, so a proof file can go with it. */
function asForm(e, file) {
  const form = new FormData();
  ['kind', 'name', 'detail', 'chosen_by_person_id', 'status', 'proof_link', 'proof_note'].forEach((k) => form.append(k, e[k] ?? ''));
  if (file) form.append('proof', file);
  return form;
}

/** Opens the proof file: it needs the sign-in, so it's fetched, not linked. */
async function openProof(e) {
  try {
    const res = await api.get(`/extras/${e.id}/proof`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = Object.assign(document.createElement('a'), { href: url, download: e.proof.file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast.error('That didn’t open. Try again in a moment.');
  }
}

/**
 * The extras check: each track, place or artwork in the work, marked clear,
 * ask or replace. "Clear" needs proof (a file, a link or both), and records
 * who cleared it. The licence can't be signed until every one is clear.
 */
export default function Extras() {
  const { data, isLoading } = useQuery({ queryKey: ['extras'], queryFn: () => api.get('/extras').then((res) => res.data) });
  const { data: people = [] } = useQuery({ queryKey: ['people'], queryFn: () => api.get('/people').then((res) => res.data) });
  const extras = data?.extras || [];
  const [editing, setEditing] = useState(null);
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const open = (e) => {
    setErrors({}); setFile(null);
    setEditing(e.id ? { ...NEW, ...e, chosen_by_person_id: e.chosen_by?.id ?? '', detail: e.detail || '', proof_link: e.proof?.link || '', proof_note: e.proof?.note || '' } : e);
  };

  const save = useAdminAction(
    ({ e, f }) => api.post(e.id ? `/extras/${e.id}` : '/extras', asForm(e, f), { headers: { 'Content-Type': 'multipart/form-data' } }),
    { success: 'Saved', invalidate: [['extras'], ['licence']], onSuccess: () => setEditing(null), onError: (err) => setErrors(err.response?.data?.errors || {}) },
  );
  const remove = useAdminAction((id) => api.delete(`/extras/${id}`), {
    confirm: 'Take this off the extras? It stays in the version history.', success: 'Taken off', invalidate: [['extras'], ['licence']],
  });
  const set = (k) => (ev) => setEditing({ ...editing, [k]: ev.target.value });
  const err = (k) => errors[k]?.[0];
  const c = data?.counts;
  const left = c ? c.ask + c.replace : 0;

  return (
    <AdminPageLayout
      fill
      hero={<AdminPageHero title="Extras" breadcrumb="Extras" description="The music, places and artwork in the work. Mark each one clear, ask or replace. Clear needs proof: the permission or licence, or a link to it." />}
      summary={<AdminSummaryCards cards={[
        { label: 'Clear', value: c ? c.clear : '–', icon: CircleCheck },
        { label: 'To ask about', value: c ? c.ask : '–', icon: CircleHelp },
        { label: 'To replace', value: c ? c.replace : '–', icon: Replace },
      ]} />}
      actions={data?.can_edit ? [{ id: 'add-extra', label: 'Add an extra', icon: Plus, onClick: () => open({ ...NEW }) }] : []}
    >
      {left > 0 && (
        <AdminCard className="mb-4">
          <p className="text-sm text-soft">The licence can be signed once every extra is clear. {left === 1 ? 'One is' : `${left} are`} still open.</p>
        </AdminCard>
      )}

      <AdminListPanel>
        {extras.length === 0 ? (
          <EmptyState icon={Music} loading={isLoading} message="No extras yet. Add each song, place and artwork that shows in the work. If there are none, there's nothing to clear." />
        ) : (
          <ul className="divide-y divide-line">
            {extras.map((e) => (
              <li key={e.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <button type="button" onClick={() => data.can_edit && open(e)} className="min-w-0 text-left" disabled={!data.can_edit}>
                  <span className="block font-semibold text-ink">{e.name}</span>
                  <span className="mt-1 block text-sm text-soft">{extraKind(e.kind)}{e.detail ? ` · ${e.detail}` : ''}</span>
                  <span className="mt-1 block text-sm text-soft">
                    {e.chosen_by ? `Chosen by ${e.chosen_by.name} (${partLabel(e.chosen_by.part).toLowerCase()})` : 'Who chose it isn’t noted'}
                    {e.status === 'clear' && e.cleared_at ? ` · Cleared by ${e.cleared_by || 'someone no longer on the job'}, ${day(e.cleared_at)}` : ''}
                  </span>
                  {e.proof?.note && <span className="mt-1 block text-sm text-soft">{e.proof.note}</span>}
                </button>
                <span className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                  <Pill tone={EXTRA_STATUS[e.status].tone}>{EXTRA_STATUS[e.status].label}</Pill>
                  {e.proof?.link && <a href={e.proof.link} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-accent-strong hover:underline">Proof link</a>}
                  {e.proof?.file && data.can_edit && <OutlineButton icon={FileDown} onClick={() => openProof(e)}>{`Proof (${size(e.proof.file.size)})`}</OutlineButton>}
                  {data.can_edit && <DeleteButton onClick={() => remove.run(e.id)} />}
                </span>
              </li>
            ))}
          </ul>
        )}
      </AdminListPanel>

      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? editing.name : 'Add an extra'}>
        {editing && (
          <form onSubmit={(ev) => { ev.preventDefault(); save.run({ e: editing, f: file }); }} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminSelect id="extra-kind" label="What it is" value={editing.kind} onChange={set('kind')} error={err('kind')}>
                {EXTRA_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </AdminSelect>
              <AdminInput id="extra-name" label="Name" placeholder={editing.kind === 'music' ? 'The track, and who made it' : editing.kind === 'place' ? 'A private beach house' : 'A mural on the back wall'}
                value={editing.name} onChange={set('name')} error={err('name')} required />
              <div className="sm:col-span-2">
                <AdminInput id="extra-detail" label="Where it shows, and whose it is (optional)" placeholder="In every look; the owner lives next door" value={editing.detail} onChange={set('detail')} error={err('detail')} />
              </div>
              <AdminSelect id="extra-chosen-by" label="Who chose it" value={editing.chosen_by_person_id} onChange={set('chosen_by_person_id')} error={err('chosen_by_person_id')}>
                <option value="">Not noted</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name} ({partLabel(p.part).toLowerCase()})</option>)}
              </AdminSelect>
              <AdminSelect id="extra-status" label="How it stands" value={editing.status} onChange={set('status')} error={err('status')}>
                {Object.entries(EXTRA_STATUS).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
              </AdminSelect>
            </div>
            <p className="text-sm text-soft">{EXTRA_STATUS[editing.status].hint}</p>
            <fieldset className="space-y-4 rounded-lg border border-line p-4">
              <legend className="px-1 text-sm font-medium text-tone-600">The proof{editing.status === 'clear' ? '' : ' (when you have it)'}</legend>
              <AdminInput id="extra-proof" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" label={editing.proof?.file ? `A new file, to replace ${editing.proof.file.name}` : 'The permission or licence: a PDF or a photo, up to 10 MB'}
                onChange={(ev) => setFile(ev.target.files?.[0] || null)} error={err('proof')} />
              <AdminInput id="extra-proof-link" type="url" label="Or a link to it" placeholder="https://" value={editing.proof_link} onChange={set('proof_link')} error={err('proof_link')} />
              <AdminTextarea id="extra-proof-note" label="A note (optional)" rows={2} placeholder="Written permission from the owner, 2 January" value={editing.proof_note} onChange={set('proof_note')} error={err('proof_note')} />
            </fieldset>
            <div className="flex justify-end"><SaveButton pending={save.pending} /></div>
          </form>
        )}
      </AdminModal>
    </AdminPageLayout>
  );
}
