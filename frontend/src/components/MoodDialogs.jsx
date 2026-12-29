import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Heart, Plus, Trash2, X } from 'lucide-react';
import { AdminInput, AdminModal, AdminTextarea } from '@okjt/dashboard';
import { Button } from '@okjt/ui';
import { toast } from 'react-hot-toast';
import api from '../services/api';
import { dayTime } from '../format';
import { HEX, KINDS, TONES, kindOf, nameOf } from '../mood';
import { SaveButton } from './AdminParts';

/** A choice of a few, one at a time, on the dialogs' white. */
function Choices({ legend, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-tone-600">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ id, label, icon: Icon, paper }) => (
          <label key={id} className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm text-ink has-focus-visible:outline-2 has-focus-visible:outline-accent ${value === id ? 'border-ink bg-contrast/10 font-medium' : 'border-line'}`}>
            <input type="radio" name={legend} value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
            {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
            {paper !== undefined && <span aria-hidden="true" className="h-4 w-4 rounded-full border border-line" style={{ backgroundColor: paper || undefined }} />}
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Colours({ value, onChange, errors }) {
  const change = (i, part) => onChange(value.map((c, n) => (n === i ? { ...c, ...part } : c)));
  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-tone-600">The colours</legend>
      <ul className="space-y-2">
        {value.map((c, i) => (
          <li key={i} className="flex items-center gap-2">
            <input type="color" aria-label={`Colour ${i + 1}, pick it`} value={HEX.test(c.hex) ? c.hex : '#000000'} onChange={(e) => change(i, { hex: e.target.value.toUpperCase() })} className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-line bg-transparent p-0.5" />
            <AdminInput bare aria-label={`Colour ${i + 1}, its code`} value={c.hex} onChange={(e) => change(i, { hex: e.target.value })} error={errors[`colours.${i}.hex`]?.[0]} className="max-w-[7.5rem]" />
            <AdminInput bare aria-label={`Colour ${i + 1}, its name`} placeholder="Name (optional)" maxLength={40} value={c.name || ''} onChange={(e) => change(i, { name: e.target.value })} className="min-w-0" />
            <button type="button" aria-label={`Take off colour ${i + 1}`} onClick={() => onChange(value.filter((_, n) => n !== i))} disabled={value.length === 1} className="rounded-full p-2 text-soft hover:text-ink disabled:opacity-40"><X className="h-4 w-4" aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      {Object.entries(errors).filter(([k]) => k.startsWith('colours')).slice(0, 1).map(([k, [message]]) => <p key={k} role="alert" className="mt-1 text-xs text-red-500">{message}</p>)}
      {value.length < 12 && <div className="mt-3"><Button size="sm" icon={Plus} onClick={() => onChange([...value, { hex: '#C2A878', name: '' }])}>Add a Colour</Button></div>}
    </fieldset>
  );
}

const CAPTIONS = {
  photo: ['A caption (optional)', 'Evening light, linen, nothing posed'], palette: ['What it’s for (optional)', 'Sea, sand and linen'], note: ['A title (optional)', 'The feel'],
  link: ['What it is (optional)', 'Our Pinterest board'], heading: ['The words', 'Bare feet, no props'], section: ['Its name', 'Styling'],
};

/**
 * Add a piece to the mood board, or change what one says.
 * `piece`: { id?, kind, caption, link, body, colours, tone }; `onSave(piece, files)`.
 */
export function PieceDialog({ piece, errors = {}, pending, onChange, onSave, onClose }) {
  const [files, setFiles] = useState([]);
  const set = (part) => onChange({ ...piece, ...part });
  const err = (k) => errors[k]?.[0];
  const [captionLabel, captionHint] = CAPTIONS[piece.kind];
  const many = files.length > 1;
  return (
    <AdminModal isOpen onClose={onClose} size="lg" title={piece.id ? `Change the ${kindOf(piece.kind).label}` : 'Add to the Board'}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); onSave(piece, files); }} className="space-y-4">
        {!piece.id && <Choices legend="What to add" options={KINDS} value={piece.kind} onChange={(kind) => set({ kind })} />}
        {piece.kind === 'photo' && !piece.id && (
          <AdminInput id="mood-photo" type="file" multiple accept=".jpg,.jpeg,.png,.webp" label="One photo or several: JPG, PNG or WebP" onChange={(e) => setFiles([...e.target.files])} error={err('photo')} />
        )}
        {piece.kind === 'palette' && <Colours value={piece.colours} onChange={(colours) => set({ colours })} errors={errors} />}
        {piece.kind === 'note' && <AdminTextarea id="mood-body" label="The note" rows={4} maxLength={1000} value={piece.body} onChange={(e) => set({ body: e.target.value })} error={err('body')} />}
        {(piece.kind === 'link' || piece.kind === 'photo') && !many && (
          <AdminInput id="mood-link" type="url" label={piece.kind === 'link' ? 'The link: a Pinterest board, a film, a reference' : 'Where it’s from: a link (optional)'} placeholder="https://" value={piece.link} onChange={(e) => set({ link: e.target.value })} error={err('link')} />
        )}
        {!many && <AdminInput id="mood-caption" label={captionLabel} placeholder={captionHint} maxLength={200} value={piece.caption} onChange={(e) => set({ caption: e.target.value })} error={err('caption')} />}
        {(piece.kind === 'note' || piece.kind === 'section') && <Choices legend="Its colour" options={Object.entries(TONES).map(([id, t]) => ({ id, ...t }))} value={piece.tone} onChange={(tone) => set({ tone })} />}
        <div className="flex justify-end"><SaveButton pending={pending}>{piece.id ? 'Save' : many ? `Add ${files.length} Photos` : 'Add It'}</SaveButton></div>
      </form>
    </AdminModal>
  );
}

/** What the team says about one piece. Viewers too; never on the job's link. */
export function CommentsDialog({ item, canEdit, onClose }) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const act = useMutation({
    mutationFn: (call) => call(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['mood'] }),
    onError: (e) => toast.error(e.response?.data?.message || 'That didn’t work. Try again.'),
  });
  const say = (e) => {
    e.preventDefault();
    if (body.trim()) act.mutate(() => api.post(`/mood/${item.id}/comments`, { body: body.trim() }), { onSuccess: () => setBody('') });
  };
  return (
    <AdminModal isOpen onClose={onClose} title={nameOf(item)}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-soft">{item.by ? `Added by ${item.by} · ` : ''}Only the team sees this, never the job’s link.</p>
          <Button size="sm" icon={Heart} aria-pressed={item.liked} disabled={act.isPending} onClick={() => act.mutate(() => api.post(`/mood/${item.id}/like`))}>
            {item.liked ? 'Liked' : 'Like'}{item.likes ? ` · ${item.likes}` : ''}
          </Button>
        </div>
        {item.comments.length > 0 && (
          <ul aria-label="Comments" className="space-y-4">
            {item.comments.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="text-soft"><span className="font-medium text-ink">{c.mine ? 'You' : c.by}</span> · {dayTime(c.at)}</p>
                  <p className="mt-1 whitespace-pre-line text-body [overflow-wrap:anywhere]">{c.body}</p>
                </div>
                {(c.mine || canEdit) && <button type="button" aria-label={`Delete ${c.mine ? 'your' : `${c.by}’s`} comment`} disabled={act.isPending} onClick={() => act.mutate(() => api.delete(`/mood/comments/${c.id}`))} className="rounded-full p-2 text-soft hover:text-ink"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={say} className="space-y-3">
          <AdminTextarea id="mood-comment" label="Say something about it" rows={3} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} />
          <div className="flex justify-end"><SaveButton pending={act.isPending}>Comment</SaveButton></div>
        </form>
      </div>
    </AdminModal>
  );
}
