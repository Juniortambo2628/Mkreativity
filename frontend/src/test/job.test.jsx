import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { day, kes, list, taxOn, time } from '../format';
import JobLink from '../pages/JobLink';

const JOB = {
  name: 'Coastal Linen',
  brief: { kind: 'Photo shoot', shoot_on: '2027-01-03', location: 'Diani', brief: 'The summer lookbook.', platforms: ['Instagram', 'TikTok'], countries: ['Kenya'], usage_starts_on: '2027-01-01', usage_ends_on: '2027-06-30', paid_promotion: true, exclusive: false },
  call_sheet: [{ starts_at: '2027-01-03T07:30', ends_at: '2027-01-03T08:30', title: 'Hair and make-up', location: 'Villa 2', notes: null }],
  people: { brand: 1, agency: 0, model: 2, creator: 0, crew: 1 },
  extras: [{ kind: 'place', name: 'A private beach house', status: 'clear' }],
  signing: { version: 2 },
};
vi.mock('../services/api', () => ({
  default: { get: vi.fn((url) => (url.endsWith('/good') ? Promise.resolve({ data: JOB }) : url.endsWith('/unsigned') ? Promise.resolve({ data: { ...JOB, signing: { version: null } } }) : Promise.reject(new Error('404')))) },
}));

function open(token) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/j/${token}`]}><Routes><Route path="/j/:token" element={<JobLink />} /></Routes></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('how money and dates read', () => {
  it('writes shillings, days and times the Kenyan way', () => {
    expect(kes(15000)).toBe('KES 15,000');
    expect(kes(null)).toBe('KES 0');
    expect(taxOn(25000, 5)).toBe(1250);
    expect(taxOn(15010, 5)).toBe(751); // to the nearest shilling, as the server works it out
    expect(taxOn(25000, '')).toBe(0);
    expect(day('2027-06-30')).toBe('30 June 2027');
    expect(time('2027-01-03T07:30')).toBe('07:30');
    expect(list(['Instagram', 'TikTok', 'Website'])).toBe('Instagram, TikTok and Website');
    expect(list(['Kenya'])).toBe('Kenya');
  });
});

describe('the job link', () => {
  it('shows the plan and who is on the job, in plain words', async () => {
    open('good');
    expect(await screen.findByRole('heading', { level: 1, name: 'Coastal Linen.' })).toBeInTheDocument();
    expect(screen.getByText('Photo shoot · 3 January 2027 · Diani')).toBeInTheDocument();
    expect(screen.getByText('Instagram and TikTok. Paid promotion allowed.')).toBeInTheDocument();
    expect(screen.getByText('From 1 January 2027 until 30 June 2027')).toBeInTheDocument();
    expect(screen.getByText('07:30–08:30')).toBeInTheDocument();
    expect(screen.getByText(/1 brand, 2 models and 1 crew member\./)).toBeInTheDocument();
    expect(screen.getByText('A private beach house')).toBeInTheDocument();
    expect(screen.getByText('Clear')).toBeInTheDocument();
    expect(screen.queryByText(/KES/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open my part and sign' })).toHaveAttribute('href', '/j/good/sign');
  });

  it('says when there is nothing to sign yet', async () => {
    open('unsigned');
    expect(await screen.findByText(/The licence isn’t ready to sign yet/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open my part and sign' })).not.toBeInTheDocument();
  });

  it('says plainly when a link no longer opens a job', async () => {
    open('old');
    expect(await screen.findByRole('heading', { level: 1, name: 'This link doesn’t open a job.' })).toBeInTheDocument();
    expect(screen.getByText(/Ask whoever sent it/)).toBeInTheDocument();
  });
});
