import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Banknote, CircleDollarSign, Plus, Wallet } from 'lucide-react';
import {
  AdminCard, AdminInput, AdminListPanel, AdminModal, AdminPageHero, AdminPageLayout, AdminSelect, AdminSummaryCards,
  DeleteButton, EmptyState, useAdminAction,
} from '@okjt/dashboard';
import api from '../../services/api';
import { Pill } from '../../components/Parts.jsx';
import { OutlineButton, SaveButton } from '../../components/AdminParts';
import { day, kes, partLabel } from '../../format';

export const METHODS = [
  { value: 'mpesa', label: 'M-Pesa' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
];
const methodLabel = (m) => METHODS.find((x) => x.value === m)?.label || m;

/** How each person's payment stands, as a status tag. */
function Status({ p }) {
  if (p.status === 'paid') return <Pill tone="ok">Paid{p.paid_on ? ` ${day(p.paid_on)}` : ''}</Pill>;
  if (p.status === 'overdue') return <Pill tone="risk">Overdue since {day(p.pay_by)}</Pill>;
  if (p.status === 'part-paid') return <Pill tone="wait">Part paid{p.pay_by ? `, rest due ${day(p.pay_by)}` : ''}</Pill>;
  if (p.status === 'due') return <Pill tone="wait">Due {day(p.pay_by)}</Pill>;
  return <Pill>No date yet</Pill>;
}

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' });

/**
 * Payments: what reaches each person and by when, and the payments the brand
 * made to them directly. Mkreativity records them; it never holds or moves
 * money. Viewers who may not see the fees see the dates and statuses only.
 */
export default function Payments() {
  const { data, isLoading } = useQuery({ queryKey: ['payments'], queryFn: () => api.get('/payments').then((res) => res.data) });
  const people = data?.people || [];
  const [recording, setRecording] = useState(null);
  const [errors, setErrors] = useState({});
  const open = (p) => { setErrors({}); setRecording({ job_person_id: p.id, name: p.name, amount: p.left ?? '', paid_on: today(), method: 'mpesa', reference: '', wht_certificate: '' }); };

  const save = useAdminAction((r) => api.post('/payments', r), {
    success: 'Payment recorded', invalidate: [['payments']], onSuccess: () => setRecording(null), onError: (err) => setErrors(err.response?.data?.errors || {}),
  });
  const remove = useAdminAction((id) => api.delete(`/payments/${id}`), {
    confirm: 'Take this payment off? Do this only if it was recorded by mistake. It stays in the version history.',
    success: 'Payment taken off', invalidate: [['payments']],
  });
  const set = (k) => (e) => setRecording({ ...recording, [k]: e.target.value });
  const err = (k) => errors[k]?.[0];
  const t = data?.totals;

  return (
    <AdminPageLayout
      fill
      hero={<AdminPageHero title="Payments" breadcrumb="Payments" description="What reaches each person and by when, and a record of what the brand has paid them. The brand pays everyone directly: Mkreativity never holds or moves money." />}
      summary={<AdminSummaryCards cards={[
        { label: 'To pay, after tax', value: t ? kes(t.net) : 'Hidden', icon: Wallet },
        { label: 'Paid', value: t ? kes(t.paid) : 'Hidden', icon: Banknote },
        { label: 'Still to pay', value: t ? kes(t.left) : 'Hidden', icon: CircleDollarSign },
        { label: 'Overdue', value: data ? data.overdue : '–', icon: AlertTriangle },
      ]} />}
    >
      {data && !data.sees_fees && (
        <AdminCard className="mb-4">
          <p className="text-sm text-soft">You can see who has been paid and when, but not how much. Ask to see the fees on <Link to="/dashboard/people" className="font-medium text-accent-strong hover:underline">People and fees</Link>.</p>
        </AdminCard>
      )}

      <AdminListPanel>
        {people.length === 0 ? (
          <EmptyState icon={Banknote} loading={isLoading} message="Nobody to pay yet. Add people and their fees on People and fees, with the day they're paid by." />
        ) : (
          <ul className="divide-y divide-line">
            {people.map((p) => (
              <li key={p.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{p.name}</p>
                    <p className="mt-1 text-sm text-soft">{partLabel(p.part)}{p.role ? ` · ${p.role}` : ''}</p>
                    {data.sees_fees && (
                      <p className="mt-1 text-sm text-soft">
                        {kes(p.net_fee)} reaches them{p.tax_amount ? ` (${kes(p.total_fee)} less ${p.tax_percent}% tax)` : ''}{p.pay_by ? ` by ${day(p.pay_by)}` : ''}
                        {p.paid > 0 && p.left > 0 ? `. ${kes(p.left)} still to pay.` : '.'}
                      </p>
                    )}
                    {data.sees_fees && (
                      <p className="mt-1 text-sm text-soft">{p.mpesa ? <>M-Pesa <span className="font-semibold text-ink">{p.mpesa}</span></> : 'No M-Pesa number yet: they give it on their job page.'}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Status p={p} />
                    {data.sees_fees && p.status !== 'paid' && <OutlineButton icon={Plus} onClick={() => open(p)}>Record a payment</OutlineButton>}
                  </div>
                </div>
                {p.payments.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {p.payments.map((pay) => (
                      <li key={pay.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm">
                        <span className="min-w-0 text-soft">
                          {pay.amount != null && <span className="font-semibold text-ink">{kes(pay.amount)} </span>}
                          {methodLabel(pay.method)}, {day(pay.paid_on)}{pay.reference ? ` · ${pay.reference}` : ''}{pay.wht_certificate ? ` · certificate ${pay.wht_certificate}` : ''}
                        </span>
                        {data.sees_fees && <DeleteButton onClick={() => remove.run(pay.id)} />}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </AdminListPanel>

      <AdminModal isOpen={!!recording} onClose={() => setRecording(null)} title={recording ? `A payment to ${recording.name}` : ''}>
        {recording && (
          <form onSubmit={(e) => { e.preventDefault(); save.run({ ...recording, amount: Number(recording.amount) || 0, reference: recording.reference || null, wht_certificate: recording.wht_certificate || null }); }} className="space-y-4">
            <p className="text-sm text-soft">Record a payment the brand made directly. No money moves through Mkreativity.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminInput id="payment-amount" type="number" min="1" step="1" label="Amount paid (KES)" value={recording.amount} onChange={set('amount')} error={err('amount')} required />
              <AdminInput id="payment-paid-on" type="date" label="Paid on" max={today()} value={recording.paid_on} onChange={set('paid_on')} error={err('paid_on')} required />
              <AdminSelect id="payment-method" label="How" value={recording.method} onChange={set('method')} error={err('method')}>
                {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </AdminSelect>
              <AdminInput id="payment-reference" label="Reference (optional)" placeholder="An M-Pesa code" value={recording.reference} onChange={set('reference')} error={err('reference')} />
              <AdminInput id="payment-wht-certificate" label="Withholding tax certificate (optional)" placeholder="The number on KRA’s certificate" value={recording.wht_certificate} onChange={set('wht_certificate')} error={err('wht_certificate')} />
            </div>
            <div className="flex justify-end"><SaveButton pending={save.pending}>Record payment</SaveButton></div>
          </form>
        )}
      </AdminModal>
    </AdminPageLayout>
  );
}
