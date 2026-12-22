import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Plus, Trash2, Wallet } from 'lucide-react';
import { AdminInput, AdminRecordTable, AdminSelect, EmptyState, useAdminAction, useRowSelection, useSection } from '@okjt/dashboard';
import { Badge } from '@okjt/ui';
import api from '../../services/api';
import { FormDialog, JobPage, Note, TEXT_LINK } from '../../components/AdminParts';
import { day, kes, partLabel } from '../../format';

export const METHODS = [
  { value: 'mpesa', label: 'M-Pesa' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
];
const methodLabel = (m) => METHODS.find((x) => x.value === m)?.label || m;

/** How each person's payment stands: the badge, and the date that goes with it. */
const STANDING = {
  paid: { tone: 'ok', label: 'Paid', when: (p) => p.paid_on },
  overdue: { tone: 'risk', label: 'Overdue', when: (p) => p.pay_by },
  'part-paid': { tone: 'wait', label: 'Part paid', when: (p) => p.pay_by },
  due: { tone: 'wait', label: 'Due', when: (p) => p.pay_by },
};
const standing = (p) => STANDING[p.status] || { tone: 'neutral', label: 'No date yet', when: () => null };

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
  const sees = !!data?.sees_fees;
  const payments = people.flatMap((p) => p.payments.map((pay) => ({ ...pay, name: p.name })));

  const [section, setSection] = useSection(['people', 'made']);
  const person = useRowSelection(section === 'people' ? people : [], (p) => ({
    label: p.name,
    actions: [{ id: 'record', label: 'Record a Payment', icon: Plus, variant: 'secondary', hidden: p.status === 'paid', onClick: () => open(p) }],
  }));
  const made = useRowSelection(section === 'made' ? payments : [], (pay) => ({
    label: `${pay.name}, ${kes(pay.amount)}`,
    actions: [{ id: 'remove', label: 'Take Off', icon: Trash2, variant: 'danger', onClick: () => remove.run(pay.id) }],
  }));

  return (
    <JobPage
      title="Payments"
      description="The brand pays everyone directly: Mkreativity never holds or moves money."
      stats={[
        { label: 'To Pay, After Tax', value: t ? kes(t.net) : 'Hidden' },
        { label: 'Still to Pay', value: t ? kes(t.left) : 'Hidden' },
        { label: 'Overdue', value: data ? data.overdue : '–' },
      ]}
      selection={sees ? person.selection || made.selection : null}
      onSection={setSection}
      sections={[
        {
          id: 'people', label: 'Who’s Paid', icon: Wallet, count: people.length, flush: true, description: sees ? 'What reaches each person and by when. Pick someone to record a payment.' : 'Who has been paid, and when.',
          render: () => (<>
            {data && !sees && <Note>You can see who has been paid and when, but not how much. Ask to see the fees on <Link to="/dashboard/people" className={TEXT_LINK}>People and Fees</Link>.</Note>}
            <AdminRecordTable label="Who’s paid" rows={people} detailTitle={(p) => p.name} {...(sees ? person.table : {})}
              columns={[
                { id: 'name', label: 'Name', primary: true },
                { id: 'status', label: 'Status', width: '9rem', phone: true, render: (p) => <Badge tone={standing(p).tone}>{standing(p).label}</Badge> },
                { id: 'when', label: 'Date', width: '10rem', render: (p) => standing(p).when(p) && day(standing(p).when(p)) },
                ...(sees ? [
                  { id: 'left', label: 'Still to Pay', width: '9rem', align: 'right', render: (p) => kes(p.left) },
                  { id: 'net', label: 'Reaches Them', detailOnly: true, render: (p) => `${kes(p.net_fee)}${p.tax_amount ? ` (${kes(p.total_fee)} less ${p.tax_percent}% tax)` : ''}${p.pay_by ? ` by ${day(p.pay_by)}` : ''}` },
                  { id: 'paid', label: 'Paid So Far', detailOnly: true, render: (p) => kes(p.paid) },
                  { id: 'mpesa', label: 'M-Pesa', detailOnly: true, render: (p) => p.mpesa || 'No number yet: they give it on their job page.' },
                ] : []),
                { id: 'part', label: 'Part', detailOnly: true, render: (p) => `${partLabel(p.part)}${p.role ? ` · ${p.role}` : ''}` },
              ]}
              empty={<EmptyState icon={Banknote} loading={isLoading} message="Nobody to pay yet. Add people and their fees on People and Fees, with the day they’re paid by." />} />
          </>),
        },
        {
          id: 'made', label: 'Payments Made', icon: Banknote, count: payments.length, flush: true, description: 'What the brand paid people directly, as recorded here.',
          render: () => (
            <AdminRecordTable label="Payments made" rows={payments} detailTitle={(pay) => pay.name} {...(sees ? made.table : {})}
              columns={[
                { id: 'name', label: 'To', primary: true },
                ...(sees ? [{ id: 'amount', label: 'Amount', width: '9rem', align: 'right', phone: true, render: (pay) => kes(pay.amount) }] : []),
                { id: 'paid_on', label: 'Paid On', width: '10rem', render: (pay) => day(pay.paid_on) },
                { id: 'method', label: 'How', width: '8.5rem', render: (pay) => methodLabel(pay.method) },
                { id: 'reference', label: 'Reference', detailOnly: true },
                { id: 'wht_certificate', label: 'Withholding Tax Certificate', detailOnly: true },
              ]}
              empty={<EmptyState icon={Banknote} loading={isLoading} message="No payments recorded yet. When the brand has paid someone, pick them under Who’s Paid and record it." />} />
          ),
        },
      ]}
    >
      <FormDialog open={!!recording} onClose={() => setRecording(null)} title={recording ? `A Payment to ${recording.name}` : ''} errors={errors} pending={save.pending} submitLabel="Record Payment"
        subtitle="Record a payment the brand made directly. No money moves through Mkreativity."
        onSubmit={() => save.run({ ...recording, amount: Number(recording.amount) || 0, reference: recording.reference || null, wht_certificate: recording.wht_certificate || null })}
        sections={!recording ? [] : [
          {
            id: 'payment', label: 'The Payment', hint: 'How much, when and how', fields: ['amount', 'paid_on', 'method'],
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <AdminInput id="payment-amount" type="number" min="1" step="1" label="Amount paid (KES)" value={recording.amount} onChange={set('amount')} error={err('amount')} required />
                <AdminInput id="payment-paid-on" type="date" label="Paid on" max={today()} value={recording.paid_on} onChange={set('paid_on')} error={err('paid_on')} required />
                <AdminSelect id="payment-method" label="How" value={recording.method} onChange={set('method')} error={err('method')}>
                  {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </AdminSelect>
              </div>
            ),
          },
          {
            id: 'papers', label: 'Reference and Tax', hint: 'Both optional', fields: ['reference', 'wht_certificate'],
            content: (<>
              <AdminInput id="payment-reference" label="Reference (optional)" placeholder="An M-Pesa code" value={recording.reference} onChange={set('reference')} error={err('reference')} />
              <AdminInput id="payment-wht-certificate" label="Withholding tax certificate (optional)" placeholder="The number on KRA’s certificate" value={recording.wht_certificate} onChange={set('wht_certificate')} error={err('wht_certificate')} />
              <p className="text-sm text-soft">The certificate number goes on their earnings statement, so they can match the tax on iTax.</p>
            </>),
          },
        ]} />
    </JobPage>
  );
}
