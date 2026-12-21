import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, Image, Link2, Plus } from 'lucide-react';
import {
  AdminInput, AdminListPanel, AdminModal, AdminPageHero, AdminPageLayout, AdminSectionCard, AdminSummaryCards,
  DeleteButton, EmptyState, useAdminAction,
} from '@okjt/dashboard';
import api from '../../services/api';
import { Pill } from '../../components/Parts.jsx';
import { AuthPhoto, SaveButton } from '../../components/AdminParts';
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

  return (
    <AdminPageLayout
      hero={<AdminPageHero title="Mood board" breadcrumb="Mood board" description="Photos and links that show the look of the work. Everyone with the job’s link sees them, and each model, creator and crew member marks the board as seen from their own job page." />}
      summary={<AdminSummaryCards cards={[
        { label: 'Photos', value: data ? items.filter((m) => m.has_photo).length : '–', icon: Image },
        { label: 'Links', value: data ? items.filter((m) => !m.has_photo).length : '–', icon: Link2 },
        { label: 'Seen it as it is now', value: data ? `${current} of ${people.length}` : '–', icon: Eye },
      ]} />}
      actions={data?.can_edit ? [{ id: 'add-mood', label: 'Add a photo or link', icon: Plus, onClick: () => open({ ...NEW }) }] : []}
    >
      <div className="space-y-6">
        <AdminListPanel>
          {items.length === 0 ? (
            <EmptyState icon={Image} loading={isLoading} message="Nothing on the board yet. Add the photos and links that show the look: the light, the styling, the feel." />
          ) : (
            <ul className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((m) => (
                <li key={m.id} className="min-w-0">
                  <button type="button" onClick={() => data.can_edit && open(m)} disabled={!data.can_edit} className="block w-full text-left">
                    {m.has_photo
                      ? <AuthPhoto path={`/mood/${m.id}/photo?v=${m.photo_version}`} alt={m.caption || 'From the mood board'} className="aspect-[4/5] w-full rounded-xl object-cover" />
                      : <span className="flex aspect-[4/5] w-full items-center justify-center rounded-xl border border-line text-soft"><Link2 className="h-6 w-6" aria-hidden="true" /></span>}
                    <span className="mt-2 block truncate text-sm text-ink">{m.caption || (m.link ? new URL(m.link).hostname : 'No caption')}</span>
                  </button>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    {m.link ? <a href={m.link} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-accent-strong hover:underline">Open the link</a> : <span />}
                    {data.can_edit && <DeleteButton onClick={() => remove.run(m.id)} />}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AdminListPanel>

        <AdminSectionCard title="Who has seen it" description="Models, creators and crew mark the board as seen from their own job page. When you add something, they’re asked to look again.">
          {people.length === 0 ? (
            <p className="text-sm text-soft">No models, creators or crew on the job yet. Once they’re on People and fees, you’ll see here who has looked.</p>
          ) : (
            <ul className="divide-y divide-line">
              {people.map((p) => (
                <li key={`${p.name}${p.part}`} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="min-w-0 text-ink">{p.name}<span className="text-soft"> · {partLabel(p.part)}</span></span>
                  <Pill tone={p.up_to_date ? 'ok' : p.seen_at ? 'wait' : 'info'}>
                    {p.up_to_date ? `Seen, ${day(p.seen_at)}` : p.seen_at ? 'Changed since they looked' : 'Not yet'}
                  </Pill>
                </li>
              ))}
            </ul>
          )}
        </AdminSectionCard>
      </div>

      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'On the mood board' : 'Add a photo or link'}>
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
    </AdminPageLayout>
  );
}
