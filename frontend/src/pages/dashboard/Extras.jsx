import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { CircleCheck, CircleHelp, ExternalLink, FileDown, Music, Pencil, Plus, Trash2 } from 'lucide-react';
import { AdminInput, AdminRecordTable, AdminSelect, AdminTextarea, EmptyState, useAdminAction, useSection } from '@okjt/dashboard';
import { Badge } from '@okjt/ui';
import api from '../../services/api';
import { download } from '../../download';
import { FormDialog, JobPage, OutLink, usePickedRow } from '../../components/AdminParts';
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
    await download(`/extras/${e.id}/proof`, e.proof.file.name);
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
  const lists = { all: extras, open: extras.filter((e) => e.status !== 'clear'), clear: extras.filter((e) => e.status === 'clear') };
  const [section, setSection] = useSection(Object.keys(lists));

  const pick = usePickedRow(lists[section], (e) => ({
    label: e.name,
    actions: [
      { id: 'edit', label: 'Edit', icon: Pencil, variant: 'secondary', onClick: () => open(e) },
      { id: 'proof', label: `Open the Proof${e.proof?.file ? ` (${size(e.proof.file.size)})` : ''}`, icon: FileDown, hidden: !e.proof?.file, onClick: () => openProof(e) },
      { id: 'proof-link', label: 'Open the Proof Link', icon: ExternalLink, hidden: !e.proof?.link, onClick: () => window.open(e.proof.link, '_blank', 'noopener,noreferrer') },
      { id: 'remove', label: 'Take Off', icon: Trash2, variant: 'danger', onClick: () => remove.run(e.id) },
    ],
  }));
  const columns = [
    { id: 'name', label: 'Name', primary: true },
    { id: 'kind', label: 'What It Is', width: '7rem', render: (e) => extraKind(e.kind) },
    { id: 'status', label: 'Status', width: '8rem', phone: true, render: (e) => <Badge tone={EXTRA_STATUS[e.status].tone}>{EXTRA_STATUS[e.status].label}</Badge> },
    { id: 'chosen', label: 'Chosen By', width: '11rem', render: (e) => (e.chosen_by ? e.chosen_by.name : 'Not noted'), detail: (e) => (e.chosen_by ? `${e.chosen_by.name} (${partLabel(e.chosen_by.part).toLowerCase()})` : 'Who chose it isn’t noted') },
    { id: 'detail', label: 'Where It Shows', detailOnly: true },
    { id: 'cleared', label: 'Cleared By', detailOnly: true, render: (e) => e.status === 'clear' && e.cleared_at && `${e.cleared_by || 'Someone no longer on the job'}, ${day(e.cleared_at)}` },
    { id: 'proof', label: 'Proof', detailOnly: true, render: (e) => e.proof && [e.proof.file && `${e.proof.file.name} (${size(e.proof.file.size)})`, e.proof.note].filter(Boolean).join('. ') },
    { id: 'proof_link', label: 'Proof Link', detailOnly: true, render: (e) => e.proof?.link && <OutLink href={e.proof.link}>Open the proof link</OutLink> },
  ];
  const table = (rows, message) => (
    <AdminRecordTable label="Extras" rows={rows} columns={columns} detailTitle={(e) => e.name} {...(data?.can_edit ? pick.table : pick.shown)}
      empty={<EmptyState icon={Music} loading={isLoading} message={message} />} />
  );
  const none = 'No extras yet. Add each song, place and artwork that shows in the work. If there are none, there’s nothing to clear.';

  return (
    <JobPage
      title="Extras"
      description="The music, places and artwork in the work. Clear needs proof."
      stats={[
        { label: 'Clear', value: c ? c.clear : '–' },
        { label: 'To Ask About', value: c ? c.ask : '–' },
        { label: 'To Replace', value: c ? c.replace : '–' },
      ]}
      actions={data?.can_edit ? [{ id: 'add-extra', label: 'Add an Extra', icon: Plus, variant: 'secondary', onClick: () => open({ ...NEW }) }] : []}
      selection={data?.can_edit ? pick.selection : null}
      onSection={setSection}
      sections={[
        { id: 'all', label: 'All Extras', icon: Music, count: extras.length, flush: true, description: left > 0 ? `The licence can be signed once every extra is clear. ${left === 1 ? 'One is' : `${left} are`} still open.` : 'Mark each one clear, ask or replace.', render: () => table(lists.all, none) },
        { id: 'open', label: 'Still Open', icon: CircleHelp, count: lists.open.length, flush: true, description: 'To ask about, or to replace, before anyone signs.', render: () => table(lists.open, extras.length ? 'Nothing open: every extra is clear.' : none) },
        { id: 'clear', label: 'Clear', icon: CircleCheck, count: lists.clear.length, flush: true, description: 'Allowed, with the proof kept.', render: () => table(lists.clear, extras.length ? 'Nothing is clear yet. Clear needs proof: the permission or licence, or a link to it.' : none) },
      ]}
    >
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? editing.name : 'Add an Extra'} errors={errors} pending={save.pending}
        onSubmit={() => save.run({ e: editing, f: file })}
        sections={!editing ? [] : [
          {
            id: 'extra', label: 'The Extra', hint: 'What it is, and who chose it', fields: ['kind', 'name', 'detail', 'chosen_by_person_id'],
            content: (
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
              </div>
            ),
          },
          {
            id: 'proof', label: 'Clearing It', hint: 'How it stands, and the proof', fields: ['status', 'proof', 'proof_link', 'proof_note'],
            content: (<>
              <AdminSelect id="extra-status" label="How it stands" value={editing.status} onChange={set('status')} error={err('status')}>
                {Object.entries(EXTRA_STATUS).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
              </AdminSelect>
              <p className="text-sm text-soft">{EXTRA_STATUS[editing.status].hint}</p>
              <fieldset className="space-y-4 border-t border-line pt-4">
                <legend className="sr-only">The proof</legend>
                <AdminInput id="extra-proof" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" label={editing.proof?.file ? `A new file, to replace ${editing.proof.file.name}` : `The permission or licence${editing.status === 'clear' ? '' : ', when you have it'}: a PDF or a photo, up to 10 MB`}
                  onChange={(ev) => setFile(ev.target.files?.[0] || null)} error={err('proof')} />
                {file && <p className="text-sm text-soft">Chosen: {file.name}</p>}
                <AdminInput id="extra-proof-link" type="url" label="Or a link to it" placeholder="https://" value={editing.proof_link} onChange={set('proof_link')} error={err('proof_link')} />
                <AdminTextarea id="extra-proof-note" label="A note (optional)" rows={2} placeholder="Written permission from the owner, 2 January" value={editing.proof_note} onChange={set('proof_note')} error={err('proof_note')} />
              </fieldset>
            </>),
          },
        ]} />
    </JobPage>
  );
}
