import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import api from './services/api';
import { photoPlaces, photosIn, readyPhoto, sizeOf } from './mood';

const AT_ONCE = 3;
const MOST = 200; // what a board holds (MoodController::MOST)
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
/** Send it, and once more a moment later if the connection or the server slipped. */
const send = (form) => {
  const go = () => api.post('/mood', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  return go().catch((e) => { if (e.response && e.response.status < 500) throw e; return wait(1500).then(go); });
};
const photos = (n) => (n === 1 ? '1 photo' : `${n} photos`);

/**
 * Many photos onto a mood board at once. Each has its place on the board the
 * moment it's chosen, and they're made smaller and sent a few at a time. One
 * that doesn't go on stays in its place, to try again or leave out.
 *
 *   const { waiting, add, retry, drop } = useMoodPhotos({ board, items, onSaved });
 *   add(files, { x, y })   where they were dropped; without it, under everything
 */
export default function useMoodPhotos({ board, items, onSaved }) {
  const [waiting, setWaiting] = useState([]); // { key, board, name, file, look, x, y, w, h, state: 'waiting' | 'sending' | 'failed', why }
  const latest = useRef({});
  latest.current = { board, items, waiting, onSaved };
  const queue = useRef([]);
  const running = useRef(0);
  const tally = useRef({ all: 0, done: 0, failed: 0 });
  const change = (key, part) => setWaiting((w) => (part ? w.map((p) => (p.key === key ? { ...p, ...part } : p)) : w.filter((p) => p.key !== key)));

  const say = () => {
    const { all, done, failed } = tally.current;
    if (done + failed < all) { toast.loading(`Adding photos: ${done} of ${all}`, { id: 'mood-photos' }); return; }
    if (failed) toast.error(`${photos(failed)} didn’t go on. ${failed === 1 ? 'It’s' : 'They’re'} marked on the board, to try again.`, { id: 'mood-photos', duration: 6000 });
    else toast.success(`${photos(done)} on the board`, { id: 'mood-photos', duration: 3000 });
    tally.current = { all: 0, done: 0, failed: 0 };
  };

  const work = useCallback(async () => {
    if (running.current >= AT_ONCE) return;
    const p = queue.current.shift();
    if (!p) return;
    running.current += 1;
    change(p.key, { state: 'sending', why: null });
    try {
      const form = new FormData();
      const { board: on, x, y, w, h } = p;
      Object.entries({ kind: 'photo', ...(on && { board: on }), x, y, w, h }).forEach(([k, v]) => form.append(k, v));
      form.append('photo', await readyPhoto(p.file));
      const { data } = await send(form);
      URL.revokeObjectURL(p.look);
      latest.current.onSaved(data);
      // A job's first photo makes its first board: the ones still waiting are on it too.
      setWaiting((w) => w.filter((o) => o.key !== p.key).map((o) => (o.board ? o : { ...o, board: data.board })));
      tally.current.done += 1;
    } catch (e) {
      const said = e.response?.data?.errors;
      change(p.key, { state: 'failed', why: said ? Object.values(said)[0][0] : e.response?.status === 413 ? 'This photo is too big.' : 'It didn’t send.' });
      tally.current.failed += 1;
    }
    running.current -= 1;
    say();
    work();
  }, []);

  const start = useCallback((pieces) => {
    tally.current.all += pieces.length;
    queue.current.push(...pieces);
    say();
    for (let i = 0; i < AT_ONCE; i += 1) work();
  }, [work]);

  const add = useCallback(async (files, at) => {
    const { photos: found, others } = photosIn(files);
    const { board: on, items: there, waiting: soon } = latest.current;
    const taken = [...there, ...soon.filter((p) => p.board === on)];
    const some = found.slice(0, Math.max(0, MOST - taken.length));
    if (others) toast(`${others === 1 ? '1 file was' : `${others} files were`} left out: the board takes JPG, PNG and WebP photos.`, { id: 'mood-others', duration: 6000 });
    if (some.length < found.length) toast.error(`A board holds up to ${MOST} pieces, so ${photos(found.length - some.length)} didn’t fit. Start another board for the rest.`, { id: 'mood-full', duration: 8000 });
    if (!some.length) return;
    const sizes = (await Promise.all(some.map(sizeOf))).map((s) => s || { w: 4, h: 5 });
    const places = photoPlaces(sizes, taken, at);
    const pieces = some.map((file, i) => ({ key: `${Date.now()}-${i}-${file.name}`, board: on, name: file.name, file, look: URL.createObjectURL(file), state: 'waiting', ...places[i] }));
    setWaiting((w) => [...w, ...pieces]);
    start(pieces);
  }, [start]);

  const retry = useCallback((key) => { const p = latest.current.waiting.find((o) => o.key === key); if (p) start([p]); }, [start]);
  const drop = useCallback((key) => { URL.revokeObjectURL(latest.current.waiting.find((o) => o.key === key)?.look); change(key, null); }, []);

  // Closing the page now would lose the ones still to send.
  const busy = waiting.some((p) => p.state !== 'failed');
  useEffect(() => {
    if (!busy) return undefined;
    const ask = (e) => { e.preventDefault(); };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [busy]);

  return { waiting: waiting.filter((p) => p.board === board), add, retry, drop };
}
