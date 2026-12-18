import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Users } from 'lucide-react';
import {
  AdminInput, AdminListPanel, AdminModal, AdminPageHero, AdminPageLayout, AdminSelect, AdminSummaryCards,
  DeleteButton, EmptyState, useAdminAction, useFilteredItems, useSearch,
} from '@okjt/dashboard';
import api from '../../services/api';
import { SaveButton } from '../../components/AdminParts';
import { PARTS, kes, partLabel } from '../../format';

const NEW = { name: '', part: 'model', role: '', email: '', phone: '', day_rate: 0, usage_fee: 0 };

/**
 * The people on the job: their part (brand, agency, model, creator, crew) and
 * their fee, with the day rate and the usage fee always shown apart.
 */
export default function People() {
  const { data: people = [], isLoading } = useQuery({ queryKey: ['people'], queryFn: () => api.get('/people').then((res) => res.data) });
  const { searchQuery } = useSearch();
  const shown = useFilteredItems(people, searchQuery);
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const open = (p) => { setErrors({}); setEditing(p); };

  const save = useAdminAction(
    (p) => (p.id ? api.put(`/people/${p.id}`, p) : api.post('/people', p)),
    { success: 'Saved', invalidate: [['people']], onSuccess: () => setEditing(null), onError: (err) => setErrors(err.response?.data?.errors || {}) },
  );
  const remove = useAdminAction((id) => api.delete(`/people/${id}`), {
    confirm: 'Take this person off the job?', success: 'Removed from the job', invalidate: [['people']],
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
        { label: 'Day rates', value: kes(sum('day_rate')) },
        { label: 'Usage fees', value: kes(sum('usage_fee')) },
      ]} />}
      search="Search people"
      actions={[{ id: 'add-person', label: 'Add someone', icon: Plus, onClick: () => open({ ...NEW }) }]}
    >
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
                  <span className="mt-1 block text-sm text-soft">Day rate {kes(p.day_rate)} · Usage fee {kes(p.usage_fee)}</span>
                </button>
                <DeleteButton onClick={() => remove.run(p.id)} />
              </li>
            ))}
          </ul>
        )}
      </AdminListPanel>

      <AdminModal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? editing.name : 'Add someone to the job'}>
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); save.run({ ...editing, day_rate: Number(editing.day_rate) || 0, usage_fee: Number(editing.usage_fee) || 0 }); }} className="space-y-4">
            <AdminInput id="person-name" label="Name" value={editing.name} onChange={set('name')} error={err('name')} required />
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminSelect id="person-part" label="Their part" value={editing.part} onChange={set('part')} error={err('part')}>
                {PARTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </AdminSelect>
              <AdminInput id="person-role" label="What they do (optional)" placeholder="Photographer" value={editing.role || ''} onChange={set('role')} error={err('role')} />
              <AdminInput id="person-email" type="email" label="Email" value={editing.email || ''} onChange={set('email')} error={err('email')} />
              <AdminInput id="person-phone" type="tel" label="Phone" placeholder="0712 345 678" value={editing.phone || ''} onChange={set('phone')} error={err('phone')} />
              <AdminInput id="person-day-rate" type="number" min="0" step="1" label="Day rate (KES)" value={editing.day_rate} onChange={set('day_rate')} error={err('day_rate')} />
              <AdminInput id="person-usage-fee" type="number" min="0" step="1" label="Usage fee (KES)" value={editing.usage_fee} onChange={set('usage_fee')} error={err('usage_fee')} />
            </div>
            <p className="text-sm text-soft">Fee in total: <span className="font-semibold text-ink">{kes((Number(editing.day_rate) || 0) + (Number(editing.usage_fee) || 0))}</span>. The brand pays them directly; Mkreativity never holds the money.</p>
            <div className="flex justify-end"><SaveButton pending={save.pending} /></div>
          </form>
        )}
      </AdminModal>
    </AdminPageLayout>
  );
}
