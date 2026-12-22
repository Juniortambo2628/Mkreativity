import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { asksAiCopies, releaseLines, releaseSummary } from '../licence';
import People from '../pages/dashboard/People';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn((url) => Promise.resolve({ data: url === '/fee-access' ? { can_see: true, status: null, requests: [] } : [
      { id: 1, name: 'Achieng O.', part: 'model', role: null, day_rate: 15000, usage_fee: 10000, tax_percent: 5, media: ['photo', 'name'] },
      { id: 2, name: 'Juma M.', part: 'creator', role: null, day_rate: 20000, usage_fee: 10000, tax_percent: 5, media: ['video', 'voice'] },
      { id: 3, name: 'Coastal Linen', part: 'brand', role: null, day_rate: 0, usage_fee: 0, tax_percent: 0, media: null },
    ] })),
    post: vi.fn(() => Promise.resolve({ data: {} })),
    put: vi.fn(() => Promise.resolve({ data: {} })),
  },
}));
vi.mock('@okjt/dashboard', async (real) => ({ ...(await real()), useAdminAction: (fn) => ({ run: fn, pending: false }) }));

describe('the release', () => {
  it('reads as plain sentences, with no AI copies unless the brand asks and they tick yes', () => {
    const work = { purpose: 'Example: adverts for the summer collection.' };
    expect(releaseLines(work, { media: ['name', 'photo'] })).toEqual([
      'What it’s for: Example: adverts for the summer collection.',
      'What’s recorded: photos of you and your name.',
      'No AI copies of your face or voice.',
    ]);
    const asked = { ...work, ai_copies_asked: true };
    expect(releaseLines(asked, { media: ['voice'] }).at(-1)).toBe('The brand asks to make AI copies of your face or voice. You choose when you sign; it’s no unless you tick yes.');
    expect(releaseLines(asked, { media: ['voice'] }, true).at(-1)).toBe('You said yes to AI copies of your face or voice.');
    expect(releaseLines(asked, { media: ['voice'] }, false).at(-1)).toBe('You said no to AI copies of your face or voice.');
    // Nothing recorded of the brand: only the purpose, and no question.
    expect(releaseLines(asked, { media: null })).toHaveLength(1);
    expect(asksAiCopies({ work: asked, you: { media: [] } })).toBe(false);
    expect(asksAiCopies({ work: asked, you: { media: ['photo'] } })).toBe(true);
    expect(asksAiCopies({ work, you: { media: ['photo'] } })).toBe(false);
    expect(releaseLines({}, {})).toEqual([]);
    expect(releaseSummary({ media: ['name', 'photo'] })).toBe('Photos and their name');
    expect(releaseSummary({ media: null })).toBe('');
  });

  it('says what is recorded of each person', async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><People /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'More about Achieng O.' }));
    expect(await screen.findByText('Photos and their name')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Close'));
    fireEvent.click(await screen.findByRole('button', { name: 'More about Juma M.' }));
    expect(await screen.findByText('Video and voice')).toBeInTheDocument();
    expect(screen.queryByText(/AI copies/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Close'));

    fireEvent.click(await screen.findByRole('button', { name: 'Add Someone' }));
    await screen.findByLabelText('Name');
    const dialog = document.body;
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Wanjiru K.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /What’s Recorded/ }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Photos' }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Voice' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(api.post).toHaveBeenLastCalledWith('/people', expect.objectContaining({ name: 'Wanjiru K.', media: ['photo', 'voice'] }));
  });
});
