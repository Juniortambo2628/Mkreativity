import { describe, expect, it } from 'vitest';
import { WIDTH, coloursIn, filesIn, inBox, inReadingOrder, insideOf, lineUp, mainColours, onBoard, photoPlaces, photosIn, resize, resizeFrom, settle, shift, tidy, together, wordsOn } from '../mood';

const piece = (id, x, y, w = 200, h = 100, kind = 'note') => ({ id, kind, x, y, w, h, z: id });
const apart = (a, b) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h;

describe('the mood board', () => {
  it('keeps pieces on the board', () => {
    expect(onBoard({ x: -50, y: -5, w: 300, h: 10 })).toEqual({ x: 0, y: 0, w: 300, h: 60 });
    expect(onBoard({ x: 1590, y: 40, w: 300, h: 100 }).x).toBe(WIDTH - 300);
  });

  it('lines a piece up with a neighbour when it’s close, else settles on the tenth', () => {
    expect(settle(piece(1, 406, 303), [piece(2, 400, 900)])).toMatchObject({ x: 400, y: 300, lines: [{ x: 400 }] });
    expect(settle(piece(1, 633, 303), [piece(2, 100, 900)])).toMatchObject({ x: 630, y: 300, lines: [] });
  });

  it('resizes a photo in its own shape, and anything else freely', () => {
    expect(resize({ ...piece(1, 0, 0, 200, 100, 'photo') }, 400, 999)).toMatchObject({ w: 400, h: 200 });
    expect(resize(piece(1, 0, 0), 304, 148)).toMatchObject({ w: 300, h: 150 });
    expect(resize(piece(1, 1500, 0, 80), 900, 100).w).toBe(100); // never off the edge
  });

  it('resizes from any corner, and the opposite one stays where it is', () => {
    expect(resizeFrom(piece(1, 500, 500), 'nw', -100, -50)).toEqual({ x: 400, y: 450, w: 300, h: 150 });
    expect(resizeFrom(piece(1, 500, 500), 'ne', 100, -50)).toEqual({ x: 500, y: 450, w: 300, h: 150 });
    expect(resizeFrom({ ...piece(1, 500, 500), kind: 'photo' }, 'sw', -200, 0)).toEqual({ x: 300, y: 500, w: 400, h: 200 });
    const wide = resizeFrom({ ...piece(1, 500, 60), kind: 'photo' }, 'nw', -900, -900); // no further than the top
    expect([wide.y, wide.y + wide.h, wide.x + wide.w]).toEqual([0, 160, 700]);
  });

  it('picks with a box, and moves what’s picked as one, stopping at the edge', () => {
    const items = [piece(1, 0, 0, 900, 600, 'section'), piece(2, 100, 100), piece(3, 1200, 100)];
    expect(inBox({ x: 50, y: 50, w: 100, h: 100 }, items)).toEqual([2]); // the section it's drawn on isn't
    expect(inBox({ x: 0, y: 0, w: 1300, h: 700 }, items)).toEqual([1, 2, 3]);
    expect(together([1], items).map((m) => m.id)).toEqual([1, 2]);
    expect(shift([items[1], items[2]], 900, -900).map((m) => [m.x, m.y])).toEqual([[300, 0], [1400, 0]]);
  });

  it('lines pieces up so none covers another', () => {
    const lined = lineUp([piece(1, 1300, 100), piece(2, 1310, 110), piece(3, 1320, 120, 400, 300)]);
    lined.forEach((a) => { expect(a.x + a.w).toBeLessThanOrEqual(WIDTH); lined.forEach((b) => a.id !== b.id && expect(apart(a, b)).toBe(true)); });
  });

  it('gives many photos their places at once, covering nothing', () => {
    const there = [piece(1, 0, 0, 1600, 500)];
    const sizes = Array.from({ length: 12 }, (_, i) => ({ w: 400, h: 300 + (i % 3) * 150 }));
    for (const at of [null, { x: 800, y: 100 }, { x: 1590, y: 900 }]) {
      const placed = photoPlaces(sizes, there, at);
      placed.forEach((a, i) => {
        expect(onBoard(a)).toEqual(a);
        [...there, ...placed].forEach((b) => a !== b && expect(apart(a, b), `photo ${i}`).toBe(true));
      });
    }
    expect(photoPlaces([{ w: 100, h: 100 }], there, { x: 800, y: 250 })[0]).toMatchObject({ x: 623 }); // one goes where it's dropped
  });

  it('keeps the photos from what’s chosen, and opens folders', async () => {
    const file = (name, type = '') => new File(['x'], name, { type });
    expect(photosIn([file('a.jpg'), file('b.png', 'image/png'), file('c.pdf', 'application/pdf')])).toMatchObject({ photos: { length: 2 }, others: 1 });
    const entry = (f) => ({ isFile: true, name: f.name, file: (done) => done(f) });
    const batches = [[entry(file('a.jpg')), entry(file('.DS_Store'))], [entry(file('b.jpg'))], []];
    const folder = { isDirectory: true, name: 'Refs', createReader: () => ({ readEntries: (done) => done(batches.shift()) }) };
    expect((await filesIn({ items: [{ webkitGetAsEntry: () => folder }], files: [] })).map((f) => f.name)).toEqual(['a.jpg', 'b.jpg']);
  });

  it('reads top to bottom, then left to right', () => {
    expect(inReadingOrder([piece(1, 900, 25), piece(2, 20, 600), piece(3, 20, 20)]).map((m) => m.id)).toEqual([3, 1, 2]);
  });

  it('tidies so nothing covers anything, and each section keeps what was on it', () => {
    const items = [piece(1, 20, 1000, 900, 600, 'section'), piece(2, 100, 1100), piece(3, 120, 1120), piece(4, 0, 0), piece(5, 10, 10, 360, 450, 'photo'), piece(6, 30, 40, 700, 90, 'heading')];
    const all = tidy(items);
    expect(all.map((m) => m.id).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    const loose = all.filter((m) => m.kind !== 'section');
    loose.forEach((a) => loose.forEach((b) => a.id !== b.id && expect(apart(a, b), `${a.id} covers ${b.id}`).toBe(true)));
    const section = all.find((m) => m.id === 1);
    expect(insideOf(section, all).map((m) => m.id).sort()).toEqual([2, 3]);
    [4, 5, 6].forEach((id) => expect(apart(section, all.find((m) => m.id === id))).toBe(true));
  });

  it('knows colours when they’re pasted, and words when they aren’t', () => {
    expect(coloursIn('#c2a878, 24414A')).toEqual(['#C2A878', '#24414A']);
    expect(coloursIn('#fa0')).toEqual(['#FFAA00']);
    ['decade', 'low sun only', '', '#12'].forEach((t) => expect(coloursIn(t)).toEqual([]));
  });

  it('takes a photo’s main colours, each different, and picks words that read on them', () => {
    const pixels = [...Array(60).fill([240, 230, 210, 255]), ...Array(5).fill([238, 228, 212, 255]), ...Array(30).fill([30, 60, 70, 255]), ...Array(10).fill([200, 40, 30, 255]), ...Array(9).fill([0, 255, 0, 0])].flat();
    const found = mainColours(new Uint8ClampedArray(pixels));
    expect(found).toHaveLength(3); // the near-same sand once, and nothing from the clear parts
    expect(found).toContain('#C8281E');
    expect([wordsOn('#F4EDE1'), wordsOn('#24414A')]).toEqual(['#000000', '#FFFFFF']);
  });
});
