import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpToLine, Check, CopyCheck, Copy, ExternalLink, Eye, Image, ImagePlus, LayoutGrid, Maximize2, MessageCircle, Minimize2, Minus, Move, Palette, PanelsTopLeft, Pencil, Plus, Redo2, Settings2, Trash2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { AdminRecordTable, EmptyState, useAdminAction } from '@okjt/dashboard';
import { Badge, Button, PortalWhen } from '@okjt/ui';
import { toast } from 'react-hot-toast';
import api from '../../services/api';
import { AuthPhoto, JobPage } from '../../components/AdminParts';
import MoodCanvas from '../../components/MoodCanvas';
import { BoardDialog, CommentsDialog, PHOTO_TYPES, PieceDialog } from '../../components/MoodDialogs';
import { day, list, partLabel } from '../../format';
import { STARTERS, coloursIn, coloursOf, lineUp, nameOf, onBoard, resize, tidy } from '../../mood';
import useFullScreen from '../../useFullScreen';
import useMoodPhotos from '../../useMoodPhotos';

const ALL = ['mood'];
const EVERY = 4000; // how often the board is asked for again, to see what the others did
const NEW = { kind: 'note', caption: '', link: '', body: '', tone: 'sand', colours: [{ hex: '#C2A878', name: '' }] };
const NOTHING = [];
const PLACE = ({ id, x, y, w, h, z }) => ({ id, x, y, w, h, z });
const photoPath = (m) => `/mood/${m.id}/photo?v=${m.photo_version}`;
const boardOf = (section) => Number(/^board-(\d+)$/.exec(section || '')?.[1]) || null;

/** Someone is typing, or a dialog is open: the board's own keys wait. */
const busyElsewhere = (e) => e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('[aria-modal="true"]');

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
 * The mood boards (Kevin, 29 December 2026: a board to build together; and
 * the same day: many photos at once, a board that's easier to handle, several
 * boards with examples, and full screen). Photos, colour palettes, notes,
 * links, headings and sections, dragged into place. Owners and editors
 * arrange them, several people at once; viewers look, like and comment. Each
 * board is on the job's link or the team's only, and each model, creator and
 * crew member marks what's on the link as seen from their job page; here you
 * see who has.
 *
 * Working together: the board is asked for again every few seconds, except
 * while a move of yours is on its way. The latest move of a piece wins.
 */
export default function MoodBoard() {
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const asked = params.toString();
  const [section, setSection] = useState(params.get('section'));
  const [last, setLast] = useState(boardOf(section)); // the board you were on, while you look at who has seen it
  const [jump, setJump] = useState(0); // the page starts again when it's sent to another board
  const KEY = ['mood', last || 0];
  const key = useRef(KEY);
  key.current = KEY;
  const on = useRef(null); // the piece you've picked, for the others to see
  const moves = useRef(new Map()); // moves waiting to be sent
  const stamp = useRef(0); // goes up with each move, so an older answer doesn't undo it
  const timer = useRef(null);
  const canvas = useRef(null);
  const chooser = useRef(null);
  const { data } = useQuery({
    queryKey: KEY,
    refetchInterval: EVERY,
    // Another board: its name and the team stay on the page while its pieces come.
    placeholderData: (was) => was && { ...was, board: last || was.board, items: NOTHING, here: NOTHING, coming: true },
    queryFn: async () => {
      const was = stamp.current;
      const res = await api.get('/mood', { params: { ...(last && { board: last }), ...(on.current && { on: on.current }) } });
      const mine = queryClient.getQueryData(KEY);
      return mine && mine.board === res.data.board && (moves.current.size || was !== stamp.current) ? { ...res.data, items: mine.items } : res.data;
    },
  });
  const items = data?.items || NOTHING;
  const boards = data?.boards || NOTHING;
  const board = data?.board || null;
  const people = data?.people || NOTHING;
  const here = data?.here || NOTHING;
  const canEdit = !!data?.can_edit;
  const current = people.filter((p) => p.up_to_date).length;
  const seenPage = section === 'seen';
  const refresh = () => queryClient.invalidateQueries({ queryKey: ALL });

  const [picked, setPicked] = useState(NOTHING);
  const [editing, setEditing] = useState(null);
  const [naming, setNaming] = useState(null); // a board being made or changed
  const [errors, setErrors] = useState({});
  const [reading, setReading] = useState(null); // the piece whose comments are open
  const [mode, setMode] = useState(null); // null, 'arrange', 'place' or 'several'
  const [zoom, setZoom] = useState(1);
  const [history, setHistory] = useState({ done: [], undone: [] });
  const [full, setFull] = useFullScreen();

  const photo = useCallback((m, className) => <AuthPhoto path={photoPath(m)} alt="" className={className} />, []);
  const known = picked.filter((id) => items.some((m) => m.id === id)); // someone else may have taken one off
  const pick = useCallback((ids) => setPicked((was) => (was.length === ids.length && was.every((id, i) => id === ids[i]) ? was : ids)), []);

  /** To a board (or one of its pieces), as its link does. */
  const goTo = useCallback((id) => {
    const url = new URL(window.location.href);
    url.searchParams.set('section', `board-${id}`);
    url.searchParams.delete('pick');
    window.history.replaceState(window.history.state, '', url);
    setSection(`board-${id}`);
    setLast(id);
    setJump((n) => n + 1);
  }, []);
  // A link to a board or a piece, on arriving and from the search while you're here.
  const wanted = useRef(null);
  useEffect(() => {
    const to = new URLSearchParams(asked);
    wanted.current = Number(to.get('pick')) || null;
    if (boardOf(to.get('section')) && boardOf(to.get('section')) !== last) goTo(boardOf(to.get('section')));
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!wanted.current || !items.some((m) => m.id === wanted.current)) return;
    setPicked([wanted.current]);
    wanted.current = null; // once: letting the piece go is up to them
  }, [items, asked]);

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
    if (!moves.current.size) queryClient.invalidateQueries({ queryKey: ALL });
  }, [queryClient]);
  useEffect(() => () => { flush(); }, [flush]);
  // Another board starts afresh (not a job's first, just made); what was still to send for the last one goes now.
  const before = useRef(null);
  useEffect(() => {
    const first = !before.current;
    before.current = board;
    if (first) return () => { flush(); };
    setPicked(NOTHING);
    setHistory({ done: [], undone: [] });
    setZoom(1);
    return () => { flush(); };
  }, [board, flush]);

  const place = useCallback((pieces) => {
    stamp.current += 1;
    const to = new Map(pieces.map((p) => [p.id, p]));
    queryClient.setQueryData(key.current, (d) => d && { ...d, items: d.items.map((m) => (to.has(m.id) ? { ...m, ...to.get(m.id) } : m)) });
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
  const show = useCallback((ids) => { setMode(null); setPicked(ids); }, []);
  /** Just saved: on your board now, rather than in a few seconds. */
  const onSaved = useCallback((piece) => {
    stamp.current += 1;
    for (const k of [['mood', piece.board], ['mood', 0]]) {
      queryClient.setQueryData(k, (d) => (d && (d.board || piece.board) === piece.board
        ? { ...d, board: piece.board, items: [...d.items.filter((m) => m.id !== piece.id), { by: null, likes: 0, liked: false, comments: [], ...piece }] } : d));
    }
    refresh();
  }, [queryClient]); // eslint-disable-line react-hooks/exhaustive-deps
  const photos = useMoodPhotos({ board, items, onSaved });
  const post = (piece) => {
    const at = piece.x === undefined ? {} : onBoard({ w: 100, h: 60, ...piece });
    return api.post('/mood', { ...(board && { board }), ...(piece.x !== undefined && { x: at.x, y: at.y }), ...(piece.w && { w: at.w, h: at.h }), ...words(piece) }).then((res) => res.data);
  };
  const open = (m) => { setErrors({}); setEditing({ ...NEW, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== null)), tone: m.tone || (m.id ? 'plain' : 'sand') }); };
  const save = useAdminAction((piece) => (piece.id ? api.post(`/mood/${piece.id}`, words(piece)) : post(piece)),
    { success: (_, piece) => (piece.id ? 'Saved' : 'On the board'), invalidate: [ALL], onSuccess: (made, piece) => { setEditing(null); if (!piece.id) { onSaved(made); show([made.id]); } }, onError: (err) => { setErrors(err.response?.data?.errors || {}); refresh(); } });
  const add = useAdminAction(async (pieces) => { const made = []; for (const p of pieces) made.push(await post(p)); return made; },
    { success: 'On the board', invalidate: [ALL], onSuccess: (made) => { if (made.length === 1) show([made[0].id]); }, onError: refresh });
  /** Words written on the board itself. */
  const write = (m, part) => {
    if (!m.id) { add.run([{ ...m, ...part }]); return; }
    stamp.current += 1;
    queryClient.setQueryData(KEY, (d) => d && { ...d, items: d.items.map((o) => (o.id === m.id ? { ...o, ...part } : o)) });
    save.run({ ...m, ...part });
  };
  const copy = useAdminAction(async (some) => { const made = []; for (const m of some) made.push((await api.post(`/mood/${m.id}/copy`)).data); return made; },
    { success: 'Copied', invalidate: [ALL], onSuccess: (made) => show(made.map((m) => m.id)), onError: refresh });
  const remove = useAdminAction((some) => api.post('/mood/take-off', { ids: some.map((m) => m.id) }),
    { confirm: (some) => (some.length === 1 ? 'Take this off the mood board?' : `Take these ${some.length} pieces off the mood board?`), success: 'Taken off', invalidate: [ALL], onSuccess: () => setPicked(NOTHING) });
  const takeColours = useAdminAction(async (m) => {
    const { data: file } = await api.get(photoPath(m), { responseType: 'blob' });
    const colours = (await coloursOf(file)).map((hex) => ({ hex }));
    return post({ kind: 'palette', caption: m.caption ? `From “${m.caption}”`.slice(0, 200) : 'From a photo', colours });
  }, { success: 'Its colours are on the board', invalidate: [ALL], onSuccess: (made) => show([made.id]) });

  /* The boards themselves. */
  const saveBoard = useAdminAction(({ id, ...b }) => api.post(id ? `/mood/boards/${id}` : '/mood/boards', b).then((res) => res.data),
    { success: (_, b) => (b.id ? 'Saved' : 'Your new board is ready'), invalidate: [ALL], onSuccess: (made, b) => {
      setNaming(null);
      if (b.id) return;
      // On the page now, its pieces a moment later: the page opens on it.
      queryClient.setQueryData(['mood', made.id], { ...data, board: made.id, boards: [...boards, { ...made, count: 0 }], items: NOTHING, here: NOTHING, coming: true });
      goTo(made.id);
      refresh();
    }, onError: (err) => setErrors(err.response?.data?.errors || {}) });
  const removeBoard = useAdminAction((b) => api.delete(`/mood/boards/${b.id}`), {
    confirm: (b) => ({ title: `Delete “${b.name}”?`, message: b.count ? `Its ${b.count === 1 ? 'one piece' : `${b.count} pieces`} and what the team said about them go with it. This can’t be undone.` : 'There’s nothing on it.', confirmLabel: 'Delete the Board', tone: 'danger' }),
    success: 'Board deleted', invalidate: [ALL], onSuccess: (_, b) => { const other = boards.find((o) => o.id !== b.id); if (other) goTo(other.id); else { setLast(null); setSection(null); } },
  });
  const nameBoard = (b) => { setErrors({}); setNaming(b); };

  const those = items.filter((m) => known.includes(m.id));
  const one = those.length === 1 ? those[0] : null;
  const restack = (front) => {
    const z = items.map((o) => o.z);
    const by = front ? Math.max(...z) + 1 - Math.min(...those.map((m) => m.z)) : Math.min(...z) - 1 - Math.max(...those.map((m) => m.z));
    arrange(those, those.map((m) => ({ ...m, z: m.z + by })));
  };
  const scale = (m, by) => arrange([m], [{ id: m.id, ...(m.kind === 'photo' ? resize(m, m.w * by, m.h * by) : onBoard({ ...m, w: m.w * by, h: m.h * by })) }]);

  const layers = [
    { id: 'front', label: 'To the Front', icon: ArrowUpToLine, onClick: () => restack(true) },
    { id: 'back', label: 'To the Back', icon: ArrowDownToLine, onClick: () => restack(false) },
  ];
  const done = { id: 'done', label: 'Done', icon: Check, variant: 'secondary', onClick: () => setMode(null) };
  const move = { id: 'move', label: 'Move', icon: Move, onClick: () => setMode('place') };
  const off = { id: 'remove', label: 'Take Off', icon: Trash2, variant: 'danger', onClick: () => remove.run(those) };
  const selection = those.length && !seenPage ? {
    onClear: () => { setMode(null); setPicked(NOTHING); },
    label: mode === 'place' ? 'Tap where it goes' : mode === 'several' ? `${those.length} picked. Tap more` : one ? nameOf(one) : `${those.length} picked`,
    actions: mode === 'place' ? [{ id: 'cancel', label: 'Leave It There', onClick: () => setMode('arrange') }]
      : !one ? [
        move,
        { id: 'line-up', label: 'Line Up', icon: LayoutGrid, hidden: those.some((m) => m.kind === 'section'), onClick: () => arrange(those, lineUp(those).map(PLACE)) },
        { id: 'copy', label: 'Copy', icon: Copy, loading: copy.pending, onClick: () => copy.run(those) },
        ...layers, off, { ...done, hidden: !mode },
      ]
        : mode === 'several' ? [done]
          : mode === 'arrange' ? [
            move,
            { id: 'bigger', label: 'Bigger', icon: Plus, onClick: () => scale(one, 1.15) },
            { id: 'smaller', label: 'Smaller', icon: Minus, onClick: () => scale(one, 1 / 1.15) },
            ...layers, done,
          ] : [
            { id: 'open', label: 'Open the Link', icon: ExternalLink, readOnly: true, hidden: !one.link, onClick: () => window.open(one.link, '_blank', 'noopener,noreferrer') },
            { id: 'edit', label: 'Edit', icon: Pencil, variant: 'secondary', onClick: () => open(one) },
            { id: 'comments', label: one.comments?.length ? `Comments · ${one.comments.length}` : 'Comment', icon: MessageCircle, readOnly: true, onClick: () => setReading(one.id) },
            { id: 'arrange', label: 'Arrange', icon: Move, onClick: () => setMode('arrange') },
            { id: 'several', label: 'Pick More', icon: CopyCheck, onClick: () => setMode('several') },
            { id: 'copy', label: 'Copy', icon: Copy, loading: copy.pending, onClick: () => copy.run(those) },
            { id: 'colours', label: 'Take Its Colours', icon: Palette, hidden: !one.has_photo, loading: takeColours.pending, onClick: () => takeColours.run(one) },
            off,
          ],
  } : null;
  const held = known.join();
  useEffect(() => { on.current = known.length === 1 ? known[0] : null; setMode((m) => (m === 'several' && held ? m : null)); }, [held]); // eslint-disable-line react-hooks/exhaustive-deps

  /* The board's keys: undo, redo, pick all, copy, take off, Escape, and pasting photos, a link, colours or words. */
  const keys = useRef({});
  keys.current = { undo, redo, photos, add, those, items, copy, remove, full, setFull, selected: !!known.length, canEdit: canEdit && !seenPage, placing: mode === 'place' };
  useEffect(() => {
    const onKey = (e) => {
      const k = keys.current;
      if (busyElsewhere(e)) return;
      if (e.key === 'Escape') { if (k.placing) setMode('arrange'); else if (k.selected) setPicked(NOTHING); else if (k.full) k.setFull(false); return; }
      if (!k.canEdit) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && k.those.length) { e.preventDefault(); k.remove.run(k.those); return; }
      if (!(e.ctrlKey || e.metaKey)) return;
      const pressed = e.key.toLowerCase();
      if (pressed === 'z') { e.preventDefault(); (e.shiftKey ? k.redo : k.undo)(); }
      if (pressed === 'y') { e.preventDefault(); k.redo(); }
      if (pressed === 'a' && k.items.length) { e.preventDefault(); setPicked(k.items.map((m) => m.id)); }
      if (pressed === 'd' && k.those.length) { e.preventDefault(); if (!e.repeat) k.copy.run(k.those); }
    };
    const onPaste = (e) => {
      const k = keys.current;
      if (!k.canEdit || busyElsewhere(e)) return;
      const files = [...(e.clipboardData?.files || [])];
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (!files.length && !text) return;
      e.preventDefault();
      if (files.length) { k.photos.add(files); return; }
      const colours = coloursIn(text);
      if (colours.length) k.add.run([{ kind: 'palette', colours: colours.map((hex) => ({ hex })) }]);
      else if (/^https:\/\/\S+$/.test(text) && text.length <= 300) k.add.run([{ kind: 'link', link: text }]);
      else k.add.run([{ kind: 'note', body: text.slice(0, 1000), tone: 'sand' }]);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('paste', onPaste); };
  }, []);

  const read = items.find((m) => m.id === reading);
  const mine = boards.find((b) => b.id === board);
  const empty = !items.length;
  const withThem = here.length ? `${list(here.map((p) => p.name))} ${here.length === 1 ? 'is' : 'are'} on it now.` : null;

  /* How you look at the board, beside its name: these change nothing on it. */
  const view = (
    <div role="group" aria-label="How you see the board" className="flex items-center gap-1.5">
      <Button size="sm" icon={ZoomOut} aria-label="Zoom out" title="Zoom out" disabled={zoom <= 0.25} onClick={() => canvas.current?.zoomTo(zoom / 1.25)} />
      <Button size="sm" title={zoom === 1 ? 'See the whole board' : 'Back to full width'} className="tabular-nums" onClick={() => (zoom === 1 ? canvas.current?.fit() : canvas.current?.zoomTo(1))}>{Math.round(zoom * 100)}%<span className="sr-only">{zoom === 1 ? ', see the whole board' : ', back to full width'}</span></Button>
      <Button size="sm" icon={ZoomIn} aria-label="Zoom in" title="Zoom in" disabled={zoom >= 4} onClick={() => canvas.current?.zoomTo(zoom * 1.25)} />
      <Button size="sm" icon={full ? Minimize2 : Maximize2} onClick={() => setFull(!full)}>{full ? 'Close Full Screen' : 'Full Screen'}</Button>
    </div>
  );
  const drawn = (
    <PortalWhen active={full}>
      <div {...(full && { role: 'region', 'aria-label': 'The mood board, full screen' })} className={full ? 'fixed inset-0 z-[49] flex flex-col bg-paper text-body' : 'h-full'}>
        {full && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
            <p className="min-w-0 truncate text-lg font-semibold text-ink">{mine?.name || 'Mood Board'}{withThem && <span className="ml-3 text-sm font-normal text-soft">{withThem}</span>}</p>
            {view}
          </div>
        )}
        <MoodCanvas ref={canvas} className={full ? 'min-h-0 flex-1' : 'h-[70svh] fit:h-full'} items={items} waiting={photos.waiting} here={here} canEdit={canEdit} picked={known} onPick={pick}
          several={mode === 'several'} zoom={zoom} onZoom={setZoom} placing={mode === 'place'} onPlaced={() => setMode('arrange')} onArrange={arrange} onWrite={write} onOpen={open}
          onFiles={photos.add} onLink={(link, at) => add.run([{ kind: 'link', link: link.slice(0, 300), ...at }])} onRetry={photos.retry} onDrop={photos.drop} photo={photo}
          empty={!data || data.coming ? <EmptyState loading /> : <EmptyState icon={Image} message={canEdit ? 'Nothing here yet. Drop photos on it, paste them, or double-click to write a note.' : 'Nothing on the board yet.'} />} />
      </div>
    </PortalWhen>
  );
  const boardSection = (b) => ({
    id: b.id ? `board-${b.id}` : 'board', label: b.name, icon: Image, count: b.id === board ? items.length : b.count, flush: true,
    description: withThem || `${b.shared ? 'On the job’s link.' : 'Only the team sees it.'} ${canEdit ? 'Drag to arrange, double-click to write.' : 'Pick a piece to like it or comment.'}`,
    actions: full ? null : view, // in full screen they're there
    render: () => drawn,
  });
  const first = { id: null, name: 'The Board', shared: true, count: 0 };
  return (
    <JobPage
      key={data ? `boards-${jump}` : 'coming'}
      title="Mood Board"
      description="The look of the work: photos, colours, notes and links, put together by the team."
      stats={[
        { label: boards.length === 1 ? 'Board' : 'Boards', value: data ? boards.length : '–' },
        { label: 'On This Board', value: data ? items.length : '–' },
        { label: 'Seen What’s on the Link', value: data ? `${current} of ${people.length}` : '–' },
      ]}
      actions={[
        { id: 'add-photos', label: 'Add Photos', icon: ImagePlus, variant: 'secondary', hidden: !canEdit || seenPage, onClick: () => chooser.current.click() },
        { id: 'add-mood', label: 'Add a Piece', icon: Plus, hidden: !canEdit || seenPage, onClick: () => open({}) },
        { id: 'new-board', label: 'New Board', icon: PanelsTopLeft, hidden: !canEdit, onClick: () => nameBoard({ name: '', shared: !boards.length }) },
        { id: 'undo', label: 'Undo', icon: Undo2, hidden: !canEdit || seenPage || empty, disabled: !history.done.length, onClick: undo },
        { id: 'redo', label: 'Redo', icon: Redo2, hidden: !canEdit || seenPage || empty, disabled: !history.undone.length, onClick: redo },
        { id: 'starters', label: 'Start With Sections', icon: LayoutGrid, hidden: !canEdit || seenPage || !empty, disabled: add.pending, onClick: () => add.run(STARTERS.map((caption, i) => ({ kind: 'section', caption, tone: 'plain', x: 20, y: 20 + i * 720 }))) },
        { id: 'tidy', label: 'Tidy It Up', icon: LayoutGrid, hidden: !canEdit || seenPage || items.length < 2, onClick: () => { const to = tidy(items); arrange(to.map((p) => items.find((m) => m.id === p.id)), to.map(PLACE)); } },
        { id: 'board', label: 'Name and Sharing', icon: Settings2, hidden: !canEdit || seenPage || !mine, onClick: () => nameBoard(mine) },
        { id: 'delete-board', label: 'Delete This Board', icon: Trash2, variant: 'danger', hidden: !canEdit || seenPage || !mine, onClick: () => removeBoard.run({ ...mine, count: items.length }) },
      ]}
      selection={selection}
      onSection={(id) => { setSection(id); if (boardOf(id)) setLast(boardOf(id)); }}
      sections={[
        ...(boards.length ? boards : [first]).map(boardSection),
        {
          id: 'seen', label: 'Who Has Seen Them', icon: Eye, count: people.length, flush: true, description: 'The boards on the job’s link. People mark them as seen from their own job page. When something is added or changed, they’re asked to look again; moving pieces doesn’t ask them.',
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
      <input ref={chooser} type="file" multiple accept={PHOTO_TYPES} aria-label="Photos to add" tabIndex={-1} className="hidden" onChange={(e) => { photos.add([...e.target.files]); e.target.value = ''; }} />
      {editing && <PieceDialog piece={editing} errors={errors} pending={save.pending} onChange={setEditing} onClose={() => setEditing(null)} onPhotos={(files) => { setEditing(null); photos.add(files); }} onSave={(piece) => { setErrors({}); save.run(piece); }} />}
      {naming && <BoardDialog board={naming} errors={errors} pending={saveBoard.pending} onClose={() => setNaming(null)} onSave={(b) => { setErrors({}); saveBoard.run(b); }} />}
      {read && <CommentsDialog item={read} canEdit={canEdit} onClose={() => setReading(null)} />}
    </JobPage>
  );
}
