import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Heart, MessageCircle } from 'lucide-react';
import { WIDTH, boardHeight, inReadingOrder, insideOf, kindOf, onBoard, resize, settle } from '../mood';
import { Board, MoodPiece, placeOf } from './MoodPiece';

const Piece = memo(MoodPiece);
/** The team's marks on a piece: smaller on a phone's small board. */
const SMALL = { fontSize: 'clamp(9px, calc(var(--u) * 21), 13px)' };
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * The mood board while it's being put together (the dashboard's). Drag a
 * piece to move it and its corner to resize it; on a touch screen, tap it
 * first, so a swipe still scrolls. From the keyboard: Enter picks a piece,
 * the arrows move it, and with Alt they resize it. With `placing`, the next
 * click or tap says where the picked piece goes: moving without dragging.
 *
 * @param {Array} items      the pieces (backend MoodController::present, with likes and comments)
 * @param {Array} here       the others on the board: [{ id, name, item }]
 * @param {Function} photo   (item, className) => its photo; keep it stable
 * @param {Function} onArrange  (before, after): the pieces that moved, as they were and as they are
 * @param {Function} onFiles    (files, { x, y }): photos dropped on the board
 */
export default function MoodCanvas({ items, here = [], canEdit, selectedId, onSelect, zoom = 1, placing = false, onPlaced, onArrange, onFiles, onRemove, photo }) {
  const board = useRef(null);
  const scroller = useRef(null);
  const drag = useRef(null);
  const dragged = useRef(false); // the click that ends a drag picks nothing
  const [live, setLive] = useState({}); // pieces on the move
  const [lines, setLines] = useState([]);
  const help = useId();
  const shown = items.map((m) => (live[m.id] ? { ...m, ...live[m.id] } : m));
  const height = Math.max(900, boardHeight(shown, canEdit ? 300 : 20));

  // The order for the keyboard, kept while a piece is picked, so moving it doesn't lose your place.
  const order = useRef([]);
  const ids = items.map((m) => m.id).join();
  order.current = useMemo(() => (selectedId && order.current.length === items.length ? order.current : inReadingOrder(items).map((m) => m.id)),
    [ids, selectedId]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = new Map(shown.map((m) => [m.id, m]));
  const held = byId.get(selectedId);
  const top = Math.max(0, ...items.map((m) => m.z));

  const at = (e) => {
    const box = board.current.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * WIDTH, y: ((e.clientY - box.top) / box.width) * WIDTH };
  };
  const stop = () => { drag.current = null; setLive({}); setLines([]); };

  const start = (e, m, mode) => {
    dragged.current = false;
    if (!canEdit || placing || e.button !== 0 || (e.pointerType === 'touch' && selectedId !== m.id)) return;
    const along = m.kind === 'section' && mode === 'move' ? insideOf(m, items) : [];
    const moving = new Set([m.id, ...along.map((o) => o.id)]);
    drag.current = { m, mode, along, from: at(e), others: items.filter((o) => !moving.has(o.id)), now: null };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const to = at(e);
    const [dx, dy] = [to.x - d.from.x, to.y - d.from.y];
    if (!d.now) {
      if (Math.hypot(dx, dy) * (board.current.clientWidth / WIDTH) < 4) return;
      dragged.current = true;
      onSelect(d.m.id);
    }
    const room = scroller.current.getBoundingClientRect();
    if (e.clientY > room.bottom - 36) scroller.current.scrollTop += 12;
    else if (e.clientY < room.top + 36) scroller.current.scrollTop -= 12;
    if (d.mode === 'resize') {
      d.now = [resize(d.m, d.m.w + dx, d.m.h + dy)];
      d.now[0].id = d.m.id;
    } else {
      const { lines: guides, ...place } = settle({ ...d.m, x: d.m.x + dx, y: d.m.y + dy }, d.others);
      const [ox, oy] = [place.x - d.m.x, place.y - d.m.y];
      // A dragged piece lands in front, except a section, which holds the others.
      d.now = [{ id: d.m.id, ...place, z: d.m.kind === 'section' || d.m.z === top ? d.m.z : top + 1 }, ...d.along.map((o) => ({ id: o.id, ...onBoard({ ...o, x: o.x + ox, y: o.y + oy }) }))];
      setLines(guides);
    }
    setLive(Object.fromEntries(d.now.map((p) => [p.id, p])));
  };
  const end = () => {
    const d = drag.current;
    if (d?.now) onArrange([d.m, ...(d.mode === 'move' ? d.along : [])], d.now);
    stop();
  };

  /** Put a piece somewhere, with what's on it if it's a section. */
  const put = (m, place) => {
    const next = onBoard({ ...m, ...place });
    const along = m.kind === 'section' ? insideOf(m, items) : [];
    onArrange([m, ...along], [{ id: m.id, ...next }, ...along.map((o) => ({ id: o.id, ...onBoard({ ...o, x: o.x + next.x - m.x, y: o.y + next.y - m.y }) }))]);
  };
  const onKeyDown = (e, m) => {
    if (e.key === 'Escape' && drag.current) { stop(); return; }
    if (!canEdit || selectedId !== m.id) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); onRemove?.(m); return; }
    const way = ARROWS[e.key];
    if (!way) return;
    e.preventDefault();
    const step = e.shiftKey ? 50 : 10;
    if (e.altKey) onArrange([m], [{ id: m.id, ...resize(m, m.w + (way[0] || (m.kind === 'photo' ? way[1] : 0)) * step, m.h + way[1] * step) }]);
    else put(m, { x: m.x + way[0] * step, y: m.y + way[1] * step });
  };

  // In placing, a click anywhere on the board is the answer, a piece's own included.
  const onClickCapture = (e) => {
    if (!placing) return;
    e.stopPropagation();
    const m = byId.get(selectedId);
    if (m) { const to = at(e); put(m, { x: to.x - m.w / 2, y: to.y - m.h / 2 }); }
    onPlaced?.();
  };
  const onDrop = (e) => {
    const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!canEdit || !files.length) return;
    e.preventDefault();
    onFiles(files, at(e));
  };

  // The picked piece comes into view when the board is wider or longer than the card.
  useEffect(() => {
    if (selectedId && !dragged.current) board.current?.querySelector('[data-picked]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [selectedId, zoom]);

  return (
    <div ref={scroller} className="relative h-[70svh] overflow-auto overscroll-contain fit:h-full" onDragOver={(e) => canEdit && e.preventDefault()} onDrop={onDrop}>
      <p id={help} className="sr-only">
        {canEdit ? 'Enter picks a piece. Then the arrow keys move it, with Shift further, and with Alt they change its size.' : 'Enter picks a piece, to read what was said about it.'}
      </p>
      <Board ref={board} height={height} style={{ width: `${zoom * 100}%` }} role="group" aria-label="The mood board" aria-describedby={help}
        className={`touch-manipulation ${placing ? 'cursor-crosshair' : ''}`} onClickCapture={onClickCapture} onClick={(e) => { if (e.target === board.current) onSelect(null); }}>
        {order.current.map((id) => byId.get(id)).filter(Boolean).map((m) => {
          const picked = selectedId === m.id;
          const others = here.filter((p) => p.item === m.id);
          const said = m.comments?.length || 0;
          return (
            <div key={m.id} className="absolute" style={placeOf(m, height)}>
              <button
                type="button" aria-pressed={picked} data-picked={picked || undefined}
                className={`block h-full w-full select-none rounded-[calc(var(--u)*18)] outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent [&_img]:pointer-events-none ${picked ? 'outline-2 outline-accent' : others.length ? 'outline-2 outline-dashed outline-contrast/70' : ''} ${canEdit && !placing ? 'cursor-move' : ''} ${canEdit && picked ? 'touch-none' : ''}`}
                onPointerDown={(e) => start(e, m, 'move')} onPointerMove={move} onPointerUp={end} onPointerCancel={stop}
                onKeyDown={(e) => onKeyDown(e, m)}
                onClick={() => { if (dragged.current) { dragged.current = false; return; } onSelect(picked ? null : m.id); }}
              >
                {/* Its name is what it says, so what you see is what you can ask for by voice. */}
                <span className="sr-only">{kindOf(m.kind).label}: {m.kind === 'photo' && !m.caption ? 'no caption ' : ''}</span>
                <Piece item={m} photo={photo} />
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
        {held && canEdit && !placing && (
          // Above every piece, so it can be reached when the picked one is partly covered.
          <span aria-hidden="true" title="Drag to resize" className="absolute z-[300001] -ml-3 -mt-3 h-6 w-6 cursor-nwse-resize touch-none rounded-full border-2 border-accent bg-paper"
            style={{ left: `${((held.x + held.w) / WIDTH) * 100}%`, top: `${((held.y + held.h) / height) * 100}%` }}
            onPointerDown={(e) => start(e, items.find((m) => m.id === held.id), 'resize')} onPointerMove={move} onPointerUp={end} onPointerCancel={stop} />
        )}
        {lines.map((l) => (
          <span key={`${l.x ?? ''}-${l.y ?? ''}`} aria-hidden="true" className="pointer-events-none absolute z-[300000] bg-accent"
            style={l.x !== undefined ? { left: `${(l.x / WIDTH) * 100}%`, top: 0, bottom: 0, width: 1 } : { top: `${(l.y / height) * 100}%`, left: 0, right: 0, height: 1 }} />
        ))}
      </Board>
    </div>
  );
}
