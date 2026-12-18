import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { releaseLines, releaseSummary } from '../licence';
import People from '../pages/dashboard/People';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn((url) => Promise.resolve({ data: url === '/fee-access' ? { can_see: true, status: null, requests: [] } : [
      { id: 1, name: 'Achieng O.', part: 'model', role: null, day_rate: 15000, usage_fee: 10000, tax_percent: 5, media: ['photo', 'name'], ai_copies: false },
      { id: 2, name: 'Juma M.', part: 'creator', role: null, day_rate: 20000, usage_fee: 10000, tax_percent: 5, media: ['video', 'voice'], ai_copies: true },
    ] })),
    post: vi.fn(() => Promise.resolve({ data: {} })),
    put: vi.fn(() => Promise.resolve({ data: {} })),
  },
}));
vi.mock('@okjt/dashboard', async (real) => ({ ...(await real()), useAdminAction: (fn) => ({ run: fn, pending: false }) }));

describe('the release', () => {
  it('reads as plain sentences, with no AI copies unless they said yes', () => {
    const work = { purpose: 'Example: adverts for the summer collection.' };
    expect(releaseLines(work, { media: ['name', 'photo'], ai_copies: false })).toEqual([
      'What it’s for: Example: adverts for the summer collection.',
      'What’s recorded: photos of you and your name.',
      'No AI copies of your face or voice.',
    ]);
    expect(releaseLines(work, { media: ['voice'], ai_copies: true }).at(-1)).toBe('You’ve said yes to AI copies of your face or voice.');
    // Nothing recorded of the brand: only the purpose.
    expect(releaseLines(work, { media: [] })).toHaveLength(1);
    expect(releaseLines({}, {})).toEqual([]);
    expect(releaseSummary({ media: ['photo', 'name'] })).toBe('Photos and their name · No AI copies');
    expect(releaseSummary({ media: ['video', 'voice'], ai_copies: true })).toBe('Video and voice · AI copies: yes');
    expect(releaseSummary({ media: [] })).toBe('');
    expect(releaseSummary({ media: null, ai_copies: false })).toBe('');
    expect(releaseLines(work, { media: null })).toHaveLength(1);
  });

  it('is set on each person, with AI copies off for someone new', async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><People /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText('Photos and their name · No AI copies')).toBeInTheDocument();
    expect(screen.getByText('Video and voice · AI copies: yes')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add someone' }));
    await screen.findByLabelText('Photos');
    const dialog = document.body;
    expect(within(dialog).getByLabelText('AI copies of their face or voice: they’ve said yes')).not.toBeChecked();
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Wanjiru K.' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Photos' }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Voice' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(api.post).toHaveBeenLastCalledWith('/people', expect.objectContaining({ name: 'Wanjiru K.', media: ['photo', 'voice'], ai_copies: false }));
  });
});
