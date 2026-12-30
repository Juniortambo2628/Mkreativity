import { useState } from 'react';
import { ArrowUpRight, Link2 } from 'lucide-react';
import { Modal } from '@okjt/ui';
import { RADIUS } from '../ui.js';
import { Btn } from './Parts.jsx';
import { HEX, TONES, WIDTH, boardHeight, hostOf, inReadingOrder, wordsOn, isOnPaper } from '../mood';

/** Sizes on a board follow its width: `--u` is one of its 1,600 units (set by Board). */
const text = (units) => ({ fontSize: `calc(var(--u) * ${units})`, lineHeight: 1.35 });
const pad = (units) => ({ padding: `calc(var(--u) * ${units})` });

/** A card in the page's own colours. Solid, so its words read on a light section too. */
const CARD = { background: 'color-mix(in srgb, var(--color-contrast) 9%, var(--color-paper))' };
const DARK = '#1d160d';

/** What a note or a section is drawn on; "plain" takes the page's own colours. */
const paper = (tone) => { const c = TONES[tone]?.paper; return c ? { backgroundColor: c, color: '#1C140A' } : undefined; };

/** The colours side by side, or one under the other where there's no width for their codes. */
function Swatches({ colours, room }) {
  if (room / colours.length < 100) {
    return (
      <span className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[calc(var(--u)*14)]">
        {colours.filter((c) => HEX.test(c.hex)).map((c, i) => (
          <span key={`${c.hex}${i}`} className="flex min-h-0 flex-1 items-center justify-between overflow-hidden" style={{ backgroundColor: c.hex, color: wordsOn(c.hex), padding: '0 calc(var(--u) * 14)', ...text(17) }}>
            <span className="truncate font-medium">{c.name}</span><span>{c.hex.toUpperCase()}</span>
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="flex min-h-0 flex-1 overflow-hidden rounded-[calc(var(--u)*14)]">
      {colours.filter((c) => HEX.test(c.hex)).map((c, i) => (
        <span key={`${c.hex}${i}`} className="flex min-w-0 flex-1 flex-col justify-end overflow-hidden" style={{ backgroundColor: c.hex, color: wordsOn(c.hex), ...pad(10), ...text(17) }}>
          {c.name && <span className="block break-words font-medium">{c.name}</span>}
          <span className="block">{c.hex.toUpperCase()}</span>
        </span>
      ))}
    </span>
  );
}

/** How a piece looks on the board, filling the place it's given. `photo(item, className)` draws its photo. */
export function MoodPiece({ item: m, photo, onPaper = false }) {
  const round = 'rounded-[calc(var(--u)*18)]';
  if (m.kind === 'photo') {
    return (
      <span className={`relative block h-full w-full overflow-hidden ${round}`}>
        {photo(m, 'h-full w-full object-cover')}
        {m.caption && <span className="absolute inset-x-0 bottom-0 block bg-black/70 text-left text-white" style={{ ...pad(12), ...text(21) }}>{m.caption}</span>}
      </span>
    );
  }
  if (m.kind === 'heading') return <span className="flex h-full w-full items-center overflow-hidden text-left font-display font-light tracking-[-0.03em] text-ink" style={{ ...text(64), lineHeight: 1, ...(onPaper && { color: DARK }) }}>{m.caption}</span>;
  if (m.kind === 'section') {
    return (
      <span className={`block h-full w-full border text-left ${round} ${TONES[m.tone]?.paper ? 'border-transparent' : 'border-line bg-contrast/5 text-ink'}`} style={{ ...paper(m.tone), ...pad(28) }}>
        <span className="block font-display font-light tracking-[-0.03em]" style={{ ...text(44), lineHeight: 1.1 }}>{m.caption}</span>
      </span>
    );
  }
  if (m.kind === 'note') {
    return (
      <span className={`block h-full w-full overflow-hidden text-left ${round} ${TONES[m.tone]?.paper ? '' : 'border border-line text-ink'}`} style={{ ...(TONES[m.tone]?.paper ? paper(m.tone) : CARD), ...pad(24) }}>
        {m.caption && <span className="block font-semibold" style={text(26)}>{m.caption}</span>}
        <span className="block whitespace-pre-line break-words" style={text(26)}>{m.body}</span>
      </span>
    );
  }
  if (m.kind === 'palette') {
    return (
      <span className={`flex h-full w-full flex-col overflow-hidden border border-line text-left text-ink ${round}`} style={{ ...CARD, ...pad(16), gap: 'calc(var(--u) * 12)' }}>
        <Swatches colours={m.colours || []} room={m.w - 32} />
        {m.caption && <span className="block truncate" style={text(23)}>{m.caption}</span>}
      </span>
    );
  }
  return (
    <span className={`flex h-full w-full flex-col justify-between overflow-hidden border border-line text-left text-ink ${round}`} style={{ ...CARD, ...pad(22) }}>
      <Link2 aria-hidden="true" className="shrink-0 text-accent" style={{ width: 'calc(var(--u) * 30)', height: 'calc(var(--u) * 30)' }} />
      <span className="block min-w-0">
        {m.caption && <span className="line-clamp-2 break-words font-medium" style={text(24)}>{m.caption}</span>}
        <span className="block truncate text-soft" style={text(19)}>{hostOf(m.link)}</span>
      </span>
    </span>
  );
}

/** Where a piece is, as shares of the board, so it scales with it. */
export const placeOf = (m, height) => ({ left: `${(m.x / WIDTH) * 100}%`, top: `${(m.y / height) * 100}%`, width: `${(m.w / WIDTH) * 100}%`, height: `${(m.h / height) * 100}%`, zIndex: m.z + 100000 });

/** The board: everything in its place, as wide as the room it's given. */
export function Board({ height, className = '', style, children, ref, ...rest }) {
  return (
    <div className="[container-type:inline-size]" style={style}>
      <div ref={ref} {...rest} className={`relative isolate w-full ${className}`} style={{ aspectRatio: `${WIDTH} / ${height}`, '--u': `calc(100cqw / ${WIDTH})` }}>{children}</div>
    </div>
  );
}

/** The board to look at, not to change: links open. */
export function MoodPicture({ items, photo }) {
  const height = boardHeight(items);
  return (
    <Board height={height}>
      <ul>
        {inReadingOrder(items).map((m) => (
          <li key={m.id} className="absolute" style={placeOf(m, height)}>
            {m.link
              ? <a href={m.link} target="_blank" rel="noopener noreferrer" className="relative block h-full w-full"><MoodPiece item={m} photo={photo} onPaper={isOnPaper(m, items)} /><span className="sr-only">, opens in a new tab</span>{m.kind === 'photo' && <span aria-hidden="true" className="absolute right-[calc(var(--u)*14)] top-[calc(var(--u)*14)] grid place-items-center rounded-full bg-black/70 text-white" style={{ width: 'calc(var(--u) * 44)', height: 'calc(var(--u) * 44)' }}><ArrowUpRight className="h-1/2 w-1/2" /></span>}</a>
              : <MoodPiece item={m} photo={photo} onPaper={isOnPaper(m, items)} />}
          </li>
        ))}
      </ul>
    </Board>
  );
}

/*
 * A job's mood board on the public look (the job's link, your job page): a
 * column to read, in the board's order, and the whole board as it was
 * arranged in a dialog. `photoUrl(item)` gives each photo's address. With
 * several boards ([{ id, name }]), each has its name and its own.
 */
export function MoodView({ items, boards = [], photoUrl }) {
  if (boards.length < 2) return <OneBoard items={items} photoUrl={photoUrl} />;
  return (
    <div className="space-y-10">
      {boards.map((b) => (
        <section key={b.id} aria-label={b.name}>
          <h3 className="mb-4 font-display text-2xl font-light tracking-[-0.03em] text-ink">{b.name}</h3>
          <OneBoard name={b.name} items={items.filter((m) => m.board === b.id)} photoUrl={photoUrl} />
        </section>
      ))}
    </div>
  );
}

function OneBoard({ items, name, photoUrl }) {
  const [open, setOpen] = useState(false);
  const photo = (m, className) => <img src={photoUrl(m)} alt={m.caption ? '' : 'From the mood board'} className={className} />; // a caption is read from the piece
  return (
    <>
      <ul className="grid grid-cols-2 gap-3">
        {inReadingOrder(items).map((m) => <li key={m.id} className={m.kind === 'photo' ? '' : 'col-span-2'}><Told item={m} photoUrl={photoUrl} /></li>)}
      </ul>
      {items.length > 1 && <Btn variant="glass" className="mt-5 w-full" onClick={() => setOpen(true)}>See the Whole Board{name && <span className="sr-only">: {name}</span>}</Btn>}
      <Modal open={open} onClose={() => setOpen(false)} maxWidth="full" title={name || 'The mood board'}>
        <div tabIndex={0} role="group" aria-label="The whole board" className="overflow-x-auto"><div className="min-w-[56rem]"><MoodPicture items={items} photo={photo} /></div></div>
      </Modal>
    </>
  );
}

/** One piece in the column. */
function Told({ item: m, photoUrl }) {
  if (m.kind === 'photo') {
    return (
      <figure>
        <img src={photoUrl(m)} alt={m.caption || 'From the mood board'} loading="lazy" className={`aspect-[4/5] w-full object-cover ${RADIUS}`} />
        {(m.caption || m.link) && (
          <figcaption className="mt-2 text-xs leading-relaxed text-soft">
            {m.caption}
            {m.link && <> {m.caption ? '· ' : ''}<a href={m.link} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-4">Open</a></>}
          </figcaption>
        )}
      </figure>
    );
  }
  if (m.kind === 'link') {
    return (
      <a href={m.link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 border-b border-contrast/10 py-3 text-sm">
        <span className="min-w-0 text-ink">{m.caption || hostOf(m.link)}</span>
        <span className="shrink-0 text-accent underline underline-offset-4">Open</span>
      </a>
    );
  }
  if (m.kind === 'palette') {
    return (
      <figure>
        <ul className={`flex h-20 overflow-hidden ${RADIUS}`}>
          {(m.colours || []).map((c, i) => <li key={`${c.hex}${i}`} className="flex-1" style={{ backgroundColor: c.hex }}><span className="sr-only">{c.name ? `${c.name}, ${c.hex}` : c.hex}</span></li>)}
        </ul>
        <figcaption className="mt-2 text-xs leading-relaxed text-soft">{m.caption || (m.colours || []).map((c) => c.name || c.hex).join(', ')}</figcaption>
      </figure>
    );
  }
  if (m.kind === 'note') {
    return (
      <div className={`p-4 text-sm leading-relaxed ${RADIUS} ${TONES[m.tone]?.paper ? '' : 'border border-line text-ink'}`} style={paper(m.tone)}>
        {m.caption && <p className="font-semibold">{m.caption}</p>}
        <p className="whitespace-pre-line break-words">{m.body}</p>
      </div>
    );
  }
  return <p className={`pt-2 font-display font-light tracking-[-0.03em] text-ink ${m.kind === 'section' ? 'text-2xl' : 'text-xl'}`}>{m.caption}</p>;
}
