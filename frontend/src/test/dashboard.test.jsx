import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Brief from '../pages/dashboard/Brief';
import Payments from '../pages/dashboard/Payments';
import People from '../pages/dashboard/People';
import Signing from '../pages/dashboard/Signing';
import { steps } from '../pages/dashboard/Overview';
import { FormDialog } from '../components/AdminParts';
import api from '../services/api';

const person = { id: 1, name: 'Achieng O.', part: 'model', role: null, status: 'due', pay_by: '2027-01-10', paid_on: null, payments: [] };
const signer = { id: 1, name: 'Brian K.', part: 'model', in_version: true, has_email: true, signature: { id: 9, signed_at: '2026-12-18T17:18:00+03:00', ai_copies: null } };
const version = { number: 2, made_at: '2026-12-18T17:00:00+03:00', licence_number: 'MKR-53BF5-1B347', sha256: 'a'.repeat(64) };
let answers;

vi.mock('../services/api', () => ({ default: { get: vi.fn((url) => Promise.resolve({ data: answers[url] ?? [] })), post: vi.fn(() => Promise.resolve({ data: {} })), put: vi.fn(() => Promise.resolve({ data: {} })) } }));
vi.mock('@okjt/dashboard', async (real) => ({ ...(await real()), useAdminAction: (fn) => ({ run: fn, pending: false }) }));

const open = (page) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{page}</MemoryRouter></QueryClientProvider>);

beforeEach(() => { answers = {}; vi.clearAllMocks(); });
afterEach(() => window.history.replaceState(null, '', '/'));

describe('the dashboard', () => {
  it('puts a picked row’s actions on the bar, and nothing in the row', async () => {
    answers['/payments'] = { sees_fees: true, overdue: 0, totals: { net: 23750, left: 23750 }, people: [{ ...person, left: 23750, net_fee: 23750, total_fee: 25000, tax_percent: 5, tax_amount: 1250, paid: 0, mpesa: '0712 345 678' }] };
    open(<Payments />);
    const row = await screen.findByRole('button', { name: 'Achieng O.' });
    expect(screen.queryByRole('button', { name: 'Record a Payment' })).not.toBeInTheDocument();
    fireEvent.click(row);
    expect(await screen.findByRole('button', { name: 'Record a Payment' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'More about Achieng O.' }));
    expect(await screen.findByText('0712 345 678')).toBeInTheDocument();
    expect(screen.getByText('KES 23,750 (KES 25,000 less 5% tax) by 10 January 2027')).toBeInTheDocument();
  });

  it('shows someone without the fees no amounts, and nothing to record', async () => {
    answers['/payments'] = { sees_fees: false, overdue: 0, totals: null, people: [person] };
    open(<Payments />);
    expect(await screen.findByText(/but not how much/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Achieng O.' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More about Achieng O.' }));
    await screen.findByRole('dialog');
    expect(document.body.textContent).not.toMatch(/KES|M-Pesa/);
  });

  it('lets a viewer ask to see the fees from the bar', async () => {
    answers['/people'] = [{ id: 1, name: 'Achieng O.', part: 'model', role: 'Lead', media: ['photo'] }];
    answers['/fee-access'] = { can_see: false, status: null, requests: [] };
    open(<People />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ask to See the Fees' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/fee-access'));
    expect(document.body.textContent).not.toMatch(/KES/);
  });

  it('keeps the brief as one form across its sections', async () => {
    answers['/brief'] = { kind: 'Photo shoot', countries: ['Kenya'], platforms: [] };
    open(<Brief />);
    const kind = await screen.findByDisplayValue('Photo shoot');
    expect(screen.getByRole('button', { name: 'Save the Brief' })).toBeDisabled();
    fireEvent.change(kind, { target: { value: 'Film' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Usage/ })[0]);
    expect(await screen.findByLabelText('Countries')).toHaveValue('Kenya');
    fireEvent.click(screen.getByRole('button', { name: 'Save the Brief' }));
    expect(api.put).toHaveBeenCalledWith('/brief', expect.objectContaining({ kind: 'Film', countries: ['Kenya'] }));
  });

  it('opens the signing section the address asks for, once the licence is here', async () => {
    window.history.replaceState(null, '', '/dashboard/signing?section=version');
    answers['/licence'] = { can_make: true, current: version, versions: [version], people: [signer] };
    open(<Signing />);
    expect(await screen.findByText(/MKR-53BF5-1B347/)).toBeInTheDocument();
  });

  it('offers the proof record only to those who run the job', async () => {
    answers['/licence'] = { can_make: true, current: version, versions: [version], people: [signer] };
    const { unmount } = open(<Signing />);
    fireEvent.click(await screen.findByRole('button', { name: 'Brian K.' }));
    expect(await screen.findByRole('button', { name: 'Open the Proof Record' })).toBeInTheDocument();
    unmount();

    answers['/licence'] = { can_make: false, current: version, versions: [version], people: [signer] };
    open(<Signing />);
    expect(await screen.findByText('Brian K.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Brian K.' })).not.toBeInTheDocument();
  });

  it('opens the part of a form the server turned down, keeping what was typed', async () => {
    const onSubmit = vi.fn();
    const Page = ({ errors }) => (
      <FormDialog open title="Add an Extra" errors={errors} onClose={() => {}} onSubmit={onSubmit} sections={[
        { id: 'one', label: 'The Extra', hint: 'What it is', fields: ['name'], content: <p>First part</p> },
        { id: 'two', label: 'Clearing It', fields: ['proof'], content: <p>Second part</p> },
      ]} />
    );
    const { rerender } = render(<Page errors={{}} />);
    expect(screen.getByText('First part')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalled();
    rerender(<Page errors={{ proof: ['Add the proof.'] }} />);
    expect(await screen.findByText('Second part')).toBeInTheDocument();
    expect(screen.getByText('Something to fix')).toBeInTheDocument();
  });

  it('says what the job still needs', () => {
    const ready = (job) => steps(job).filter(([, , , done]) => done).map(([, label]) => label);
    // Nothing is ready before it has loaded, the extras included.
    expect(ready({ brief: null, extras: null, licence: null })).toEqual([]);
    const job = {
      brief: { purpose: 'Adverts', platforms: ['Instagram'], usage_ends_on: '2027-06-30' }, people: [person], items: [{ id: 1 }],
      extras: { extras: [], counts: { clear: 0, ask: 0, replace: 0 } }, licence: { current: { ...version, out_of_date: false }, people: [signer] },
    };
    expect(ready(job)).toEqual(['Brief and Usage', 'People and Fees', 'Call Sheet', 'Extras', 'Signing']);
    expect(ready({ ...job, licence: { ...job.licence, current: { ...version, out_of_date: true } } })).not.toContain('Signing');
    expect(steps({ ...job, extras: { extras: [{}], counts: { clear: 0, ask: 1, replace: 0 } } })[3].slice(2)).toEqual(['1 extra still open', false]);
  });
});
