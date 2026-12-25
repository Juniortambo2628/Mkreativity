import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Eye, Image, Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import { AdminInput, AdminModal, AdminRecordTable, EmptyState, useAdminAction, useSection } from '@okjt/dashboard';
import { Badge } from '@okjt/ui';
import api from '../../services/api';
import { AuthPhoto, JobPage, SaveButton, usePickedRow } from '../../components/AdminParts';
import { day, partLabel } from '../../format';

const NEW = { caption: '', link: '' };

/**
 * The mood board: photos and links that show the look of the work, kept on
 * the job instead of in emails. It's on the job's link, and each model,
 * creator and crew member marks it as seen from their job page; here you see
 * who has, and who hasn't looked since it last changed.
 */
export default function MoodBoard() {
  const { data, isLoading } = useQuery({ queryKey: ['mood'], queryFn: () => api.get('/mood').then((res) => res.data) });
  const items = data?.items || [];
  const people = data?.people || [];
  const [editing, setEditing] = useState(null);
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const open = (m) => { setErrors({}); setFile(null); setEditing({ ...NEW, ...m, caption: m.caption || '', link: m.link || '' }); };

  const save = useAdminAction(({ m, f }) => {
    if (m.id) return api.post(`/mood/${m.id}`, { caption: m.caption, link: m.link });
    const form = new FormData();
    form.append('caption', m.caption);
    form.append('link', m.link);
    if (f) form.append('photo', f);
    return api.post('/mood', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  }, { success: 'Saved', invalidate: [['mood']], onSuccess: () => setEditing(null), onError: (err) => setErrors(err.response?.data?.errors || {}) });
  const remove = useAdminAction((id) => api.delete(`/mood/${id}`), { confirm: 'Take this off the mood board?', success: 'Taken off', invalidate: [['mood']] });
  const set = (k) => (ev) => setEditing({ ...editing, [k]: ev.target.value });
  const err = (k) => errors[k]?.[0];
  const current = people.filter((p) => p.up_to_date).length;

  const [section, setSection] = useSection(['board', 'seen']);
  const nameOf = (m) => m.caption || (m.link ? new URL(m.link).hostname : 'No caption');
  const pick = usePickedRow(section === 'board' ? items : [], (m) => ({
    label: nameOf(m),
    actions: [
      { id: 'open', label: 'Open the Link', icon: ExternalLink, readOnly: true, hidden: !m.link, onClick: () => window.open(m.link, '_blank', 'noopener,noreferrer') },
      { id: 'edit', label: 'Edit', icon: Pencil, variant: 'secondary', onClick: () => open(m) },
      { id: 'remove', label: 'Take Off', icon: Trash2, variant: 'danger', onClick: () => remove.run(m.id) },
    ],
  }));

  return (
    <JobPage
      title="Mood Board"
      description="Photos and links that show the look of the work."
      stats={[
        { label: 'Photos', value: data ? items.filter((m) => m.has_photo).length : '–' },
        { label: 'Links', value: data ? items.filter((m) => !m.has_photo).length : '–' },
        { label: 'Seen It as It Is Now', value: data ? `${current} of ${people.length}` : '–' },
      ]}
      actions={data?.can_edit ? [{ id: 'add-mood', label: 'Add a Photo or Link', icon: Plus, variant: 'secondary', onClick: () => open({ ...NEW }) }] : []}
      selection={pick.selection}
      onSection={setSection}
      sections={[
        {
          id: 'board', label: 'The Board', icon: Image, count: items.length, description: 'Everyone with the job’s link sees it. Pick a photo or link to change it.',
          render: () => (items.length === 0 ? (
            <EmptyState icon={Image} loading={isLoading} message="Nothing on the board yet. Add the photos and links that show the look: the light, the styling, the feel." />
          ) : (
            <ul className="grid grid-cols-2 gap-4 @xl:grid-cols-3 @3xl:grid-cols-4">
              {items.map((m) => {
                const picked = pick.row?.id === m.id;
                return (
                  <li key={m.id} data-picked={picked || undefined} className="min-w-0">
                    <button type="button" aria-pressed={picked} onClick={() => pick.table.onSelect(picked ? null : m.id)} className="block w-full rounded-2xl text-left">
                      {m.has_photo
                        ? <AuthPhoto path={`/mood/${m.id}/photo?v=${m.photo_version}`} alt={m.caption || 'From the mood board'} className={`aspect-[4/5] w-full rounded-2xl object-cover ${picked ? 'ring-2 ring-accent' : ''}`} />
                        : <span className={`flex aspect-[4/5] w-full items-center justify-center rounded-2xl border border-line text-soft ${picked ? 'ring-2 ring-accent' : ''}`}><Link2 className="h-6 w-6" aria-hidden="true" /></span>}
                      <span className="mt-2 block truncate text-sm text-ink">{nameOf(m)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )),
        },
        {
          id: 'seen', label: 'Who Has Seen It', icon: Eye, count: people.length, flush: true, description: 'They mark it as seen from their own job page. When you add something, they’re asked to look again.',
          render: () => (
            <AdminRecordTable label="Who has seen the mood board" rows={people} rowId={(p) => `${p.name}${p.part}`} details={false}
              columns={[
                { id: 'name', label: 'Name', primary: true },
                { id: 'part', label: 'Part', width: '8rem', render: (p) => partLabel(p.part) },
                { id: 'status', label: 'Status', width: '10rem', phone: true, render: (p) => <Badge tone={p.up_to_date ? 'ok' : p.seen_at ? 'wait' : 'neutral'}>{p.up_to_date ? 'Seen' : p.seen_at ? 'Look again' : 'Not yet'}</Badge> },
                { id: 'seen_at', label: 'Last Looked', width: '10rem', render: (p) => p.seen_at && day(p.seen_at) },
              ]}
              empty={<EmptyState icon={Eye} message="No models, creators or crew on the job yet. Once they’re on People and Fees, you’ll see here who has looked." />} />
          ),
        },
      ]}
    >
      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'On the Mood Board' : 'Add a Photo or Link'}>
        {editing && (
          <form onSubmit={(ev) => { ev.preventDefault(); save.run({ m: editing, f: file }); }} className="space-y-4">
            {!editing.id && (
              <AdminInput id="mood-photo" type="file" accept=".jpg,.jpeg,.png,.webp" label="A photo: JPG, PNG or WebP, up to 5 MB"
                onChange={(ev) => setFile(ev.target.files?.[0] || null)} error={err('photo')} />
            )}
            <AdminInput id="mood-link" type="url" label={editing.has_photo ? 'A link (optional)' : 'Or a link: a Pinterest board, a reference'} placeholder="https://" value={editing.link} onChange={set('link')} error={err('link')} />
            <AdminInput id="mood-caption" label="A caption (optional)" placeholder="Evening light, linen, nothing posed" value={editing.caption} onChange={set('caption')} error={err('caption')} />
            <div className="flex justify-end"><SaveButton pending={save.pending} /></div>
          </form>
        )}
      </AdminModal>
    </JobPage>
  );
}
