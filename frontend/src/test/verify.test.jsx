import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiteProvider } from '@okjt/site';
import { site } from '../site.config';
import Verify from '../pages/Verify';

const LICENCE = {
  number: 'MKR-53BF5-1B347', status: 'valid', version: 5, made_at: '2026-12-18T17:18:15Z', fingerprint: '53bf51b347d84145bb309c06a694995e299198f4343987ff3b3d3bf6f6b1bffd',
  parties: [{ part: 'brand', name: 'Coastal Linen' }],
  work: { kind: 'Photo shoot', shoot_on: '2027-01-03', platforms: ['Instagram', 'TikTok', 'Website'], countries: ['Kenya'], usage_starts_on: '2027-01-01', usage_ends_on: '2027-06-30', paid_promotion: true, exclusive: false },
  people: { parts: { brand: 1, model: 2, crew: 1 }, total: 4, signed: 4 },
  ai_copies: { asked: true, yes: 1 }, extras: 2, draft_wording: true,
};
let answer = { data: LICENCE };
vi.mock('../services/api', () => ({ default: { get: vi.fn(() => (answer ? Promise.resolve(answer) : Promise.reject(new Error('404')))), post: vi.fn(() => Promise.resolve({ data: null })) } }));
import api from '../services/api';
vi.mock('@okjt/dashboard', async (real) => ({ ...(await real()), useAuth: () => ({ isAuthenticated: false }) }));

function show(path) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}><SiteProvider site={site}>
        <Routes><Route path="/verify" element={<Verify />} /><Route path="/verify/:number" element={<Verify />} /></Routes>
      </SiteProvider></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('the licence check', () => {
  it('asks for the number, and marks the licence it shows as an example', () => {
    show('/verify');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Check itbefore you run it.');
    expect(screen.getByText('Example · Licence MKR-27-0412')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check It' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('The licence number'), { target: { value: 'mkr-53bf5-1b347' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check It' }));
    return waitFor(() => expect(api.get).toHaveBeenCalledWith('/licences/MKR-53BF5-1B347'));
  });

  it('shows a licence in force: where, until when, who signed, and no names but the brand', async () => {
    answer = { data: LICENCE };
    show('/verify/MKR-53BF5-1B347');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Valid until30 June 2027.'));
    expect(screen.getByText('Coastal Linen may publish this work')).toBeInTheDocument();
    expect(screen.getByText('Instagram, TikTok and Website, including paid adverts')).toBeInTheDocument();
    expect(screen.getByText('1 brand, 2 models and 1 crew member. All 4 have signed.')).toBeInTheDocument();
    expect(screen.getByText('Asked for. 1 said yes.')).toBeInTheDocument();
    expect(screen.getByText('A draft, until the legal review')).toBeInTheDocument();
  });

  it('says plainly when the work may not run on it', async () => {
    for (const [status, heading, panel] of [
      ['unsigned', 'Not signedby everyone yet.', 'Don’t run this work on this licence yet'],
      ['ended', 'Ended on30 June 2027.', 'Don’t run this work on this licence'],
      ['replaced', 'Replaced bya newer version.', 'Ask the brand for the current licence'],
      ['not_started', 'Valid from1 January 2027.', 'Coastal Linen may publish this work from 1 January 2027'],
    ]) {
      answer = { data: { ...LICENCE, status, people: { ...LICENCE.people, signed: status === 'unsigned' ? 1 : 4 } } };
      const { unmount } = show(`/verify/${status}`);
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(heading));
      expect(screen.getByText(panel)).toBeInTheDocument();
      unmount();
    }
  });

  it('says when there is no licence with that number', async () => {
    answer = null;
    show('/verify/MKR-00000-00000');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('No licencewith that number.'));
    expect(screen.getByRole('button', { name: 'Check Again' })).toBeEnabled();
  });

  it('lets anyone report misuse to the job’s owners', async () => {
    answer = { data: LICENCE };
    show('/verify/MKR-53BF5-1B347');
    fireEvent.click(await screen.findByRole('button', { name: 'Report misuse' }));
    expect(screen.getByRole('button', { name: 'Send the Report' })).toBeDisabled();
    expect(screen.getByText('Only the job’s owners see it, so they can answer you. Reports are deleted after a year.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Where you saw it'), { target: { value: 'https://example.com/billboard' } });
    fireEvent.change(screen.getByLabelText('What you noticed (optional)'), { target: { value: 'Example: a billboard' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send the Report' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Thank you. The job’s owners have it'));
    expect(api.post).toHaveBeenCalledWith('/licences/MKR-53BF5-1B347/reports', { where: 'https://example.com/billboard', note: 'Example: a billboard', email: '' });
  });
});
