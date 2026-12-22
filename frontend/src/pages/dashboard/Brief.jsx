import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarRange, Clapperboard, RefreshCw, Save, Target, Undo2 } from 'lucide-react';
import { AdminInput, AdminTextarea, EditableFieldset, useAdminAction } from '@okjt/dashboard';
import api from '../../services/api';
import { Checkbox, CheckboxGroup, JobPage } from '../../components/AdminParts';
import { day } from '../../format';

export const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'X', 'Website', 'Billboards', 'Print', 'TV', 'Radio'];
const EMPTY = { kind: '', shoot_on: '', location: '', brief: '', purpose: '', ai_copies_asked: false, platforms: [], countries: [], usage_starts_on: '', usage_ends_on: '', paid_promotion: false, exclusive: false, renewal_percent: '', brand_kra_pin: '' };

/** Which section each field is in, so a section can say what in it needs fixing. */
const FIELDS = {
  job: ['kind', 'shoot_on', 'location', 'brief'],
  purpose: ['purpose', 'ai_copies_asked'],
  usage: ['platforms', 'countries', 'usage_starts_on', 'usage_ends_on', 'paid_promotion', 'exclusive'],
  renewal: ['renewal_percent', 'brand_kra_pin'],
};

/** What the server has, as the form holds it. */
const asForm = (data) => ({ ...EMPTY, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? EMPTY[k]])) });

/** The job's brief, and where and for how long the work may run. Every change is kept in the version history. */
export default function Brief() {
  const { data } = useQuery({ queryKey: ['brief'], queryFn: () => api.get('/brief').then((res) => res.data) });
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  useEffect(() => { if (data) setForm(asForm(data)); }, [data]);
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e });

  const save = useAdminAction((f) => api.put('/brief', f), {
    success: 'Brief saved', invalidate: [['brief']],
    onSuccess: () => setErrors({}),
    onError: (err) => setErrors(err.response?.data?.errors || {}),
  });
  const err = (k) => errors[k]?.[0];

  const submit = () => save.run({ ...form, countries: form.countries.filter(Boolean), renewal_percent: form.renewal_percent === '' ? null : Number(form.renewal_percent), brand_kra_pin: form.brand_kra_pin.trim() || null });
  const changed = !!data && JSON.stringify(form) !== JSON.stringify(asForm(data));
  const wrong = (id) => Object.keys(errors).filter((k) => FIELDS[id].includes(k.split('.')[0])).length || undefined;
  // One form in four sections: what you type in one stays while you look at another.
  const section = (id, rest, fields) => ({
    id, ...rest, badge: wrong(id),
    render: () => (
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <EditableFieldset className="grid grid-cols-1 gap-4 @xl:grid-cols-2">{fields}</EditableFieldset>
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">Save</button>
      </form>
    ),
  });
  const wide = '@xl:col-span-2';

  return (
    <JobPage
      title="Brief and Usage"
      description="What the job is, and where and for how long the work may run."
      stats={[
        { label: 'Shoot Day', value: data?.shoot_on ? day(data.shoot_on) : 'Not set' },
        { label: 'Usage Until', value: data?.usage_ends_on ? day(data.usage_ends_on) : 'Not set' },
      ]}
      actions={[
        { id: 'save-brief', label: 'Save the Brief', icon: Save, variant: 'secondary', onClick: submit, disabled: save.pending || !changed },
        { id: 'undo-brief', label: 'Undo Changes', icon: Undo2, onClick: () => { setForm(asForm(data)); setErrors({}); }, hidden: !changed },
      ]}
      sections={[
        section('job', { label: 'The Job', icon: Clapperboard, description: 'Everyone on the job sees this.' }, <>
          <AdminInput id="kind" label="Kind of job" placeholder="Photo shoot" value={form.kind} onChange={set('kind')} error={err('kind')} />
          <AdminInput id="shoot_on" type="date" label="Shoot day" value={form.shoot_on} onChange={set('shoot_on')} error={err('shoot_on')} />
          <div className={wide}><AdminInput id="location" label="Where" placeholder="Diani" value={form.location} onChange={set('location')} error={err('location')} /></div>
          <div className={wide}>
            <AdminTextarea id="brief" label="The brief" rows={5} placeholder="What you're making, the look and feel, anything people should know." value={form.brief} onChange={set('brief')} error={err('brief')} />
          </div>
        </>),
        section('purpose', { label: 'What It’s For', icon: Target, description: 'Each person’s release names this, with where the work runs and for how long. It’s needed before anyone signs.' }, <>
          <div className={wide}>
            <AdminTextarea id="purpose" label="What the work is for" rows={3} placeholder="Adverts for the summer collection, on our own pages and in paid adverts."
              value={form.purpose} onChange={set('purpose')} error={err('purpose')} />
          </div>
          <div className={wide}>
            <Checkbox label="Ask each person for AI copies of their face or voice" checked={form.ai_copies_asked} onChange={set('ai_copies_asked')} />
            <p className="mt-1.5 text-sm text-soft">Off unless you ask. When you do, each person chooses when they sign, and it’s no unless they tick yes.</p>
          </div>
        </>),
        section('usage', { label: 'Usage', icon: CalendarRange, description: 'Where the work may run and for how long. This goes into the licence everyone signs.' }, <>
          <div className={wide}><CheckboxGroup legend="Where it may run" options={PLATFORMS} value={form.platforms} onChange={set('platforms')} /></div>
          <div className={wide}>
            <AdminInput id="countries" label="Countries" placeholder="Kenya, Uganda" value={form.countries.join(', ')}
              onChange={(e) => setForm({ ...form, countries: e.target.value.split(',').map((c) => c.trimStart()) })} error={err('countries')} />
          </div>
          <AdminInput id="usage_starts_on" type="date" label="From" value={form.usage_starts_on} onChange={set('usage_starts_on')} error={err('usage_starts_on')} />
          <AdminInput id="usage_ends_on" type="date" label="Until" value={form.usage_ends_on} onChange={set('usage_ends_on')} error={err('usage_ends_on')} />
          <div className={`flex flex-wrap gap-x-6 gap-y-2 ${wide}`}>
            <Checkbox label="Paid promotion allowed" checked={form.paid_promotion} onChange={set('paid_promotion')} />
            <Checkbox label="Exclusive: the people on the job may not work for similar brands" checked={form.exclusive} onChange={set('exclusive')} />
          </div>
        </>),
        section('renewal', { label: 'Renewal and Tax', icon: RefreshCw, description: 'What a renewal pays, and the brand’s KRA PIN for each person’s tax return.' }, <>
          <div>
            <AdminInput id="renewal_percent" type="number" min="0" max="500" step="1" label="Renewal fee (% of each person’s fee)" placeholder="110"
              value={form.renewal_percent} onChange={set('renewal_percent')} error={err('renewal_percent')} />
            <p className="mt-1.5 text-sm text-soft">A month before the usage ends, everyone on the job is reminded. Renewing pays each person this share of their whole fee: day rate and usage fee together.</p>
          </div>
          <div>
            <AdminInput id="brand_kra_pin" label="The brand’s KRA PIN (optional)" placeholder="P051234567X" autoComplete="off"
              value={form.brand_kra_pin} onChange={set('brand_kra_pin')} error={err('brand_kra_pin')} />
            <p className="mt-1.5 text-sm text-soft">It goes on each person’s earnings statement, with the tax the brand withheld, so they can match it on iTax.</p>
          </div>
        </>),
      ]}
    />
  );
}
