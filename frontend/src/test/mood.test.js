import { describe, expect, it } from 'vitest';
import { WIDTH, coloursIn, inReadingOrder, insideOf, mainColours, onBoard, resize, settle, tidy, wordsOn } from '../mood';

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
