import { memo, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Heart, MessageCircle } from 'lucide-react';
import { Button } from '@okjt/ui';
import { WIDTH, around, boardHeight, filesIn, inBox, inReadingOrder, isOnPaper, kindOf, onBoard, resize, resizeFrom, settle, shift, together } from '../mood';
import { Board, MoodPiece, placeOf } from './MoodPiece';

const Piece = memo(MoodPiece);
/** The team's marks on a piece: smaller on a phone's small board. */
const SMALL = { fontSize: 'clamp(9px, calc(var(--u) * 21), 13px)' };
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const CORNERS = { nw: 'cursor-nwse-resize', ne: 'cursor-nesw-resize', sw: 'cursor-nesw-resize', se: 'cursor-nwse-resize' };
const TITLE = 100; // the strip at the top of a section that you drag it by
const ZOOM = { least: 0.25, most: 4 };
const more = (e) => e.shiftKey || e.ctrlKey || e.metaKey;
/** What you can write in place: which words, how many, and how big. */
const WRITES = { note: ['body', 1000, 26], heading: ['caption', 200, 44], section: ['caption', 200, 44] };

/**
 * The mood board while it's being put together (the dashboard's).
 *
 * With a mouse: drag a piece to move it and a corner to resize it; drag over
 * empty board to pick several, or hold Shift and click; double-click words to
 * change them, or empty board to write a note there. Ctrl and the wheel zoom
 * at the pointer; the middle button moves around. A section moves by its
 * title, or from anywhere once it's picked. On a touch screen, tap a piece
 * first, so a swipe still scrolls. From the keyboard: Enter picks a piece,
 * and with Shift another as well; the arrows move them, and with Alt they
 * resize one. With `placing`, the next click or tap says where the picked
 * pieces go: moving without dragging.
 *
 * @param {Array} items      the pieces (backend MoodController::present, with likes and comments)
 * @param {Array} waiting    photos on their way (useMoodPhotos)
 * @param {Array} here       the others on the board: [{ id, name, item }]
 * @param {Array} picked     the ids picked; `onPick(ids)`
 * @param {boolean} several  each tap adds to what's picked, or takes from it
 * @param {Function} photo   (item, className) => its photo; keep it stable
 * @param {Function} onArrange  (before, after): the pieces that moved, as they were and as they are
 * @param {Function} onWrite    (piece, words): words changed in place, or a new note's (no id; x, y)
 * @param {Function} onOpen     (piece): double-clicked, and it has no words to write in place
 * @param {Function} onFiles    (files, { x, y }): files dropped on the board
 * @param {object} ref       { zoomTo(zoom), fit() }
 */
export default function MoodCanvas({
  items, waiting = [], here = [], canEdit, picked = [], onPick, several = false, zoom = 1, onZoom, placing = false, onPlaced, onArrange, onWrite, onOpen, onFiles, onLink,
  onRetry, onDrop: onLeaveOut, photo, empty, className = 'h-[70svh] fit:h-full', ref,
}) {
  const board = useRef(null);
  const scroller = useRef(null);
  const drag = useRef(null);
  const dragged = useRef(false); // the click that ends a drag picks nothing
  const anchor = useRef(null); // the point that stays put while zooming
  const [live, setLive] = useState({}); // pieces on the move
  const [lines, setLines] = useState([]);
  const [box, setBox] = useState(null); // drawn over empty board, to pick several
  const [over, setOver] = useState(false); // files are being dragged over
  const [writing, setWriting] = useState(null);
  const help = useId();
  const shown = items.map((m) => (live[m.id] ? { ...m, ...live[m.id] } : m));
  const height = Math.max(900, boardHeight([...shown, ...waiting], canEdit ? 300 : 20));

  // The order for the keyboard, kept while something is picked, so moving it doesn't lose your place.
  const order = useRef([]);
  const ids = items.map((m) => m.id).join();
  order.current = useMemo(() => (picked.length && order.current.length === items.length ? order.current : inReadingOrder(items).map((m) => m.id)),
    [ids, picked.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = new Map(shown.map((m) => [m.id, m]));
  const held = picked.length === 1 ? byId.get(picked[0]) : null;
  const top = Math.max(0, ...items.map((m) => m.z));

  const at = (e) => {
    const b = board.current.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * WIDTH, y: ((e.clientY - b.top) / b.width) * WIDTH };
  };
  const stop = () => { drag.current = null; setLive({}); setLines([]); setBox(null); };
  const toggle = (id) => onPick(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);

  /* Zooming: the point under the pointer, or the middle of what you see, stays where it is. */
  const zoomTo = (to, point) => {
    const next = Math.max(ZOOM.least, Math.min(ZOOM.most, to));
    const [b, room] = [board.current.getBoundingClientRect(), scroller.current.getBoundingClientRect()];
    const p = point || { clientX: room.left + room.width / 2, clientY: room.top + room.height / 2 };
    anchor.current = { ...p, fx: (p.clientX - b.left) / b.width, fy: (p.clientY - b.top) / b.height };
    onZoom?.(next);
  };
  useImperativeHandle(ref, () => ({
    zoomTo,
    // The whole board, above the floating bar.
    fit: () => { const s = scroller.current; zoomTo(Math.min(1, (s.clientHeight - (s.getBoundingClientRect().bottom > window.innerHeight - 90 ? 100 : 8)) / ((s.clientWidth * Math.max(300, boardHeight(items))) / WIDTH))); s.scrollTo({ top: 0, left: 0 }); },
  }));
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (!a) return;
    const b = board.current.getBoundingClientRect();
    scroller.current.scrollLeft += b.left + a.fx * b.width - a.clientX;
    scroller.current.scrollTop += b.top + a.fy * b.height - a.clientY;
  }, [zoom]);
  const wheel = useRef(null);
  wheel.current = (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomTo(zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), { clientX: e.clientX, clientY: e.clientY }); };
  useEffect(() => {
    const el = scroller.current;
    const on = (e) => wheel.current(e);
    el.addEventListener('wheel', on, { passive: false }); // React's own can't stop the page zooming
    return () => el.removeEventListener('wheel', on);
  }, []);

  /* Dragging: pieces, a corner, a box around several, or the view itself. */
  const start = (e, m, corner) => {
    dragged.current = false;
    if (!canEdit || placing || e.button !== 0 || writing || more(e) || several) return;
    const mine = picked.includes(m.id);
    if (e.pointerType === 'touch' && !mine) return;
    if (m.kind === 'section' && !mine && !corner && at(e).y > m.y + TITLE) return; // its middle is for drawing a box
    e.stopPropagation();
    const moving = corner ? [m] : together(mine ? picked : [m.id], items);
    const on = new Set(moving.map((o) => o.id));
    drag.current = { m, corner, moving, from: at(e), others: items.filter((o) => !on.has(o.id)), now: null };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const startEmpty = (e) => {
    if (e.button === 1) { e.preventDefault(); drag.current = { pan: [e.clientX, e.clientY] }; e.currentTarget.setPointerCapture?.(e.pointerId); return; }
    if (drag.current || e.button !== 0 || e.pointerType === 'touch' || placing || writing || !canEdit || !board.current.contains(e.target)) return;
    dragged.current = false;
    drag.current = { box: at(e), was: more(e) || several ? picked : [], pointer: e.pointerId };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    if (d.pan) {
      scroller.current.scrollLeft -= e.clientX - d.pan[0];
      scroller.current.scrollTop -= e.clientY - d.pan[1];
      d.pan = [e.clientX, e.clientY];
      return;
    }
    const to = at(e);
    const from = d.box || d.from;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    if (!d.now) {
      if (Math.hypot(dx, dy) * (board.current.getBoundingClientRect().width / WIDTH) < 4) return;
      dragged.current = true;
      if (d.box) scroller.current.setPointerCapture?.(d.pointer);
      else if (!picked.includes(d.m.id)) onPick([d.m.id]);
    }
    const room = scroller.current.getBoundingClientRect();
    if (e.clientY > room.bottom - 36) scroller.current.scrollTop += 12;
    else if (e.clientY < room.top + 36) scroller.current.scrollTop -= 12;
    if (e.clientX > room.right - 36) scroller.current.scrollLeft += 12;
    else if (e.clientX < room.left + 36) scroller.current.scrollLeft -= 12;
    if (d.box) {
      d.now = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), w: Math.abs(dx), h: Math.abs(dy) };
      setBox(d.now);
      onPick([...new Set([...d.was, ...inBox(d.now, items)])]);
      return;
    }
    if (d.corner) d.now = [{ id: d.m.id, ...resizeFrom(d.m, d.corner, dx, dy) }];
    else {
      const { lines: guides, ...place } = settle({ ...d.m, x: d.m.x + dx, y: d.m.y + dy }, d.others);
      // Dragged pieces land in front, except a section, which holds the others.
      const front = d.m.kind === 'section' || d.m.z === top ? 0 : top + 1 - Math.min(...d.moving.filter((o) => o.kind !== 'section').map((o) => o.z));
      d.now = shift(d.moving, place.x - d.m.x, place.y - d.m.y).map((o) => ({ id: o.id, x: o.x, y: o.y, w: o.w, h: o.h, z: o.kind === 'section' ? o.z : o.z + front }));
      setLines(guides);
    }
    setLive(Object.fromEntries(d.now.map((p) => [p.id, p])));
  };
  const end = () => {
    const d = drag.current;
    if (d?.now && !d.box) onArrange(d.moving, d.now);
    stop();
    setTimeout(() => { dragged.current = false; }, 50); // after its click, if it has one
  };

  /** Move everything picked, with what's on any picked section. */
  const moveBy = (dx, dy) => { const all = together(picked, items); if (all.length) onArrange(all, shift(all, dx, dy)); };
  const onKeyDown = (e, m) => {
    if (e.key === 'Escape' && drag.current) { stop(); return; }
    if (canEdit && (e.key === 'Enter' || e.key === ' ') && more(e)) { e.preventDefault(); toggle(m.id); return; }
    const way = ARROWS[e.key];
    if (!way || !canEdit || !picked.includes(m.id)) return;
    e.preventDefault();
    const step = e.shiftKey ? 50 : 10;
    if (e.altKey && held) onArrange([m], [{ id: m.id, ...resize(m, m.w + (way[0] || (m.kind === 'photo' ? way[1] : 0)) * step, m.h + way[1] * step) }]);
    else if (!e.altKey) moveBy(way[0] * step, way[1] * step);
  };

  const onClick = (e, m) => {
    if (dragged.current) { dragged.current = false; return; }
    const twice = e.detail === 2;
    // Double-clicked on a section, but not on its name: a note there.
    if (twice && canEdit && !more(e) && !several && m.kind === 'section' && at(e).y > m.y + TITLE) write(null, at(e));
    else if (twice && canEdit && !more(e) && !several) { onPick([m.id]); if (WRITES[m.kind]) write(m); else onOpen?.(m); }
    else if (canEdit && (more(e) || several)) toggle(m.id);
    // A second press of Enter lets it go; a second click may be half of a double one.
    else onPick(e.detail === 0 && picked.length === 1 && picked[0] === m.id ? [] : [m.id]);
  };
  const onEmpty = (e) => {
    if (e.target !== board.current) return;
    if (dragged.current) { dragged.current = false; return; }
    if (e.detail === 2 && canEdit) write(null, at(e));
    else if (!several) onPick([]);
  };
  // In placing, a click anywhere on the board is the answer, a piece's own included.
  const onClickCapture = (e) => {
    if (!placing) return;
    e.stopPropagation();
    const all = around(together(picked, items));
    const to = at(e);
    moveBy(Math.round((to.x - all.x - all.w / 2) / 10) * 10, Math.round((to.y - all.y - all.h / 2) / 10) * 10);
    onPlaced?.();
  };

  /* Writing in place. */
  const write = (m, spot) => {
    setWriting(m ? { m, field: WRITES[m.kind][0], text: m[WRITES[m.kind][0]] || '' }
      : { m: { kind: 'note', tone: 'sand', z: top + 1, ...onBoard({ x: spot.x - 20, y: spot.y - 20, w: 360, h: 260 }) }, field: 'body', text: '' });
  };
  const written = useCallback((w, text) => {
    setWriting(null);
    if (text.trim() && text !== w.text) onWrite(w.m, { [w.field]: text.trim() });
  }, [onWrite]);

  /* Dropping: photos and folders of them, or a link from another page. */
  const files = (e) => [...(e.dataTransfer?.types || [])].some((t) => t === 'Files' || t === 'text/uri-list');
  const onDrop = async (e) => {
    setOver(false);
    if (!canEdit || !files(e)) return;
    e.preventDefault();
    const spot = at(e);
    const link = e.dataTransfer.getData('text/uri-list').split('\n').find((l) => /^https:\/\//.test(l))?.trim();
    const found = await filesIn(e.dataTransfer);
    if (found.length) onFiles(found, spot);
    else if (link) onLink?.(link, spot);
  };

  // What's picked comes into view when the board is wider or longer than the card.
  const first = picked[0];
  useEffect(() => {
    if (first && !dragged.current && picked.length === 1) board.current?.querySelector('[data-picked]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [first]); // eslint-disable-line react-hooks/exhaustive-deps
  // So do the first of some new photos.
  const newest = waiting[0]?.key;
  useEffect(() => { if (newest) board.current?.querySelector('[data-waiting]')?.scrollIntoView?.({ block: 'center' }); }, [newest]);

  return (
    <div className={`relative ${className}`} onDragOver={(e) => { if (canEdit && files(e)) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }} onDrop={onDrop}>
      <p id={help} className="sr-only">
        {canEdit ? 'Enter picks a piece, and with Shift another as well. Then the arrow keys move what’s picked, with Shift further, and with Alt they change its size.' : 'Enter picks a piece, to read what was said about it.'}
      </p>
      <div ref={scroller} className="relative h-full overflow-auto overscroll-contain" onPointerDown={startEmpty} onPointerMove={move} onPointerUp={end} onPointerCancel={stop} onMouseDown={(e) => e.button === 1 && e.preventDefault()}>
        <Board ref={board} height={height} style={{ width: `${zoom * 100}%`, margin: '0 auto' }} role="group" aria-label="The mood board" aria-describedby={help}
          className={`touch-manipulation select-none ${placing ? 'cursor-crosshair' : ''}`} onClickCapture={onClickCapture} onClick={onEmpty}>
          {order.current.map((id) => byId.get(id)).filter(Boolean).map((m) => {
            const on = picked.includes(m.id);
            const others = here.filter((p) => p.item === m.id);
            const said = m.comments?.length || 0;
            return (
              <div key={m.id} className="absolute" style={placeOf(m, height)}>
                <button
                  type="button" aria-pressed={on} data-picked={on || undefined}
                  className={`block h-full w-full select-none rounded-[calc(var(--u)*18)] outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent [&_img]:pointer-events-none ${on ? 'outline-2 outline-accent' : others.length ? 'outline-2 outline-dashed outline-contrast/70' : ''} ${canEdit && !placing && (on || m.kind !== 'section') ? 'cursor-move' : ''} ${canEdit && on ? 'touch-none' : ''}`}
                  onPointerDown={(e) => start(e, m)} onKeyDown={(e) => onKeyDown(e, m)} onClick={(e) => onClick(e, m)}
                >
                  {/* Its name is what it says, so what you see is what you can ask for by voice. */}
                  <span className="sr-only">{kindOf(m.kind).label}: {m.kind === 'photo' && !m.caption ? 'no caption ' : ''}</span>
                  <Piece item={m} photo={photo} onPaper={isOnPaper(m, shown)} />
                  {(said > 0 || others.length > 0) && <span className="sr-only">{said > 0 && `, ${said} ${said === 1 ? 'comment' : 'comments'}`}{others.length > 0 && `, ${others.map((p) => p.name).join(' and ')} here`}</span>}
                </button>
                {(said > 0 || m.likes > 0) && (
                  <span aria-hidden="true" className="pointer-events-none absolute right-1 top-1 flex gap-[0.4em] rounded-full bg-black/75 px-[0.6em] py-[0.15em] text-white" style={SMALL}>
                    {m.likes > 0 && <span className="flex items-center gap-[0.3em]"><Heart className={`h-[0.9em] w-[0.9em] ${m.liked ? 'fill-current' : ''}`} />{m.likes}</span>}
                    {said > 0 && <span className="flex items-center gap-[0.3em]"><MessageCircle className="h-[0.9em] w-[0.9em]" />{said}</span>}
                  </span>
                )}
                {others.length > 0 && <span aria-hidden="true" className="pointer-events-none absolute -top-3 left-2 max-w-full truncate rounded-full bg-ink px-[0.6em] py-[0.15em] text-paper" style={SMALL}>{others.map((p) => p.name.split(' ')[0]).join(', ')}</span>}
              </div>
            );
          })}
          {waiting.map((p) => (
            <div key={p.key} data-waiting className="absolute grid place-items-center overflow-hidden rounded-[calc(var(--u)*18)] border border-dashed border-contrast/40 bg-paper text-center text-xs text-ink" style={{ ...placeOf({ ...p, z: 100000 }, height) }}>
              {p.look && <img src={p.look} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />}
              {p.state === 'failed' ? (
                <div className="relative m-2 space-y-2 rounded-xl bg-paper p-3">
                  <p className="[overflow-wrap:anywhere]">{p.name}: {p.why}</p>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    <Button size="sm" onClick={() => onRetry(p.key)}>Try Again</Button>
                    <Button size="sm" onClick={() => onLeaveOut(p.key)}>Leave Out</Button>
                  </div>
                </div>
              ) : <p className={`relative rounded-full bg-paper px-3 py-1 ${p.state === 'sending' ? 'motion-safe:animate-pulse' : 'text-soft'}`}>{p.state === 'sending' ? 'Adding…' : 'Next'}</p>}
            </div>
          ))}
          {held && canEdit && !placing && !writing && Object.entries(CORNERS).map(([corner, cursor]) => (
            // Above every piece, so they can be reached when the picked one is partly covered.
            <span key={corner} data-corner={corner} aria-hidden="true" title="Drag to resize" className={`absolute z-[300001] -ml-3 -mt-3 grid h-6 w-6 place-items-center touch-none ${cursor}`}
              style={{ left: `${((held.x + (corner.includes('e') ? held.w : 0)) / WIDTH) * 100}%`, top: `${((held.y + (corner.includes('s') ? held.h : 0)) / height) * 100}%` }}
              onPointerDown={(e) => start(e, items.find((m) => m.id === held.id), corner)}>
              <span className="h-3.5 w-3.5 rounded-full border-2 border-accent bg-paper" />
            </span>
          ))}
          {writing && <Writer key={writing.m.id || 'new'} writing={writing} height={height} onDone={written} onCancel={() => setWriting(null)} />}
          {box && <span aria-hidden="true" className="pointer-events-none absolute z-[300002] border border-accent bg-accent/15" style={{ ...placeOf({ ...box, z: 0 }, height), zIndex: 300002 }} />}
          {lines.map((l) => (
            <span key={`${l.x ?? ''}-${l.y ?? ''}`} aria-hidden="true" className="pointer-events-none absolute z-[300000] bg-accent"
              style={l.x !== undefined ? { left: `${(l.x / WIDTH) * 100}%`, top: 0, bottom: 0, width: 1 } : { top: `${(l.y / height) * 100}%`, left: 0, right: 0, height: 1 }} />
          ))}
        </Board>
      </div>
      {empty && !items.length && !waiting.length && !writing && <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">{empty}</div>}
      {over && <p className="pointer-events-none absolute inset-2 z-10 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-paper/80 text-lg text-ink">Drop your photos here</p>}
    </div>
  );
}

/** A piece's words, written where they are. Clicking away or Ctrl and Enter keeps them; Escape doesn't. */
function Writer({ writing, height, onDone, onCancel }) {
  const { m } = writing;
  const [text, setText] = useState(writing.text);
  const [, most, size] = WRITES[m.kind];
  const over = useRef(false);
  const done = (keep) => { if (over.current) return; over.current = true; if (keep) onDone(writing, text); else onCancel(); };
  return (
    <textarea
      aria-label={m.id ? `Change the ${kindOf(m.kind).label.toLowerCase()}` : 'A new note'} autoFocus maxLength={most} value={text} placeholder={m.kind === 'note' ? 'Write a note…' : ''}
      onChange={(e) => setText(e.target.value)} onBlur={() => done(true)} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}
      onFocus={(e) => e.target.setSelectionRange(text.length, text.length)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') done(false);
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || m.kind !== 'note')) { e.preventDefault(); done(true); }
      }}
      className="absolute resize-none select-text rounded-[calc(var(--u)*18)] bg-white text-black outline-2 outline-accent placeholder:text-neutral-500"
      style={{ ...placeOf({ ...m, h: m.kind === 'section' ? TITLE + 20 : m.h }, height), zIndex: 300003, padding: 'calc(var(--u) * 24)', fontSize: `max(var(--field-text, 13px), calc(var(--u) * ${size}))`, lineHeight: 1.35 }}
    />
  );
}
