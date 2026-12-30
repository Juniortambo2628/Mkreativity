import { Heading, Image, Link2, Palette, SquareDashed, StickyNote } from 'lucide-react';

/**
 * The mood board's rules, shared by the dashboard's board and the pages that
 * show it. The board is 1,600 units wide and as long as it needs to be
 * (backend/app/Support/MoodLayout.php has the same numbers); every page
 * scales it to the room it has.
 */
export const WIDTH = 1600;
const LONGEST = 20000;
const STEP = 10; // pieces settle on every tenth unit
const NEAR = 8; // and line up with a neighbour this close

export const KINDS = [
  { id: 'photo', label: 'Photo', icon: Image },
  { id: 'palette', label: 'Colours', icon: Palette },
  { id: 'note', label: 'Note', icon: StickyNote },
  { id: 'link', label: 'Link', icon: Link2 },
  { id: 'heading', label: 'Heading', icon: Heading },
  { id: 'section', label: 'Section', icon: SquareDashed },
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) || KINDS[0];

/** A note's or a section's colour: content, like a photo, so the same on dark pages and white dialogs. */
export const TONES = {
  sand: { label: 'Sand', paper: '#EFE4D0' },
  gold: { label: 'Gold', paper: '#F0D595' },
  rose: { label: 'Rose', paper: '#EFC9BF' },
  sage: { label: 'Sage', paper: '#CBD8BF' },
  sky: { label: 'Sky', paper: '#C3D8E2' },
  plain: { label: 'Plain', paper: null },
};

/** What to call a piece: its caption, its words, or what it is. */
export function nameOf(m) {
  if (m.caption) return m.caption;
  if (m.body) return m.body.length > 60 ? `${m.body.slice(0, 59).trimEnd()}…` : m.body;
  if (m.link) return hostOf(m.link);
  return m.kind === 'palette' ? 'Colours' : m.kind === 'photo' ? 'A photo' : kindOf(m.kind).label;
}
export const hostOf = (link) => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return link; } };

/** Top to bottom, then left to right, in rough rows: the order a list or a screen reader takes. */
export const inReadingOrder = (items) => [...items].sort((a, b) => Math.round(a.y / 80) - Math.round(b.y / 80) || a.x - b.x || a.id - b.id);

/** How long the board is, with room under the last piece while it's being arranged. */
export const boardHeight = (items, room = 20) => Math.max(items.length ? 0 : 900, ...items.map((m) => m.y + m.h)) + room;

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
export function onBoard({ x, y, w, h }) {
  const width = clamp(Math.round(w), 80, WIDTH);
  const height = clamp(Math.round(h), 60, 3000);
  return { x: clamp(Math.round(x), 0, WIDTH - width), y: clamp(Math.round(y), 0, LONGEST), w: width, h: height };
}

/** What a section holds: the pieces whose middle is on it. They move with it. */
export const insideOf = (section, items) => items.filter((m) => m.id !== section.id && m.kind !== 'section'
  && m.x + m.w / 2 > section.x && m.x + m.w / 2 < section.x + section.w && m.y + m.h / 2 > section.y && m.y + m.h / 2 < section.y + section.h);

/**
 * Where a dragged piece settles: lined up with a neighbour's edge or middle
 * when it's close, else on the tenth. `lines` are the guides to draw.
 */
export function settle(piece, others) {
  const lines = [];
  const along = (start, size, spans) => {
    let best = null;
    for (const [from, length] of spans) {
      for (const at of [from, from + length / 2, from + length]) {
        for (const mine of [0, size / 2, size]) {
          const off = at - (start + mine);
          if (Math.abs(off) <= NEAR && (!best || Math.abs(off) < Math.abs(best.off))) best = { off, at };
        }
      }
    }
    return best;
  };
  const across = along(piece.x, piece.w, [...others.map((o) => [o.x, o.w]), [0, WIDTH]]);
  const down = along(piece.y, piece.h, others.map((o) => [o.y, o.h]));
  if (across) lines.push({ x: across.at });
  if (down) lines.push({ y: down.at });
  return {
    ...onBoard({ ...piece, x: across ? piece.x + across.off : Math.round(piece.x / STEP) * STEP, y: down ? piece.y + down.off : Math.round(piece.y / STEP) * STEP }),
    lines,
  };
}

/** A new size from the corner. A photo keeps its shape. */
export function resize(piece, w, h) {
  const width = clamp(w, 80, WIDTH - piece.x);
  if (piece.kind !== 'photo') return onBoard({ ...piece, w: Math.round(width / STEP) * STEP, h: Math.round(h / STEP) * STEP });
  const shape = piece.h / piece.w;
  const wide = Math.max(Math.round(width / STEP) * STEP, 60 / shape);
  return onBoard({ ...piece, w: wide, h: wide * shape });
}

/** A new size from any corner ("nw", "ne", "sw", "se"), dragged this far; the opposite corner stays where it is. */
export function resizeFrom(piece, corner, dx, dy) {
  const [west, north] = [corner.includes('w'), corner.includes('n')];
  const [right, bottom] = [piece.x + piece.w, piece.y + piece.h];
  // From the left, it's the same as from the right on a board seen in a mirror.
  let to = resize({ ...piece, x: west ? WIDTH - right : piece.x }, piece.w + (west ? -dx : dx), piece.h + (north ? -dy : dy));
  if (north && to.h > bottom) to = piece.kind === 'photo' ? { ...to, w: Math.floor((bottom * piece.w) / piece.h), h: bottom } : { ...to, h: bottom };
  return onBoard({ w: to.w, h: to.h, x: west ? right - to.w : piece.x, y: north ? bottom - to.h : piece.y });
}

/** A heading on a light section is written in dark. (Everything else brings its own background.) */
export function isOnPaper(m, items) {
  if (m.kind !== 'heading') return false;
  const [under] = items.filter((s) => s.kind === 'section' && insideOf(s, items).some((o) => o.id === m.id)).sort((a, b) => b.z - a.z);
  return !!TONES[under?.tone]?.paper;
}

/** The room several pieces take together: { x, y, w, h }. */
export function around(items) {
  const [x, y] = [Math.min(...items.map((m) => m.x)), Math.min(...items.map((m) => m.y))];
  return { x, y, w: Math.max(...items.map((m) => m.x + m.w)) - x, h: Math.max(...items.map((m) => m.y + m.h)) - y };
}
const meet = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** The pieces a box drawn on the board picks: any it touches, and a section only when it's all inside. */
export const inBox = (box, items) => items.filter((m) => (m.kind === 'section'
  ? m.x >= box.x && m.y >= box.y && m.x + m.w <= box.x + box.w && m.y + m.h <= box.y + box.h : meet(box, m))).map((m) => m.id);

/** The picked pieces and, with each picked section, what's on it: what moves together. */
export function together(ids, items) {
  const all = new Set(ids);
  for (const s of items) if (s.kind === 'section' && all.has(s.id)) insideOf(s, items).forEach((m) => all.add(m.id));
  return items.filter((m) => all.has(m.id));
}

/** Pieces moved as one, stopping together at the board's edge. */
export function shift(items, dx, dy) {
  const all = around(items);
  const [x, y] = [clamp(dx, -all.x, WIDTH - all.x - all.w), Math.max(dy, -all.y)];
  return items.map((m) => ({ ...m, ...onBoard({ ...m, x: m.x + x, y: m.y + y }) }));
}

/** The picked pieces lined up in columns, where they are. */
export function lineUp(items) {
  const { x, y, w } = around(items);
  const width = Math.min(WIDTH, Math.max(w, items.length > 1 ? 780 : 380));
  return columns(items, Math.min(x, WIDTH - width), y, width).placed;
}

/**
 * Where new photos go: in columns, each in its own shape, around the point
 * they were dropped on, or under everything when there's no point or no room.
 * `sizes`: [{ w, h }] as the photos are.
 */
export function photoPlaces(sizes, items, at = null) {
  const wide = 355;
  const count = Math.min(4, sizes.length);
  const block = count * wide + (count - 1) * 20;
  const lay = (left, top) => {
    const ends = Array(count).fill(top);
    return sizes.map(({ w, h }) => {
      const col = ends.indexOf(Math.min(...ends));
      const tall = clamp(Math.round((wide * h) / w) || 450, 120, 900);
      const place = { x: Math.round(left + col * (wide + 20)), y: Math.round(ends[col]), w: wide, h: tall };
      ends[col] += tall + 20;
      return place;
    });
  };
  if (at) {
    const tall = sizes.length === 1 ? lay(0, 0)[0].h : 0;
    const there = lay(clamp(at.x - block / 2, 0, WIDTH - block), Math.max(0, at.y - tall / 2));
    // One goes just where it's dropped; several only where they cover nothing (a section is made to be covered).
    if (sizes.length === 1 || !there.some((p) => items.some((m) => m.kind !== 'section' && meet(p, m)))) return there;
  }
  return lay(20, items.length ? Math.max(...items.map((m) => m.y + m.h)) + 20 : 20);
}

/** Pieces in columns, the shortest column first. Returns where each goes and where they end. */
function columns(items, left, top, width, gap = 20) {
  const count = Math.max(1, Math.round((width + gap) / 400));
  const wide = (width - gap * (count - 1)) / count;
  const ends = Array(count).fill(top);
  const placed = [];
  for (const m of inReadingOrder(items)) {
    if (m.kind === 'heading') {
      const y = Math.max(...ends);
      placed.push({ ...m, ...onBoard({ x: left, y, w: width, h: m.h }) });
      ends.fill(y + m.h + gap);
      continue;
    }
    const col = ends.indexOf(Math.min(...ends));
    const h = m.kind === 'photo' ? (m.h / m.w) * wide : m.h;
    const at = onBoard({ x: left + col * (wide + gap), y: ends[col], w: wide, h });
    placed.push({ ...m, ...at });
    ends[col] = at.y + at.h + gap;
  }
  return { placed, end: placed.length ? Math.max(...ends) : top };
}

/** Everything in tidy columns, each section with what's on it. */
export function tidy(items) {
  const sections = inReadingOrder(items.filter((m) => m.kind === 'section'));
  const held = new Map();
  for (const s of sections) for (const m of insideOf(s, items)) if (!held.has(m.id)) held.set(m.id, s.id);
  const loose = columns(items.filter((m) => m.kind !== 'section' && !held.has(m.id)), 20, 20, WIDTH - 40);
  const all = [...loose.placed];
  let y = loose.end;
  for (const s of sections) {
    const inside = columns(items.filter((m) => held.get(m.id) === s.id), 60, y + 110, WIDTH - 120);
    const h = Math.max(inside.end + 20 - y, 300);
    all.push({ ...s, ...onBoard({ x: 20, y, w: WIDTH - 40, h }) }, ...inside.placed);
    y += h + 20;
  }
  return all;
}

/* Colours */

export const HEX = /^#[0-9a-f]{6}$/i;
/** "#c2a878, #24414A" or "c2a878 24414a" → the colours in it; none unless that's all it is. */
export function coloursIn(text) {
  const words = String(text).trim().split(/[\s,;]+/).filter(Boolean);
  const short = words.every((w) => /^#[0-9a-f]{3}$/i.test(w));
  if (!words.length || words.length > 12) return [];
  if (short) return words.map((w) => `#${[...w.slice(1)].map((c) => c + c).join('')}`.toUpperCase());
  return words.every((w) => /^#?[0-9a-f]{6}$/i.test(w)) && words.some((w) => w.startsWith('#') || words.length > 1) ? words.map((w) => `#${w.replace('#', '')}`.toUpperCase()) : [];
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = ([r, g, b]) => { const f = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
/** Dark or white words, whichever reads better on this colour. */
export const wordsOn = (hex) => { const l = light(rgb(hex)); return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#000000' : '#FFFFFF'; };

/** The main colours in a photo's pixels (RGBA), most common first, each clearly different from the others. */
export function mainColours(pixels, most = 5) {
  const bins = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const key = ((pixels[i] >> 4) << 8) | ((pixels[i + 1] >> 4) << 4) | (pixels[i + 2] >> 4);
    const bin = bins.get(key) || [0, 0, 0, 0];
    bin[0] += pixels[i]; bin[1] += pixels[i + 1]; bin[2] += pixels[i + 2]; bin[3] += 1;
    bins.set(key, bin);
  }
  // A strong colour counts for more than its area: the red dress, not only the sand.
  const found = [...bins.values()].map(([r, g, b, n]) => { const c = [r / n, g / n, b / n]; return { c, weight: n * (1 + (Math.max(...c) - Math.min(...c)) / 64) }; }).sort((a, b) => b.weight - a.weight);
  const kept = [];
  for (const far of [70, 40]) {
    for (const { c } of found) {
      if (kept.length < most && kept.every((k) => Math.hypot(k[0] - c[0], k[1] - c[1], k[2] - c[2]) > far)) kept.push(c);
    }
  }
  return kept.sort((a, b) => light(b) - light(a)).map((c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase());
}

async function drawn(blob, longest) {
  const picture = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

/** The main colours of a photo, from its file. */
export async function coloursOf(blob) {
  const { canvas, context } = await drawn(blob, 120);
  return mainColours(context.getImageData(0, 0, canvas.width, canvas.height).data);
}

/**
 * A photo ready to send: at most 2,000 px, as a JPG. A phone's photo is then
 * under the 5 MB the board takes, and where it was taken isn't sent with it.
 * One the browser can't draw is sent as it is.
 */
export async function readyPhoto(file) {
  try {
    const { canvas, context } = await drawn(file, 2000);
    // JPG has no clear parts: put white behind them.
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', 0.86); });
    return blob ? new File([blob], `${file.name.replace(/\.\w+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

/** A photo's own size, without drawing it. */
export const sizeOf = (file) => new Promise((done) => {
  const picture = new window.Image();
  const url = URL.createObjectURL(file);
  const end = (size) => { URL.revokeObjectURL(url); done(size); };
  picture.onload = () => end({ w: picture.naturalWidth || 4, h: picture.naturalHeight || 5 });
  picture.onerror = () => end(null);
  picture.src = url;
});

const isPhoto = (f) => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);
/** The photos among some files, and how many of the others there were. */
export const photosIn = (files) => { const photos = [...files].filter(isPhoto); return { photos, others: files.length - photos.length }; };

/** Everything dropped, folders opened up. Read before the drop is over: the browser empties it after. */
export async function filesIn(dropped) {
  const entries = [...(dropped.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  const loose = [...dropped.files];
  if (!entries.some((e) => e.isDirectory)) return loose;
  const open = async (entry) => {
    if (entry.isFile) return [await new Promise((done, not) => { entry.file(done, not); })];
    const reader = entry.createReader();
    const found = [];
    for (;;) { // a folder is read a hundred at a time
      const some = await new Promise((done, not) => { reader.readEntries(done, not); });
      if (!some.length) break;
      found.push(...some);
    }
    return (await Promise.all(found.filter((e) => !e.name.startsWith('.')).map(open))).flat();
  };
  return (await Promise.all(entries.map(open))).flat();
}

/** The start offered on an empty board. */
export const STARTERS = ['Light and mood', 'Colours', 'Styling', 'Places and props'];
