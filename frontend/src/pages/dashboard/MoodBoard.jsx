import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpToLine, Check, Copy, ExternalLink, Eye, Image, LayoutGrid, MessageCircle, Minus, Move, Palette, Pencil, Plus, Redo2, Trash2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { AdminRecordTable, EmptyState, useAdminAction, useSection } from '@okjt/dashboard';
import { Badge } from '@okjt/ui';
import { toast } from 'react-hot-toast';
import api from '../../services/api';
import { AuthPhoto, JobPage, usePickedRow } from '../../components/AdminParts';
import MoodCanvas from '../../components/MoodCanvas';
import { CommentsDialog, PieceDialog } from '../../components/MoodDialogs';
import { day, list, partLabel } from '../../format';
import { STARTERS, coloursIn, coloursOf, nameOf, onBoard, readyPhoto, resize, tidy } from '../../mood';

const KEY = ['mood'];
const EVERY = 4000; // how often the board is asked for again, to see what the others did
const ZOOMS = [1, 1.5, 2, 3];
const NEW = { kind: 'photo', caption: '', link: '', body: '', tone: 'sand', colours: [{ hex: '#C2A878', name: '' }] };
const PLACE = ({ id, x, y, w, h, z }) => ({ id, x, y, w, h, z });
const photoPath = (m) => `/mood/${m.id}/photo?v=${m.photo_version}`;

/** Someone is typing, or a dialog is open: the board's own keys wait. */
const busyElsewhere = (e) => e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('[aria-modal="true"]');

/** One piece, sent: a photo as a form, the rest as they are. */
async function send(piece, file) {
  const { kind, caption, link, body, tone, colours, x, y } = piece;
  const at = x === undefined ? {} : { x: Math.round(Math.max(0, x)), y: Math.round(Math.max(0, y)) };
  if (kind === 'photo') {
    const form = new FormData();
    form.append('kind', kind);
    if (caption) form.append('caption', caption);
    if (link) form.append('link', link);
    if (file) form.append('photo', await readyPhoto(file));
    Object.entries(at).forEach(([k, v]) => form.append(k, v));
    return api.post('/mood', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  }
  return api.post('/mood', { ...at, ...words({ kind, caption, link, body, tone, colours }) });
}
/** What a piece of its kind says, and nothing it can't. */
function words({ kind, caption, link, body, tone, colours }) {
  return {
    kind, caption,
    ...(kind === 'link' || kind === 'photo' ? { link } : {}),
    ...(kind === 'note' ? { body } : {}),
    ...(kind === 'note' || kind === 'section' ? { tone } : {}),
    ...(kind === 'palette' ? { colours } : {}),
  };
}

/**
 * The mood board (Kevin, 29 December 2026: a board to build together): photos,
 * colour palettes, notes, links, headings and sections, dragged into place.
 * Owners and editors arrange it, several at once; viewers look, like and
 * comment. It's on the job's link, and each model, creator and crew member
 * marks it as seen from their job page; here you see who has.
 *
 * Working together: the board is asked for again every few seconds, except
 * while a move of yours is on its way. The latest move of a piece wins.
 */
export default function MoodBoard() {
  const queryClient = useQueryClient();
  const on = useRef(null); // the piece you've picked, for the others to see
  const moves = useRef(new Map()); // moves waiting to be sent
  const stamp = useRef(0); // goes up with each move, so an older answer doesn't undo it
  const timer = useRef(null);
  const { data, isLoading } = useQuery({
    queryKey: KEY,
    refetchInterval: EVERY,
    queryFn: async () => {
      const was = stamp.current;
      const res = await api.get('/mood', { params: on.current ? { on: on.current } : undefined });
      const mine = queryClient.getQueryData(KEY);
      return mine && (moves.current.size || was !== stamp.current) ? { ...res.data, items: mine.items } : res.data;
    },
  });
  const items = data?.items || [];
  const people = data?.people || [];
  const here = data?.here || [];
  const canEdit = !!data?.can_edit;
  const current = people.filter((p) => p.up_to_date).length;
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });

  const [section, setSection] = useSection(['board', 'seen']);
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const [reading, setReading] = useState(null); // the piece whose comments are open
  const [mode, setMode] = useState(null); // null, 'arrange' or 'place'
  const [zoom, setZoom] = useState(0);
  const [history, setHistory] = useState({ done: [], undone: [] });

  const photo = useCallback((m, className) => <AuthPhoto path={photoPath(m)} alt="" className={className} />, []);

  /* Moving: shown at once, sent together a moment later. */
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const pieces = [...moves.current.values()];
    if (!pieces.length) return;
    try {
      await api.post('/mood/arrange', { pieces });
    } catch (e) {
      toast.error(e.response?.data?.message || 'That move didn’t save. The board is as it was.', { id: 'mood-arrange' });
    }
    // Moved again while this was on its way: that one is still to send.
    for (const p of pieces) if (moves.current.get(p.id) === p) moves.current.delete(p.id);
    if (!moves.current.size) queryClient.invalidateQueries({ queryKey: KEY });
  }, [queryClient]);
  useEffect(() => () => { flush(); }, [flush]);

  const place = useCallback((pieces) => {
    stamp.current += 1;
    const to = new Map(pieces.map((p) => [p.id, p]));
    queryClient.setQueryData(KEY, (d) => d && { ...d, items: d.items.map((m) => (to.has(m.id) ? { ...m, ...to.get(m.id) } : m)) });
    for (const p of pieces) moves.current.set(p.id, p);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 350);
  }, [queryClient, flush]);
  /** Pieces moved, from how they were to how they are; one step to undo. Quick key presses on one piece are one step. */
  const arrange = useCallback((before, after) => {
    const was = new Map(before.map((m) => [m.id, m]));
    const from = before.map(PLACE);
    const to = after.map((p) => PLACE({ ...was.get(p.id), ...p }));
    place(to);
    setHistory(({ done }) => {
      const last = done.at(-1);
      const same = last && Date.now() - last.at < 800 && last.to.length === to.length && last.to.every((p, i) => p.id === to[i].id);
      return { done: same ? [...done.slice(0, -1), { from: last.from, to, at: Date.now() }] : [...done.slice(-49), { from, to, at: Date.now() }], undone: [] };
    });
  }, [place]);
  const undo = () => { const step = history.done.at(-1); if (step) { place(step.from); setHistory({ done: history.done.slice(0, -1), undone: [...history.undone, step] }); } };
  const redo = () => { const step = history.undone.at(-1); if (step) { place(step.to); setHistory({ done: [...history.done, { ...step, at: 0 }], undone: history.undone.slice(0, -1) }); } };

  /* Adding and changing. */
  const open = (m) => { setErrors({}); setEditing({ ...NEW, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== null)), tone: m.tone || (m.id ? 'plain' : 'sand') }); };
  const save = useAdminAction(async ({ piece, files }) => {
    if (piece.id) return api.post(`/mood/${piece.id}`, words(piece));
    if (piece.kind !== 'photo' || files.length < 2) return send(piece, files[0]);
    for (const f of files) await send({ kind: 'photo' }, f); // one at a time, so each finds its own gap
    return null;
  }, { success: 'On the board', invalidate: [KEY], onSuccess: () => setEditing(null), onError: (err) => { setErrors(err.response?.data?.errors || {}); refresh(); } });
  const add = useAdminAction(async (pieces) => { for (const [piece, file] of pieces) await send(piece, file); },
    { success: 'On the board', invalidate: [KEY], onError: refresh });
  const addPhotos = (files, at) => add.run(files.map((f, i) => [{ kind: 'photo', ...(at && { x: at.x + i * 40, y: at.y + i * 40 }) }, f]));
  const copy = useAdminAction((m) => api.post(`/mood/${m.id}/copy`), { success: 'Copied', invalidate: [KEY] });
  const remove = useAdminAction((m) => api.delete(`/mood/${m.id}`), { confirm: 'Take this off the mood board?', success: 'Taken off', invalidate: [KEY] });
  const takeColours = useAdminAction(async (m) => {
    const { data: file } = await api.get(photoPath(m), { responseType: 'blob' });
    const colours = (await coloursOf(file)).map((hex) => ({ hex }));
    return send({ kind: 'palette', caption: m.caption ? `From “${m.caption}”`.slice(0, 200) : 'From a photo', colours });
  }, { success: 'Its colours are on the board', invalidate: [KEY] });

  const restack = (m, front) => {
    const z = items.map((o) => o.z);
    arrange([m], [{ ...m, z: front ? Math.max(...z) + 1 : Math.min(...z) - 1 }]);
  };
  const scale = (m, by) => arrange([m], [{ id: m.id, ...(m.kind === 'photo' ? resize(m, m.w * by, m.h * by) : onBoard({ ...m, w: m.w * by, h: m.h * by })) }]);

  const pick = usePickedRow(section === 'board' ? items : [], (m) => ({
    label: mode === 'place' ? 'Tap where it goes' : nameOf(m),
    actions: mode === 'place' ? [{ id: 'cancel', label: 'Leave It There', onClick: () => setMode('arrange') }]
      : mode === 'arrange' ? [
        { id: 'move', label: 'Move', icon: Move, onClick: () => setMode('place') },
        { id: 'bigger', label: 'Bigger', icon: Plus, onClick: () => scale(m, 1.15) },
        { id: 'smaller', label: 'Smaller', icon: Minus, onClick: () => scale(m, 1 / 1.15) },
        { id: 'front', label: 'To the Front', icon: ArrowUpToLine, onClick: () => restack(m, true) },
        { id: 'back', label: 'To the Back', icon: ArrowDownToLine, onClick: () => restack(m, false) },
        { id: 'done', label: 'Done', icon: Check, variant: 'secondary', onClick: () => setMode(null) },
      ] : [
        { id: 'open', label: 'Open the Link', icon: ExternalLink, readOnly: true, hidden: !m.link, onClick: () => window.open(m.link, '_blank', 'noopener,noreferrer') },
        { id: 'edit', label: 'Edit', icon: Pencil, variant: 'secondary', onClick: () => open(m) },
        { id: 'comments', label: m.comments?.length ? `Comments · ${m.comments.length}` : 'Comment', icon: MessageCircle, readOnly: true, onClick: () => setReading(m.id) },
        { id: 'arrange', label: 'Arrange', icon: Move, onClick: () => setMode('arrange') },
        { id: 'copy', label: 'Copy', icon: Copy, onClick: () => copy.run(m) },
        { id: 'colours', label: 'Take Its Colours', icon: Palette, hidden: !m.has_photo, loading: takeColours.pending, onClick: () => takeColours.run(m) },
        { id: 'remove', label: 'Take Off', icon: Trash2, variant: 'danger', onClick: () => remove.run(m) },
      ],
  }));
  const { selectedId, onSelect } = pick.table;
  const picked = pick.row ? selectedId : null;
  useEffect(() => { on.current = picked; setMode(null); }, [picked]);

  /* The board's keys: undo, redo, Escape, and pasting a photo, a link, colours or words. */
  const keys = useRef({});
  keys.current = { undo, redo, addPhotos, add, onSelect, canEdit: canEdit && section === 'board', placing: mode === 'place' };
  useEffect(() => {
    const onKey = (e) => {
      const k = keys.current;
      if (busyElsewhere(e)) return;
      if (e.key === 'Escape') { if (k.placing) setMode('arrange'); else k.onSelect(null); }
      if (!k.canEdit || !(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z') { e.preventDefault(); (e.shiftKey ? k.redo : k.undo)(); }
      if (key === 'y') { e.preventDefault(); k.redo(); }
    };
    const onPaste = (e) => {
      const k = keys.current;
      if (!k.canEdit || busyElsewhere(e)) return;
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (!files.length && !text) return;
      e.preventDefault();
      if (files.length) { k.addPhotos(files); return; }
      const colours = coloursIn(text);
      if (colours.length) k.add.run([[{ kind: 'palette', colours: colours.map((hex) => ({ hex })) }]]);
      else if (/^https:\/\/\S+$/.test(text) && text.length <= 300) k.add.run([[{ kind: 'link', link: text }]]);
      else k.add.run([[{ kind: 'note', body: text.slice(0, 1000), tone: 'sand' }]]);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('paste', onPaste); };
  }, []);

  const board = section === 'board';
  const read = items.find((m) => m.id === reading);
  return (
    <JobPage
      title="Mood Board"
      description="The look of the work: photos, colours, notes and links, put together by the team."
      stats={[
        { label: 'On the Board', value: data ? items.length : '–' },
        { label: 'Comments', value: data ? items.reduce((n, m) => n + m.comments.length, 0) : '–' },
        { label: 'Seen It as It Is Now', value: data ? `${current} of ${people.length}` : '–' },
      ]}
      actions={[
        { id: 'add-mood', label: 'Add to the Board', icon: Plus, variant: 'secondary', hidden: !canEdit, onClick: () => open({}) },
        { id: 'starters', label: 'Start With Sections', icon: LayoutGrid, hidden: !canEdit || !board || items.length > 0, disabled: add.pending, onClick: () => add.run(STARTERS.map((caption, i) => [{ kind: 'section', caption, tone: 'plain', x: 20, y: 20 + i * 720 }])) },
        { id: 'undo', label: 'Undo', icon: Undo2, hidden: !canEdit || !board || !items.length, disabled: !history.done.length, onClick: undo },
        { id: 'zoom-in', label: 'Zoom In', icon: ZoomIn, readOnly: true, hidden: !board || !items.length, disabled: zoom === ZOOMS.length - 1, onClick: () => setZoom(zoom + 1) },
        { id: 'zoom-out', label: 'Zoom Out', icon: ZoomOut, readOnly: true, hidden: !board || !items.length, disabled: zoom === 0, onClick: () => setZoom(zoom - 1) },
        { id: 'redo', label: 'Redo', icon: Redo2, hidden: !canEdit || !board || !items.length, disabled: !history.undone.length, onClick: redo },
        { id: 'tidy', label: 'Tidy It Up', icon: LayoutGrid, hidden: !canEdit || !board || items.length < 2, onClick: () => { const to = tidy(items); arrange(to.map((p) => items.find((m) => m.id === p.id)), to.map(PLACE)); } },
      ]}
      selection={pick.selection}
      onSection={setSection}
      sections={[
        {
          id: 'board', label: 'The Board', icon: Image, count: items.length, flush: true,
          description: here.length ? `${list(here.map((p) => p.name))} ${here.length === 1 ? 'is' : 'are'} on the board now.`
            : canEdit ? 'Drag pieces into place, or drop photos on it. Everyone with the job’s link sees it.' : 'Pick a piece to like it or say something about it.',
          render: () => (items.length === 0 ? (
            <div className="h-full" onDragOver={(e) => canEdit && e.preventDefault()} onDrop={(e) => { const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')); if (canEdit && files.length) { e.preventDefault(); addPhotos(files); } }}>
              <EmptyState icon={Image} loading={isLoading} message={canEdit ? 'Nothing on the board yet. Add photos, colours, notes and links, drop photos here, or paste them.' : 'Nothing on the board yet.'} />
            </div>
          ) : (
            <MoodCanvas items={items} here={here} canEdit={canEdit} selectedId={picked} onSelect={onSelect} zoom={ZOOMS[zoom]} placing={mode === 'place'} onPlaced={() => setMode('arrange')}
              onArrange={arrange} onFiles={addPhotos} onRemove={remove.run} photo={photo} />
          )),
        },
        {
          id: 'seen', label: 'Who Has Seen It', icon: Eye, count: people.length, flush: true, description: 'They mark it as seen from their own job page. When something is added or changed, they’re asked to look again; moving pieces doesn’t ask them.',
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
      {editing && <PieceDialog piece={editing} errors={errors} pending={save.pending} onChange={setEditing} onClose={() => setEditing(null)} onSave={(piece, files) => { setErrors({}); save.run({ piece, files }); }} />}
      {read && <CommentsDialog item={read} canEdit={canEdit} onClose={() => setReading(null)} />}
    </JobPage>
  );
}
