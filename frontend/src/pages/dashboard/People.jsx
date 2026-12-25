import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Check, Eye, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { AdminInput, AdminRecordTable, AdminSelect, EmptyState, useAdminAction, useFilteredItems, useRowSelection, useSearch, useSection } from '@okjt/dashboard';
import { Badge } from '@okjt/ui';
import api from '../../services/api';
import { CheckboxGroup, FormDialog, JobPage, Note, usePickedRow } from '../../components/AdminParts';
import { MEDIA, releaseSummary } from '../../licence';
import { useFeeAccess } from '../../feeAccess';
import { PARTS, day, kes, partLabel, taxOn } from '../../format';

// New people start at 5% tax, the rate the prototype shows (Kevin, 18 December 2026); the owner can change it.
const NEW = { name: '', part: 'model', role: '', email: '', phone: '', day_rate: 0, usage_fee: 0, tax_percent: 5, pay_by: '', media: [] };

/**
 * The people on the job: their part (brand, agency, model, creator, crew) and
 * their fee, with the day rate and the usage fee always shown apart, and
 * what is recorded of them for their release.
 */
export default function People() {
  const { data: people = [], isLoading } = useQuery({ queryKey: ['people'], queryFn: () => api.get('/people').then((res) => res.data) });
  const { data: access } = useFeeAccess();
  const seesFees = !!access?.can_see;
  const { searchQuery } = useSearch();
  const shown = useFilteredItems(people, searchQuery);
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  // People you know: those on your other jobs, to add without typing their details again.
  const adding = !!editing && !editing.id;
  const { data: known = [] } = useQuery({ queryKey: ['people-known'], queryFn: () => api.get('/people/known').then((res) => res.data), enabled: adding });
  const pick = (key) => {
    const k = known.find((p) => p.key === key);
    setEditing(k ? { ...NEW, ...editing, name: k.name, part: k.part, role: k.role || '', email: k.email || '', phone: k.phone || '', known: key } : { ...NEW, known: '' });
  };
  const open = (p) => { setErrors({}); setEditing(p); };

  const save = useAdminAction(
    (p) => (p.id ? api.put(`/people/${p.id}`, p) : api.post('/people', p)),
    { success: 'Saved', invalidate: [['people'], ['people-known']], onSuccess: () => setEditing(null), onError: (err) => setErrors(err.response?.data?.errors || {}) },
  );
  const remove = useAdminAction((id) => api.delete(`/people/${id}`), {
    confirm: 'Take this person off the job?', success: 'Removed from the job', invalidate: [['people'], ['people-known']],
  });
  // Viewers ask (useAdminAction is for people who may change things, so not this).
  const queryClient = useQueryClient();
  const ask = useMutation({
    mutationFn: () => api.post('/fee-access'),
    onSuccess: () => { toast.success('Asked. You’ll see the fees once the job’s owner allows it.'); queryClient.invalidateQueries({ queryKey: ['fee-access'] }); },
    onError: (err) => toast.error(err.response?.data?.message || 'That didn’t go through. Try again in a moment.'),
  });
  const decide = useAdminAction(({ id, status }) => api.patch(`/fee-access/${id}`, { status }), {
    role: 'owner', success: 'Saved', invalidate: [['fee-access']],
  });
  const set = (k) => (e) => setEditing({ ...editing, [k]: e.target.value });
  const err = (k) => errors[k]?.[0];
  const sum = (k) => people.reduce((n, p) => n + (p[k] || 0), 0);

  const requests = access?.requests || [];
  const [section, setSection] = useSection(['people', ...(requests.length ? ['requests'] : [])]);
  const person = usePickedRow(section === 'people' ? shown : [], (p) => ({
    label: p.name,
    actions: [
      { id: 'edit', label: 'Edit', icon: Pencil, variant: 'secondary', onClick: () => open(p) },
      { id: 'remove', label: 'Take Off the Job', icon: Trash2, variant: 'danger', onClick: () => remove.run(p.id) },
    ],
  }));
  const request = useRowSelection(section === 'requests' ? requests : [], (r) => ({
    label: r.user?.name || 'Someone',
    actions: [
      { id: 'allow', label: 'Allow', icon: Check, variant: 'secondary', hidden: r.status === 'approved', disabled: decide.pending, onClick: () => decide.run({ id: r.id, status: 'approved' }) },
      { id: 'decline', label: r.status === 'approved' ? 'Take Back' : 'Decline', icon: X, hidden: r.status === 'declined', disabled: decide.pending, onClick: () => decide.run({ id: r.id, status: 'declined' }) },
    ],
  }));
  const money = (id, label) => ({ id, label, width: '8.5rem', align: 'right', render: (p) => kes(p[id]) });

  return (
    <JobPage
      title="People and Fees"
      description="Everyone on the job, their part and what they’re paid."
      stats={[
        { label: 'People', value: people.length },
        { label: 'Day Rates', value: seesFees ? kes(sum('day_rate')) : 'Hidden' },
        { label: 'Usage Fees', value: seesFees ? kes(sum('usage_fee')) : 'Hidden' },
      ]}
      search={section === 'people' ? 'Search people' : undefined}
      actions={[
        { id: 'add-person', label: 'Add Someone', icon: Plus, variant: 'secondary', onClick: () => open({ ...NEW }) },
        // Asking changes nothing on the job, so viewers have it on their bar.
        { id: 'ask-fees', label: 'Ask to See the Fees', icon: Eye, variant: 'secondary', readOnly: true, hidden: !access || seesFees || access.status === 'pending', disabled: ask.isPending, onClick: () => ask.mutate() },
      ]}
      selection={person.selection || request.selection}
      onSection={setSection}
      sections={[
        {
          id: 'people', label: 'On the Job', icon: Users, count: people.length, flush: true, description: 'The day rate and the usage fee are always shown apart.',
          render: () => (<>
            {access && !seesFees && (
              <Note>
                {access.status === 'pending'
                  ? 'You’ve asked to see the fees. The job’s owner will decide.'
                  : access.status === 'declined'
                    ? 'The job’s owner hasn’t allowed you to see the fees. You can ask again.'
                    : 'Fees are shown to the people the job’s owner allows. Ask, and they’ll decide.'}
              </Note>
            )}
            <AdminRecordTable label="People on the job" rows={shown} detailTitle={(p) => p.name} {...person.table}
              columns={[
                { id: 'name', label: 'Name', primary: true },
                { id: 'part', label: 'Part', width: '7rem', phone: true, render: (p) => partLabel(p.part) },
                ...(seesFees ? [money('day_rate', 'Day Rate'), money('usage_fee', 'Usage Fee')] : [{ id: 'role', label: 'What They Do', width: '12rem' }]),
                ...(seesFees ? [
                  { id: 'role', label: 'What They Do', detailOnly: true },
                  { id: 'renewal_fees', label: 'Renewals', detailOnly: true, render: (p) => p.renewal_fees > 0 && kes(p.renewal_fees) },
                  { id: 'tax_percent', label: 'Tax', detailOnly: true, render: (p) => p.tax_percent > 0 && `${p.tax_percent}%` },
                ] : []),
                { id: 'pay_by', label: 'Paid By', detailOnly: true, render: (p) => p.pay_by && day(p.pay_by) },
                { id: 'email', label: 'Email', detailOnly: true },
                { id: 'phone', label: 'Phone', detailOnly: true },
                { id: 'media', label: 'What’s Recorded', detailOnly: true, render: (p) => releaseSummary(p) },
              ]}
              empty={<EmptyState icon={Users} loading={isLoading} searchQuery={searchQuery} message="Nobody on the job yet." />} />
          </>),
        },
        ...(requests.length ? [{
          id: 'requests', label: 'Asking to See the Fees', icon: Eye, badge: requests.filter((r) => r.status === 'pending').length, flush: true,
          description: 'People who can only view this job see the fees once you allow it. You can take it back at any time.',
          render: () => (
            <AdminRecordTable label="Asking to see the fees" rows={requests} details={false} {...request.table}
              columns={[
                { id: 'user', label: 'Name', primary: true, render: (r) => r.user?.name },
                { id: 'status', label: 'Status', width: '12rem', phone: true, render: (r) => <Badge tone={r.status === 'pending' ? 'wait' : r.status === 'approved' ? 'ok' : 'neutral'}>{r.status === 'pending' ? 'Asked' : r.status === 'approved' ? 'Can see them' : 'Not allowed'}</Badge> },
              ]} />
          ),
        }] : []),
      ]}
    >
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? editing.name : 'Add Someone to the Job'} errors={errors} pending={save.pending}
        onSubmit={() => save.run({ ...editing, known: undefined, day_rate: Number(editing.day_rate) || 0, usage_fee: Number(editing.usage_fee) || 0, tax_percent: editing.tax_percent === '' ? 0 : editing.tax_percent, pay_by: editing.pay_by || null })}
        sections={!editing ? [] : [
          {
            id: 'who', label: 'Who They Are', hint: 'Name, part and contact', fields: ['name', 'part', 'role', 'email', 'phone'],
            content: (<>
              {adding && known.length > 0 && (
                <AdminSelect id="person-known" label="Someone you’ve worked with (optional)" value={editing.known || ''} onChange={(e) => pick(e.target.value)}>
                  <option value="">Someone new</option>
                  {known.map((k) => <option key={k.key} value={k.key}>{k.name} · {partLabel(k.part)}{k.last_job ? ` · ${k.last_job}` : ''}</option>)}
                </AdminSelect>
              )}
              <AdminInput id="person-name" label="Name" value={editing.name} onChange={set('name')} error={err('name')} required />
              <div className="grid gap-4 sm:grid-cols-2">
                <AdminSelect id="person-part" label="Their part" value={editing.part} onChange={set('part')} error={err('part')}>
                  {PARTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </AdminSelect>
                <AdminInput id="person-role" label="What they do (optional)" placeholder="Photographer" value={editing.role || ''} onChange={set('role')} error={err('role')} />
                <AdminInput id="person-email" type="email" label="Email" value={editing.email || ''} onChange={set('email')} error={err('email')} />
                <AdminInput id="person-phone" type="tel" label="Phone" placeholder="0712 345 678" value={editing.phone || ''} onChange={set('phone')} error={err('phone')} />
              </div>
            </>),
          },
          {
            id: 'fee', label: seesFees ? 'Fee and Pay Day' : 'Pay Day', hint: seesFees ? 'What they’re paid, and by when' : 'When they’re paid by', fields: ['day_rate', 'usage_fee', 'tax_percent', 'pay_by'],
            content: (<>
              <div className="grid gap-4 sm:grid-cols-2">
                {seesFees && <>
                  <AdminInput id="person-day-rate" type="number" min="0" step="1" label="Day rate (KES)" value={editing.day_rate} onChange={set('day_rate')} error={err('day_rate')} />
                  <AdminInput id="person-usage-fee" type="number" min="0" step="1" label="Usage fee (KES)" value={editing.usage_fee} onChange={set('usage_fee')} error={err('usage_fee')} />
                  <AdminInput id="person-tax" type="number" min="0" max="50" step="1" label="Tax the brand deducts (%)" placeholder="0" value={editing.tax_percent ?? 0} onChange={set('tax_percent')} error={err('tax_percent')} />
                </>}
                <AdminInput id="person-pay-by" type="date" label="Paid by (optional)" value={editing.pay_by || ''} onChange={set('pay_by')} error={err('pay_by')} />
              </div>
              {seesFees && (() => {
                const total = (Number(editing.day_rate) || 0) + (Number(editing.usage_fee) || 0);
                const tax = taxOn(total, editing.tax_percent);
                return <p className="text-sm text-soft">Fee in total: <span className="font-semibold text-ink">{kes(total)}</span>{tax > 0 && <>, less {kes(tax)} tax: <span className="font-semibold text-ink">{kes(total - tax)}</span> reaches them</>}. The brand pays them directly; Mkreativity never holds the money.</p>;
              })()}
            </>),
          },
          {
            id: 'release', label: 'What’s Recorded', hint: 'For their release', fields: ['media'],
            content: (<>
              <CheckboxGroup legend="What’s recorded of them" options={MEDIA} value={editing.media || []} onChange={(media) => setEditing({ ...editing, media })} />
              {err('media') && <p role="alert" className="text-sm text-[color:var(--okjt-badge-risk)]">{err('media')}</p>}
              <p className="text-sm text-soft">Their release names what it’s for, what’s recorded of them, where it runs and for how long. Models and creators need at least one before anyone signs.</p>
            </>),
          },
        ]} />
    </JobPage>
  );
}
