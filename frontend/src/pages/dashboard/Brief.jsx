import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AdminInput, AdminPageHero, AdminPageLayout, AdminSectionCard, AdminTextarea, EditableFieldset, useAdminAction } from '@okjt/dashboard';
import api from '../../services/api';
import { Checkbox, CheckboxGroup, SaveButton } from '../../components/AdminParts';

export const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'X', 'Website', 'Billboards', 'Print', 'TV', 'Radio'];
const EMPTY = { kind: '', shoot_on: '', location: '', brief: '', purpose: '', ai_copies_asked: false, platforms: [], countries: [], usage_starts_on: '', usage_ends_on: '', paid_promotion: false, exclusive: false, renewal_percent: '', brand_kra_pin: '' };

/** The job's brief, and where and for how long the work may run. Every change is kept in the version history. */
export default function Brief() {
  const { data } = useQuery({ queryKey: ['brief'], queryFn: () => api.get('/brief').then((res) => res.data) });
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  useEffect(() => { if (data) setForm({ ...EMPTY, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? EMPTY[k]])) }); }, [data]);
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e });

  const save = useAdminAction((f) => api.put('/brief', f), {
    success: 'Brief saved', invalidate: [['brief']],
    onSuccess: () => setErrors({}),
    onError: (err) => setErrors(err.response?.data?.errors || {}),
  });
  const err = (k) => errors[k]?.[0];

  return (
    <AdminPageLayout hero={<AdminPageHero title="Brief and usage" breadcrumb="Brief and usage" description="What the job is, and where and for how long the work may run. Everyone on the job sees this." />}>
      <form onSubmit={(e) => { e.preventDefault(); save.run({ ...form, countries: form.countries.filter(Boolean), renewal_percent: form.renewal_percent === '' ? null : Number(form.renewal_percent), brand_kra_pin: form.brand_kra_pin.trim() || null }); }} className="space-y-4">
        <EditableFieldset className="space-y-4">
          <AdminSectionCard title="The job">
            <div className="grid gap-4 p-5 sm:grid-cols-3">
              <AdminInput id="kind" label="Kind of job" placeholder="Photo shoot" value={form.kind} onChange={set('kind')} error={err('kind')} />
              <AdminInput id="shoot_on" type="date" label="Shoot day" value={form.shoot_on} onChange={set('shoot_on')} error={err('shoot_on')} />
              <AdminInput id="location" label="Where" placeholder="Diani" value={form.location} onChange={set('location')} error={err('location')} />
              <div className="sm:col-span-3">
                <AdminTextarea id="brief" label="The brief" rows={5} placeholder="What you're making, the look and feel, anything people should know." value={form.brief} onChange={set('brief')} error={err('brief')} />
              </div>
              <div className="sm:col-span-3">
                <AdminTextarea id="purpose" label="What the work is for" rows={2} placeholder="Adverts for the summer collection, on our own pages and in paid adverts."
                  value={form.purpose} onChange={set('purpose')} error={err('purpose')} />
                <p className="mt-1.5 text-sm text-soft">Each person’s release names this, with where the work runs and for how long. It’s needed before anyone signs.</p>
              </div>
              <div className="sm:col-span-3">
                <Checkbox label="Ask each person for AI copies of their face or voice" checked={form.ai_copies_asked} onChange={set('ai_copies_asked')} />
                <p className="mt-1.5 text-sm text-soft">Off unless you ask. When you do, each person chooses when they sign, and it’s no unless they tick yes.</p>
              </div>
            </div>
          </AdminSectionCard>

          <AdminSectionCard title="Usage" description="Where the work may run and for how long. This goes into the licence everyone signs.">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <CheckboxGroup legend="Where it may run" options={PLATFORMS} value={form.platforms} onChange={set('platforms')} />
              </div>
              <div className="sm:col-span-2">
                <AdminInput id="countries" label="Countries" placeholder="Kenya, Uganda" value={form.countries.join(', ')}
                  onChange={(e) => setForm({ ...form, countries: e.target.value.split(',').map((c) => c.trimStart()) })} error={err('countries')} />
              </div>
              <AdminInput id="usage_starts_on" type="date" label="From" value={form.usage_starts_on} onChange={set('usage_starts_on')} error={err('usage_starts_on')} />
              <AdminInput id="usage_ends_on" type="date" label="Until" value={form.usage_ends_on} onChange={set('usage_ends_on')} error={err('usage_ends_on')} />
              <AdminInput id="renewal_percent" type="number" min="0" max="500" step="1" label="Renewal fee (% of each person’s fee)" placeholder="110"
                value={form.renewal_percent} onChange={set('renewal_percent')} error={err('renewal_percent')} />
              <p className="self-end pb-2 text-sm text-soft">A month before the usage ends, everyone on the job is reminded. Renewing pays each person this share of their whole fee again: day rate and usage fee together.</p>
              <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2">
                <Checkbox label="Paid promotion allowed" checked={form.paid_promotion} onChange={set('paid_promotion')} />
                <Checkbox label="Exclusive: the people on the job may not work for similar brands" checked={form.exclusive} onChange={set('exclusive')} />
              </div>
              <AdminInput id="brand_kra_pin" label="The brand’s KRA PIN (optional)" placeholder="P051234567X" autoComplete="off"
                value={form.brand_kra_pin} onChange={set('brand_kra_pin')} error={err('brand_kra_pin')} />
              <p className="self-end pb-2 text-sm text-soft">It goes on each person’s earnings statement, with the tax the brand withheld, so they can match it on iTax.</p>
            </div>
          </AdminSectionCard>

          <div className="flex justify-end"><SaveButton pending={save.pending} /></div>
        </EditableFieldset>
      </form>
    </AdminPageLayout>
  );
}
