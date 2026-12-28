import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { tasksOverLimit } from '@okjt/companion';
import { kenyan, paymentTag, workLead, workRows, workTag } from '../work';
import Work from '../pages/Work';
import WorkJob from '../pages/WorkJob';
import ShootDay, { shootTasks } from '../pages/ShootDay';

const CARD = { slug: 'coastal-linen', name: 'Coastal Linen', kind: 'Photo shoot', location: 'Diani', shoot_on: '2027-01-03', shoot_in: 5, starts_on: '2027-01-01', ends_on: '2027-06-30', days_left: 170, version: 2, role: null, signed: null, extras_open: 0,
  you: { name: 'Achieng O.', part: 'model', role: null, signed_at: '2026-12-20T10:00:00+03:00', to_sign: false } };
const JOB = {
  ...CARD, brief: 'The summer lookbook.',
  work: { platforms: ['Instagram', 'TikTok'], countries: ['Kenya'], usage_starts_on: '2027-01-01', usage_ends_on: '2027-06-30', paid_promotion: true, exclusive: false, renewal_percent: 110 },
  extras: [{ kind: 'place', name: 'A private beach house', status: 'clear' }],
  renewal: { ends_on: '2027-06-30', remind_on: '2027-05-31', reminded_at: null, percent: 110 },
  call_sheet: [{ starts_at: '2027-01-03T07:30', ends_at: '2027-01-03T08:30', title: 'Hair and make-up', location: 'Villa 2', notes: 'Come with clean hair.' }],
  link: 'tok',
  contact: { name: 'Nia W.', part: 'crew', role: 'Photographer', phone: '07** *** 902' },
  you: { ...CARD.you, day_rate: 15000, usage_fee: 10000, tax_percent: 5, tax_amount: 1250, net_fee: 23750, pay_by: '2027-01-10', paid: 10000, payment: 'part-paid', renewal_fee: 27500, mpesa: null },
};
const LIST = { first_name: 'Achieng', can_start: false, stats: { earned_this_year: 10000, active: 1, renewals_due: 0, to_sign: 1 }, jobs: [{ ...CARD, you: { ...CARD.you, signed_at: null, to_sign: true } }] };

vi.mock('../services/api', () => ({ default: { get: vi.fn((url) => Promise.resolve({ data: url === '/work' ? { ...LIST } : JOB })), put: vi.fn((url, body) => Promise.resolve({ data: url.includes('whatsapp') ? { number: body.number } : url.includes('kra-pin') ? { kra_pin: 'A123456789B' } : { mpesa: '0722 000 111' }, message: 'Saved.' })) } }));
import api from '../services/api';
vi.mock('@okjt/dashboard', async (real) => ({ ...(await real()), useAuth: () => ({ user: { name: 'Achieng O.' }, logout: () => {} }) }));

function open(path, route, page) {
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={page} /></Routes></MemoryRouter></QueryClientProvider>);
}

describe('how your work reads', () => {
  it('tags each job with the most pressing thing', () => {
    expect(workTag({ ...CARD, you: { to_sign: true } })).toEqual(['wait', 'Your signature']);
    expect(workTag({ ...CARD, shoot_in: 1 })).toEqual(['info', 'Shoot tomorrow']);
    expect(workTag({ ...CARD, days_left: 14 })).toEqual(['wait', 'Ends in 14 days']);
    expect(workTag({ ...CARD, days_left: -2 })).toEqual(['info', 'Licence ended']);
    expect(workTag({ ...CARD, you: null, role: 'owner', signed: { count: 2, of: 3 } })).toEqual(['wait', '2 of 3 signed']);
    expect(workTag({ ...CARD, version: null, extras_open: 1 })).toEqual(['wait', 'Extras to clear']);
    expect(workTag(CARD)).toEqual(['ok', 'Signed']);
  });

  it('says what, where, until when and your part', () => {
    expect(workRows(CARD)).toEqual([['Where', 'Diani'], ['Shoot day', '3 January 2027'], ['Licence', 'Version 2, until 30 June 2027'], ['Signed', 'You signed on 20 December 2026'], ['Your part', 'You’re the model']]);
    expect(workRows({ ...CARD, version: null, you: null, role: 'owner', shoot_on: null })).toEqual([['Where', 'Diani'], ['Licence', 'Not ready to sign yet'], ['Your part', 'You own it']]);
    expect(workLead({ to_sign: 1, renewals_due: 2 }, [CARD, CARD, CARD])).toBe('Three jobs on the go. One is waiting for your signature, and two licences end within a month.');
    expect(workLead({}, [])).toBe('Jobs you run, and jobs you sign from a link, show up here.');
    expect(paymentTag({ payment: 'overdue', pay_by: '2027-01-04' })).toEqual(['risk', 'Overdue since 4 January 2027']);
    expect(kenyan('2027-01-03T07:30').toISOString()).toBe('2027-01-03T04:30:00.000Z');
  });
});

describe('the signed-in pages', () => {
  it('lists your jobs on one side, with the chosen one on the other', async () => {
    open('/jobs', '/jobs', <Work />);
    await screen.findByText('KES 10,000');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Karibu, Achieng.');
    expect(screen.getByText('One job on the go. One is waiting for your signature.')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Coastal Linen/ })).toHaveAttribute('aria-selected', 'true');
    const card = within(screen.getByRole('tabpanel'));
    expect(card.getByText('Your Signature')).toBeInTheDocument();
    expect(card.getByText('Version 2, until 30 June 2027')).toBeInTheDocument();
    expect(card.queryByRole('button', { name: 'Open the Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start a Job' })).not.toBeInTheDocument();

    // Your earnings, in a dialog: the statement, and your KRA PIN beside it.
    fireEvent.click(screen.getByRole('button', { name: 'Your Earnings' }));
    expect(await screen.findByLabelText('Which year?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Your KRA PIN' }));
    fireEvent.change(await screen.findByLabelText('Your KRA PIN (optional)'), { target: { value: 'A123456789B' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save It' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/work/kra-pin', { kra_pin: 'A123456789B' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  });

  it('offers reminders on WhatsApp only once they are open, with your own number and your yes', async () => {
    const { unmount } = open('/jobs', '/jobs', <Work />);
    await screen.findByText('KES 10,000');
    expect(screen.queryByRole('button', { name: 'WhatsApp Reminders' })).not.toBeInTheDocument();
    unmount();

    LIST.whatsapp = { ready: true, number: null };
    open('/jobs', '/jobs', <Work />);
    fireEvent.click(await screen.findByRole('button', { name: 'WhatsApp Reminders' }));
    fireEvent.change(await screen.findByLabelText('Your WhatsApp number'), { target: { value: '0722 000 111' } });
    expect(screen.getByRole('button', { name: 'Save It' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Turn Them Off' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    LIST.whatsapp = { ready: true, number: '0722 000 111' };
    fireEvent.click(screen.getByRole('button', { name: 'Save It' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/work/whatsapp', { number: '0722 000 111', agree: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Turn Them Off' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/work/whatsapp', { number: null }));
    delete LIST.whatsapp;
  });

  it('opens the chosen job', async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/jobs']}><Routes><Route path="/jobs" element={<Work />} /><Route path="/jobs/:slug" element={<p>The job</p>} /></Routes></MemoryRouter></QueryClientProvider>);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Open the Job' }))[0]);
    expect(await screen.findByText('The job')).toBeInTheDocument();
  });

  it('shows someone in the job their own part and fee', async () => {
    open('/jobs/coastal-linen', '/jobs/:slug', <WorkJob />);
    expect(await screen.findByRole('tab', { name: /What It Allows/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Coastal Linen.');
    const part = (name) => fireEvent.click(screen.getByRole('tab', { name }));
    part(/Renew Usage Licence/);
    expect(await screen.findByText(/Renewal at 110%: KES 27,500 to you\./)).toBeInTheDocument();
    // The renewal reminder, 31 May: the day alone is the big number, so it stays on one line on a phone.
    expect(screen.getByText('May reminder').previousSibling).toHaveTextContent(/^31$/);
    part(/The People/);
    expect(await screen.findByText('You signed version 2 on 20 December 2026.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Open Shoot Day' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Open the Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Payments/ })).not.toBeInTheDocument();
  });

  it('opens your fee from the shoot day’s link, with your M-Pesa number to give', async () => {
    open('/jobs/coastal-linen#mpesa', '/jobs/:slug', <WorkJob />);
    expect(await screen.findByText('KES 23,750 by 10 January 2027')).toBeInTheDocument();
    expect(screen.getByText('Part Paid, Rest by 10 January 2027')).toBeInTheDocument();
    // Yours to give, for the brand to pay you directly.
    fireEvent.change(screen.getByLabelText('Your M-Pesa number'), { target: { value: '+254 722 000 111' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save It' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/work/coastal-linen/mpesa', { number: '+254 722 000 111' }));
    await waitFor(() => expect(screen.getByLabelText('Your M-Pesa number')).toHaveValue('0722 000 111'));
  });

  it('runs the shoot day from the call sheet, with tasks a few steps away', async () => {
    open('/jobs/coastal-linen/day', '/jobs/:slug/day', <ShootDay />);
    expect(await screen.findByText('Hair and make-up')).toBeInTheDocument();
    expect(screen.getByText(/^07:30.* · Villa 2$/)).toBeInTheDocument();
    expect(screen.getByText('Come with clean hair.')).toBeInTheDocument();
    expect(screen.getByText('Get paid')).toBeInTheDocument();
    expect(screen.getByText('Confirm your M-Pesa number')).toBeInTheDocument();
    expect(screen.getByText(/Contact on set: Nia W\., photographer,/)).toBeInTheDocument();
    expect(screen.getByText('07** *** 902')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /902/ })).not.toBeInTheDocument();
    api.post = vi.fn(() => Promise.resolve({ data: { phone: '0712 345 902' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Show the number' }));
    expect(await screen.findByRole('link', { name: '0712 345 902' })).toHaveAttribute('href', 'tel:0712345902');
    expect(api.post).toHaveBeenCalledWith('/work/coastal-linen/contact');

    const team = { ...JOB, you: null, role: 'owner', signed: { count: 1, of: 3 }, extras: [{ kind: 'music', name: 'Pwani Breeze', status: 'ask' }], team: { sees_fees: true, people: [] } };
    const toSign = { ...JOB, you: { ...JOB.you, signed_at: null, to_sign: true } };
    for (const job of [JOB, team, toSign]) expect(tasksOverLimit(shootTasks(job))).toEqual([]);
    expect(shootTasks(toSign).find((t) => t.id === 'sign')).toMatchObject({ done: false, href: '/j/tok/sign' });
    expect(shootTasks(JOB).find((t) => t.id === 'mpesa')).toMatchObject({ done: false, steps: 1, href: '/jobs/coastal-linen#mpesa', description: 'The brand pays you directly' });
    expect(shootTasks({ ...JOB, you: { ...JOB.you, mpesa: '0722 000 111' } }).find((t) => t.id === 'mpesa')).toMatchObject({ done: true, description: 'The brand pays you on 0722 000 111' });
    expect(shootTasks(team).map((t) => [t.label, t.done, t.description])).toEqual([['Everyone signs', false, '1 of 3 have signed version 2'], ['Clear the extras', false, 'Each one needs its proof']]);
  });
});
