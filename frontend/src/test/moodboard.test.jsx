import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DashboardProvider } from '@okjt/dashboard';
import MoodCanvas from '../components/MoodCanvas';
import { MoodView } from '../components/MoodPiece';
import { BoardDialog, CommentsDialog, PieceDialog } from '../components/MoodDialogs';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(() => Promise.resolve({})), delete: vi.fn(() => Promise.resolve({})) }, apiUrl: (p) => p }));
const { default: api } = await import('../services/api');

const base = { caption: null, link: null, body: null, colours: null, tone: null, has_photo: false, likes: 0, liked: false, comments: [], by: 'Wanjiru', w: 300, h: 200, z: 0 };
const ITEMS = [
  { ...base, id: 1, kind: 'section', caption: 'Styling', x: 0, y: 0, w: 900, h: 600 },
  { ...base, id: 2, kind: 'note', body: 'Low sun only', tone: 'gold', x: 100, y: 100, z: 1 },
  { ...base, id: 3, kind: 'palette', caption: 'Sea', colours: [{ hex: '#24414A', name: 'Deep water' }], x: 1000, y: 100, z: 2 },
  { ...base, id: 4, kind: 'link', link: 'https://www.example.com/film', x: 1000, y: 400, z: 3 },
];
const photo = () => null;
const wrap = (ui) => render(<QueryClientProvider client={new QueryClient()}><DashboardProvider value={{}}><MemoryRouter>{ui}</MemoryRouter></DashboardProvider></QueryClientProvider>);

beforeEach(() => { window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('arranging the board', () => {
  const canvas = (props) => {
    const all = { onPick: vi.fn(), onArrange: vi.fn(), onFiles: vi.fn(), onWrite: vi.fn(), onOpen: vi.fn(), ...props };
    render(<MoodCanvas items={ITEMS} photo={photo} canEdit {...all} />);
    return all;
  };

  it('moves and resizes from the keyboard, and a section takes what’s on it', () => {
    const { onArrange } = canvas({ picked: [1] });
    const section = screen.getByRole('button', { name: /^Section:\s*Styling/ });
    fireEvent.keyDown(section, { key: 'ArrowRight' });
    expect(onArrange.mock.calls[0][1]).toMatchObject([{ id: 1, x: 10, y: 0 }, { id: 2, x: 110, y: 100 }]);
    fireEvent.keyDown(section, { key: 'ArrowDown', altKey: true });
    expect(onArrange.mock.calls[1][1]).toMatchObject([{ id: 1, w: 900, h: 610 }]);
  });

  it('puts the picked piece where the next click says, without dragging', () => {
    const { onArrange, onPlaced } = canvas({ picked: [2], placing: true, onPlaced: vi.fn() });
    const board = screen.getByRole('group', { name: 'The mood board' });
    board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
    fireEvent.click(screen.getByRole('button', { name: /^Colours:.*Sea$/ }), { clientX: 600, clientY: 300 });
    expect(onArrange.mock.calls[0][1]).toMatchObject([{ id: 2, x: 1050, y: 500 }]);
    expect(onPlaced).toHaveBeenCalled();
  });

  it('lets a viewer pick but never move, and says who else is on a piece', () => {
    const { onArrange, onPick } = canvas({ canEdit: false, picked: [2], here: [{ id: 9, name: 'Otieno', item: 3 }] });
    fireEvent.keyDown(screen.getByRole('button', { name: /^Note:\s*Low sun only/ }), { key: 'ArrowRight' });
    expect(onArrange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Sea\s*, Otieno here$/ }));
    expect(onPick).toHaveBeenCalledWith([3]);
    fireEvent.doubleClick(screen.getByRole('button', { name: /^Note:/ }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByTitle('Drag to resize')).toBeNull();
  });
});

describe('several at once', () => {
  const board = (props) => {
    const all = { onPick: vi.fn(), onArrange: vi.fn(), onWrite: vi.fn(), onOpen: vi.fn(), onRetry: vi.fn(), onDrop: vi.fn(), ...props };
    render(<MoodCanvas items={ITEMS} photo={photo} canEdit {...all} />);
    screen.getByRole('group', { name: 'The mood board' }).getBoundingClientRect = () => ({ left: 0, top: 0, width: 1600, height: 1200 });
    return all;
  };

  it('adds to what’s picked with Shift, and moves them together', () => {
    const { onPick, onArrange } = board({ picked: [2, 3] });
    fireEvent.click(screen.getByRole('button', { name: /^Link:/ }), { shiftKey: true });
    expect(onPick).toHaveBeenCalledWith([2, 3, 4]);
    fireEvent.keyDown(screen.getByRole('button', { name: /^Note:/ }), { key: 'ArrowDown', shiftKey: true });
    expect(onArrange.mock.calls[0][1]).toMatchObject([{ id: 2, y: 150 }, { id: 3, y: 150 }]);
  });

  it('writes in place, on a piece or as a new note, and Escape leaves it as it was', () => {
    const { onWrite, onOpen } = board({ picked: [] });
    const note = () => screen.getByRole('button', { name: /^Note:/ });
    fireEvent.click(note(), { detail: 2 });
    fireEvent.change(screen.getByLabelText('Change the note'), { target: { value: 'High sun' } });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(onWrite).not.toHaveBeenCalled();
    fireEvent.click(note(), { detail: 2 });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'High sun' } });
    fireEvent.blur(screen.getByRole('textbox'));
    expect(onWrite).toHaveBeenLastCalledWith(expect.objectContaining({ id: 2 }), { body: 'High sun' });
    fireEvent.click(screen.getByRole('group', { name: 'The mood board' }), { detail: 2, clientX: 500, clientY: 900 });
    fireEvent.change(screen.getByLabelText('A new note'), { target: { value: 'Bring towels' } });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', ctrlKey: true });
    expect(onWrite).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'note', x: 480, y: 880 }), { body: 'Bring towels' });
    fireEvent.click(screen.getByRole('button', { name: /^Link:/ }), { detail: 2 });
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 4 })); // nothing to write in place
  });

  it('keeps a photo that didn’t send where it was, to try again', () => {
    const { onRetry, onDrop } = board({ waiting: [{ key: 'a', name: 'sea.jpg', state: 'failed', why: 'It didn’t send.', x: 0, y: 700, w: 355, h: 300 }] });
    expect(screen.getByText('sea.jpg: It didn’t send.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    fireEvent.click(screen.getByRole('button', { name: 'Leave Out' }));
    expect([onRetry.mock.calls, onDrop.mock.calls]).toEqual([[['a']], [['a']]]);
  });
});

describe('what’s added and said', () => {
  it('asks for what each kind needs', () => {
    const onChange = vi.fn();
    const piece = { kind: 'palette', caption: '', link: '', body: '', tone: 'sand', colours: [{ hex: '#C2A878', name: '' }] };
    wrap(<PieceDialog piece={piece} errors={{ 'colours.0.hex': ['Write each colour as # and six letters or numbers.'] }} onChange={onChange} onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toMatch(/six letters/);
    fireEvent.click(screen.getByRole('button', { name: 'Add a Colour' }));
    expect(onChange.mock.calls[0][0].colours).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: 'Note' }));
    expect(onChange.mock.calls[1][0].kind).toBe('note');
  });

  it('sends a comment, and only offers to delete your own unless you run the job', async () => {
    const item = { ...ITEMS[2], comments: [{ id: 5, by: 'Otieno', mine: false, body: 'Warmer?', at: '2026-12-29T08:00:00Z' }] };
    wrap(<CommentsDialog item={item} canEdit={false} onClose={vi.fn()} />);
    expect(screen.getByText('Warmer?')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Say something about it'), { target: { value: 'Yes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/mood/3/comments', { body: 'Yes' }));
  });
});

describe('a new board', () => {
  it('starts from an example, with its name, unless you’ve written your own', async () => {
    api.get.mockResolvedValueOnce({ data: [{ id: 'sea', name: 'Golden Hour by the Sea', about: 'Linen.', items: [ITEMS[1]] }] });
    const onSave = vi.fn();
    wrap(<BoardDialog board={{ name: '', shared: false }} onSave={onSave} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole('radio', { name: /Golden Hour/ }));
    expect(screen.getByLabelText('Its name').value).toBe('Golden Hour by the Sea');
    fireEvent.click(screen.getByLabelText('Show it on the job’s link'));
    fireEvent.click(screen.getByRole('button', { name: 'Make the Board' }));
    expect(onSave).toHaveBeenCalledWith({ id: undefined, name: 'Golden Hour by the Sea', shared: true, example: 'sea' });
  });
});

describe('the board on the job’s link', () => {
  it('gives each of several boards its name and its own pieces', () => {
    wrap(<MoodView items={[{ ...ITEMS[1], board: 1 }, { ...ITEMS[2], board: 2 }]} boards={[{ id: 1, name: 'The Look' }, { id: 2, name: 'Styling' }]} photoUrl={() => ''} />);
    expect(within(screen.getByRole('region', { name: 'Styling' })).queryByText('Low sun only')).toBeNull();
    expect(within(screen.getByRole('region', { name: 'The Look' })).getByText('Low sun only')).toBeTruthy();
  });

  it('reads in the board’s order, and opens as it was arranged', async () => {
    wrap(<MoodView items={ITEMS} photoUrl={() => ''} />);
    expect(screen.getByText('Low sun only')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://www.example.com/film');
    fireEvent.click(screen.getByRole('button', { name: 'See the Whole Board' }));
    const dialog = await screen.findByRole('dialog', { name: 'The mood board' });
    expect(within(dialog).getByText('Deep water')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: /^example.com\s*, opens in a new tab/ })).toBeTruthy();
  });
});
