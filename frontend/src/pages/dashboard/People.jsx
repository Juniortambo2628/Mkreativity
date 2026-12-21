import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Check, Eye, EyeOff, Plus, Users, X } from 'lucide-react';
import {
  AdminCard, AdminInput, AdminListPanel, AdminModal, AdminPageHero, AdminPageLayout, AdminSectionCard, AdminSelect, AdminSummaryCards,
  DeleteButton, EmptyState, useAdminAction, useFilteredItems, useSearch,
} from '@okjt/dashboard';
import api from '../../services/api';
import { CheckboxGroup, OutlineButton, QuietButton, SaveButton } from '../../components/AdminParts';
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

  return (
    <AdminPageLayout
      fill
      hero={<AdminPageHero title="People and fees" breadcrumb="People and fees" description="Everyone on the job, their part and what they're paid. The day rate and the usage fee are always shown apart." />}
      summary={<AdminSummaryCards cards={[
        { label: 'People', value: people.length, icon: Users },
        { label: 'Day rates', value: seesFees ? kes(sum('day_rate')) : 'Hidden', icon: seesFees ? undefined : EyeOff },
        { label: 'Usage fees', value: seesFees ? kes(sum('usage_fee')) : 'Hidden', icon: seesFees ? undefined : EyeOff },
      ]} />}
      search="Search people"
      actions={[{ id: 'add-person', label: 'Add someone', icon: Plus, onClick: () => open({ ...NEW }) }]}
    >
      {access && !seesFees && (
        <AdminCard className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-soft">
              {access.status === 'pending'
                ? 'You’ve asked to see the fees. The job’s owner will decide.'
                : access.status === 'declined'
                  ? 'The job’s owner hasn’t allowed you to see the fees. You can ask again.'
                  : 'Fees are shown to the people the job’s owner allows. Ask, and they’ll decide.'}
            </p>
            {access.status !== 'pending' && <OutlineButton icon={Eye} onClick={() => ask.mutate()} disabled={ask.isPending}>Ask to see the fees</OutlineButton>}
          </div>
        </AdminCard>
      )}

      {access?.requests?.length > 0 && (
        <AdminSectionCard className="mb-4" title="Asking to see the fees" description="People who can only view this job see the fees once you allow it. You can take it back at any time.">
          <ul className="divide-y divide-line">
            {access.requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span className="min-w-0 text-sm">
                  <span className="font-semibold text-ink">{r.user?.name}</span>
                  <span className="text-soft"> · {r.status === 'pending' ? 'Asked to see the fees' : r.status === 'approved' ? 'Can see the fees' : 'Not allowed'}</span>
                </span>
                <span className="flex gap-2">
                  {r.status !== 'approved' && <OutlineButton icon={Check} onClick={() => decide.run({ id: r.id, status: 'approved' })} disabled={decide.pending}>Allow</OutlineButton>}
                  {r.status !== 'declined' && <QuietButton icon={X} onClick={() => decide.run({ id: r.id, status: 'declined' })} disabled={decide.pending}>{r.status === 'approved' ? 'Take back' : 'Decline'}</QuietButton>}
                </span>
              </li>
            ))}
          </ul>
        </AdminSectionCard>
      )}

      <AdminListPanel>
        {shown.length === 0 ? (
          <EmptyState icon={Users} loading={isLoading} searchQuery={searchQuery} message="Nobody on the job yet." />
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-4 px-5 py-4">
                <button type="button" onClick={() => open(p)} className="min-w-0 text-left">
                  <span className="block font-semibold text-ink">{p.name}</span>
                  <span className="mt-1 block text-sm text-soft">{partLabel(p.part)}{p.role ? ` · ${p.role}` : ''}</span>
                  {releaseSummary(p) && <span className="mt-1 block text-sm text-soft">{releaseSummary(p)}</span>}
                  <span className="mt-1 block text-sm text-soft">{seesFees ? `Day rate ${kes(p.day_rate)} · Usage fee ${kes(p.usage_fee)}${p.renewal_fees ? ` · Renewals ${kes(p.renewal_fees)}` : ''}${p.tax_percent ? ` · ${p.tax_percent}% tax` : ''}` : 'Fees hidden'}{p.pay_by ? ` · Paid by ${day(p.pay_by)}` : ''}</span>
                </button>
                <DeleteButton onClick={() => remove.run(p.id)} />
              </li>
            ))}
          </ul>
        )}
      </AdminListPanel>

      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? editing.name : 'Add someone to the job'}>
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); save.run({ ...editing, known: undefined, day_rate: Number(editing.day_rate) || 0, usage_fee: Number(editing.usage_fee) || 0, tax_percent: editing.tax_percent === '' ? 0 : editing.tax_percent, pay_by: editing.pay_by || null }); }} className="space-y-4">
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
              {seesFees && <>
                <AdminInput id="person-day-rate" type="number" min="0" step="1" label="Day rate (KES)" value={editing.day_rate} onChange={set('day_rate')} error={err('day_rate')} />
                <AdminInput id="person-usage-fee" type="number" min="0" step="1" label="Usage fee (KES)" value={editing.usage_fee} onChange={set('usage_fee')} error={err('usage_fee')} />
                <AdminInput id="person-tax" type="number" min="0" max="50" step="1" label="Tax the brand deducts (%)" placeholder="0" value={editing.tax_percent ?? 0} onChange={set('tax_percent')} error={err('tax_percent')} />
              </>}
              <AdminInput id="person-pay-by" type="date" label="Paid by (optional)" value={editing.pay_by || ''} onChange={set('pay_by')} error={err('pay_by')} />
            </div>
            <div className="space-y-3 rounded-2xl border border-line p-4">
              <CheckboxGroup legend="What’s recorded of them" options={MEDIA} value={editing.media || []} onChange={(media) => setEditing({ ...editing, media })} />
              <p className="text-sm text-soft">Their release names what it’s for, what’s recorded of them, where it runs and for how long. Models and creators need at least one before anyone signs.</p>
            </div>
            {seesFees && (() => {
              const total = (Number(editing.day_rate) || 0) + (Number(editing.usage_fee) || 0);
              const tax = taxOn(total, editing.tax_percent);
              return <p className="text-sm text-soft">Fee in total: <span className="font-semibold text-ink">{kes(total)}</span>{tax > 0 && <>, less {kes(tax)} tax: <span className="font-semibold text-ink">{kes(total - tax)}</span> reaches them</>}. The brand pays them directly; Mkreativity never holds the money.</p>;
            })()}
            <div className="flex justify-end"><SaveButton pending={save.pending} /></div>
          </form>
        )}
      </AdminModal>
    </AdminPageLayout>
  );
}
