import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { dayTime } from '../format';
import { renewalFee, usageLines } from '../licence';
import JobSign from '../pages/JobSign';
import api from '../services/api';

let texts = false;
vi.mock('../services/api', () => ({ default: { post: vi.fn(), get: vi.fn(() => Promise.resolve({ data: { signing: { version: 2, texts } } })) } }));

// Typing and clicking, as a person would (fireEvent: no extra test library).
const user = {
  type: async (el, value) => fireEvent.change(el, { target: { value } }),
  click: async (el) => fireEvent.click(el),
};

const SHA = 'a'.repeat(64);
const work = { platforms: ['Instagram', 'TikTok'], countries: ['Kenya'], usage_starts_on: '2027-01-01', usage_ends_on: '2027-06-30', paid_promotion: true, exclusive: false, renewal_percent: 110 };
const wording = { status: 'placeholder', reference: 'draft-0', text: 'The final licence wording is waiting on a legal review.' };
const model = {
  licence: { job: 'Coastal Linen', version: 2, version_sha256: 'b'.repeat(64) }, wording, work: { ...work, purpose: 'Example: adverts for the summer collection' },
  parties: [{ name: 'Coastal Linen', part: 'brand', role: null }],
  you: { name: 'Achieng O.', part: 'model', role: null, day_rate: 15000, usage_fee: 10000, tax_percent: 5, pay_by: '2027-01-10', media: ['photo', 'name'] },
  extras: [
    { kind: 'music', name: 'Pwani Breeze', detail: null, status: 'clear', chosen_by: { name: null, part: 'crew' }, cleared_at: '2027-01-02T09:00:00+03:00', proof_sha256: 'c'.repeat(64) },
    { kind: 'place', name: 'A private beach house', detail: 'Diani', status: 'clear', chosen_by: { name: 'Coastal Linen', part: 'brand' }, cleared_at: '2027-01-02T09:00:00+03:00', proof_sha256: 'd'.repeat(64) },
  ],
};
const fail = (status, data) => Promise.reject(Object.assign(new Error(String(status)), { response: { status, data } }));

function open() {
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/j/tok/sign']}><Routes><Route path="/j/:token/sign" element={<JobSign />} /></Routes></MemoryRouter></QueryClientProvider>);
}

async function reachDocument(doc = model) {
  api.post.mockImplementation((url) => {
    if (url.endsWith('/sign/code')) return Promise.resolve({ data: { email: 'achieng@example.com' } });
    if (url.endsWith('/sign/open')) return Promise.resolve({ data: { document: doc, document_sha256: SHA, ticket: 'sealed', signed_at: null } });
    return fail(500, {});
  });
  open();
  await user.type(screen.getByLabelText('Your email address'), 'achieng@example.com');
  await user.click(screen.getByRole('button', { name: 'Send Me a Code' }));
  await user.type(await screen.findByLabelText('The code sent to achieng@example.com'), '482916');
  await user.click(screen.getByRole('button', { name: 'Open My Part' }));
  await screen.findByRole('heading', { level: 1, name: 'Coastal Linen.' });
}

describe('what the licence says about the work', () => {
  it('reads as plain sentences', () => {
    expect(usageLines(work)).toEqual([
      'The work may run on Instagram and TikTok, including paid adverts.',
      'In Kenya.',
      'From 1 January 2027 until 30 June 2027. After that it comes down unless it’s renewed.',
      'You may work for other brands.',
      'A month before it ends, everyone on the job is reminded. Renewing pays each person 110% of their whole fee again.',
    ]);
    expect(usageLines({ ...work, renewal_percent: null }).at(-1)).toBe('A month before it ends, everyone on the job is reminded. A renewal is agreed afresh.');
    expect(renewalFee(25000, 110)).toBe(27500);
    expect(renewalFee(10000, null)).toBeNull();
    expect(dayTime('2026-12-18T14:05:00')).toBe('18 December 2026, 14:05');
  });
});

describe('signing from the job link', () => {
  beforeEach(() => { api.post.mockReset(); });

  it('opens your part with a code, shows your fee, and signs', async () => {
    await reachDocument();
    expect(api.post).toHaveBeenCalledWith('/link/tok/sign/open', { email: 'achieng@example.com', code: '482916' });
    expect(screen.getByText('The work may run on Instagram and TikTok, including paid adverts.')).toBeInTheDocument();
    expect(screen.getByText('What it’s for: Example: adverts for the summer collection.')).toBeInTheDocument();
    expect(screen.getByText('What’s recorded: photos of you and your name.')).toBeInTheDocument();
    expect(screen.getByText('No AI copies of your face or voice.')).toBeInTheDocument();
    expect(screen.getByText('KES 15,000')).toBeInTheDocument();
    expect(screen.getByText('Tax deducted (5%)')).toBeInTheDocument();
    expect(screen.getByText('KES 1,250')).toBeInTheDocument();
    expect(screen.getByText('KES 23,750 by 10 January 2027')).toBeInTheDocument();
    expect(screen.getByText('If the brand renews, you’re paid KES 27,500 again (110% of your whole fee).')).toBeInTheDocument();
    expect(screen.getByText('The licence is with Coastal Linen.')).toBeInTheDocument();
    expect(screen.getByText('Chosen by the crew · cleared 2 January 2027')).toBeInTheDocument();
    expect(screen.getByText('Diani · Chosen by Coastal Linen · cleared 2 January 2027')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText(SHA)).toBeInTheDocument();

    // Not ticked: the server's message shows by the box.
    api.post.mockImplementationOnce(() => fail(422, { message: 'Tick the box to say you agree.', errors: { agree: ['Tick the box to say you agree.'] } }));
    await user.click(screen.getByRole('button', { name: 'Sign My Release' }));
    expect(await screen.findByText('Tick the box to say you agree.')).toBeInTheDocument();

    api.post.mockImplementationOnce(() => Promise.resolve({ data: { version: 2, signed_at: '2026-12-18T14:05:00', document_sha256: SHA } }));
    await user.click(screen.getByLabelText('I’ve read this, and I agree to it.'));
    await user.click(screen.getByRole('button', { name: 'Sign My Release' }));
    expect(await screen.findByText('Signed.')).toBeInTheDocument();
    expect(api.post).toHaveBeenLastCalledWith('/link/tok/sign', { ticket: 'sealed', document_sha256: SHA, agree: true });
    expect(screen.getByText(/You signed version 2 on 18 December 2026, 14:05/)).toBeInTheDocument();
  });

  it('asks about AI copies only when the brand does, unticked, and sends your answer', async () => {
    await reachDocument({ ...model, work: { ...model.work, ai_copies_asked: true } });
    expect(screen.getByText('The brand asks to make AI copies of your face or voice. You choose when you sign; it’s no unless you tick yes.')).toBeInTheDocument();
    const box = screen.getByLabelText('Yes, AI copies of my face or voice may be made for this work.');
    expect(box).not.toBeChecked();

    api.post.mockImplementationOnce(() => Promise.resolve({ data: { version: 2, signed_at: '2026-12-18T14:05:00', document_sha256: SHA, ai_copies: true } }));
    await user.click(box);
    await user.click(screen.getByLabelText('I’ve read this, and I agree to it.'));
    await user.click(screen.getByRole('button', { name: 'Sign My Release' }));
    expect(await screen.findByText('You said yes to AI copies of your face or voice.')).toBeInTheDocument();
    expect(api.post).toHaveBeenLastCalledWith('/link/tok/sign', { ticket: 'sealed', document_sha256: SHA, agree: true, ai_copies: true });
  });

  it('tells the brand each person signs their own fee, and asks to start again when the licence changed', async () => {
    await reachDocument({ ...model, you: { name: 'Coastal Linen', part: 'brand', role: null, day_rate: 0, usage_fee: 0, tax_percent: 0, pay_by: null } });
    expect(screen.getByText(/Each person sees and signs their own fee/)).toBeInTheDocument();
    expect(screen.queryByText('Your fee')).not.toBeInTheDocument();
    expect(screen.queryByText(/KES/)).not.toBeInTheDocument();

    api.post.mockImplementationOnce(() => fail(409, { message: 'The licence changed while you were reading. Open your link again to read the new version.' }));
    await user.click(screen.getByLabelText('I’ve read this, and I agree to it.'));
    await user.click(screen.getByRole('button', { name: 'Sign' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The licence changed while you were reading.');
    await user.click(screen.getByRole('button', { name: 'Start Again' }));
    expect(screen.getByLabelText('Your email address')).toBeInTheDocument();
  });
});

describe('getting the code by text', () => {
  beforeEach(() => { api.post.mockReset(); });

  it('isn’t offered until texts are on', async () => {
    texts = false;
    open();
    await screen.findByLabelText('Your email address');
    expect(screen.queryByRole('button', { name: 'Text Me the Code Instead' })).not.toBeInTheDocument();
  });

  it('texts the code, and can fall back to email', async () => {
    texts = true;
    api.post.mockResolvedValue({ data: {} });
    open();
    await user.type(screen.getByLabelText('Your email address'), 'achieng@example.com');
    await user.click(await screen.findByRole('button', { name: 'Text Me the Code Instead' }));
    expect(api.post).toHaveBeenCalledWith('/link/tok/sign/code', { email: 'achieng@example.com', by: 'sms' });
    expect(await screen.findByLabelText('The code we texted you')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'No Text? Email It to Me' }));
    expect(await screen.findByLabelText('The code sent to achieng@example.com')).toBeInTheDocument();
    expect(api.post).toHaveBeenLastCalledWith('/link/tok/sign/code', { email: 'achieng@example.com', by: 'email' });
    texts = false;
  });
});
