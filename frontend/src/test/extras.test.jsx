import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Extras from '../pages/dashboard/Extras';
import api from '../services/api';

const EXTRAS = {
  extras: [
    { id: 1, kind: 'place', name: 'A private beach house', detail: 'Diani', status: 'clear', chosen_by: { id: 1, name: 'Coastal Linen', part: 'brand' }, cleared_by: 'Owner', cleared_at: '2027-01-02T09:00:00+03:00', proof: { file: { name: 'Permission.pdf', size: 52000, sha256: 'a'.repeat(64) }, link: null, note: 'Signed by the owner' } },
    { id: 2, kind: 'music', name: 'Pwani Breeze', detail: null, status: 'ask', chosen_by: null, cleared_by: null, cleared_at: null, proof: null },
  ],
  counts: { clear: 1, ask: 1, replace: 0 },
  can_edit: true,
};
vi.mock('../services/api', () => ({
  default: {
    get: vi.fn((url) => Promise.resolve({ data: url === '/extras' ? EXTRAS : [{ id: 1, name: 'Coastal Linen', part: 'brand' }] })),
    post: vi.fn(() => Promise.resolve({ data: {} })),
  },
}));
vi.mock('@okjt/dashboard', async (real) => ({
  ...(await real()),
  useAdminAction: (fn) => ({ run: fn, pending: false }),
}));

function open(at = '/dashboard/extras') {
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[at]}><Extras /></MemoryRouter></QueryClientProvider>);
}

describe('the extras check', () => {
  it('shows how each extra stands, who chose it and who cleared it', async () => {
    open();
    expect(await screen.findByText('A private beach house')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More about A private beach house' }));
    expect(await screen.findByText('Coastal Linen (brand)')).toBeInTheDocument();
    expect(screen.getByText('Owner, 2 January 2027')).toBeInTheDocument();
    expect(screen.getByText('Permission.pdf (51 KB). Signed by the owner')).toBeInTheDocument();
    expect(screen.getAllByText(/The licence can be signed once every extra is clear\. One is still open\./)[0]).toBeInTheDocument();
  });

  it('sends the proof file with the form', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Pwani Breeze' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.click(await screen.findByRole('button', { name: /^2Clearing It/ }));
    await screen.findByLabelText('How it stands');
    const dialog = document.body;
    fireEvent.change(within(dialog).getByLabelText('How it stands'), { target: { value: 'clear' } });
    expect(within(dialog).getByText('Allowed, and the proof is attached.')).toBeInTheDocument();
    const file = new File(['%PDF-1.4'], 'Licence.pdf', { type: 'application/pdf' });
    fireEvent.change(within(dialog).getByLabelText(/The permission or licence/), { target: { files: [file] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    const [url, form, config] = api.post.mock.calls.at(-1);
    expect(url).toBe('/extras/2');
    expect(config.headers['Content-Type']).toBe('multipart/form-data');
    expect(form.get('status')).toBe('clear');
    expect(form.get('proof')).toBe(file);
  });

  it('opens at the extra the search found, picked, until someone lets it go', async () => {
    open('/dashboard/extras?pick=2');
    const row = await screen.findByRole('button', { name: 'Pwani Breeze', pressed: true });
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument();
    fireEvent.click(row);
    expect(await screen.findByRole('button', { name: 'Pwani Breeze', pressed: false })).toBeInTheDocument();
  });

  it('marks the extra found for someone who may only look, with nothing to pick', async () => {
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/extras' ? { ...EXTRAS, can_edit: false } : [] }));
    open('/dashboard/extras?pick=2');
    expect((await screen.findByText('Pwani Breeze')).closest('tr')).toHaveAttribute('data-picked');
    expect(screen.queryByRole('button', { name: 'Pwani Breeze' })).not.toBeInTheDocument();
  });
});
