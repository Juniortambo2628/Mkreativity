import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { PillLink } from '@okjt/site';
import { useAuth } from '@okjt/dashboard';
import api from '../services/api';
import { AppPage, Btn, Field, Frost, PageTop, PanelTitle, Pill, Row, Section } from '../components/Parts.jsx';
import { P } from '../photos.js';
import { day } from '../format';

const limitText = (l, perJob) => [
  ...(perJob ? [] : [l.jobs_per_month == null ? 'any number of jobs' : `${l.jobs_per_month} new job a month`]),
  l.people_per_job == null ? 'any number of people on a job' : `up to ${l.people_per_job} people on a job`,
  l.seats == null ? 'any number running them' : `${l.seats} running them`,
  l.viewers == null ? 'any number of viewers' : `${l.viewers} ${l.viewers === 1 ? 'viewer' : 'viewers'}`,
].join(', ');

/**
 * Plans given by hand (/admin/plans), for the people who run Mkreativity
 * (superadmins), until Kevin decides how plans are paid for: find an account
 * by the email its owner signs in with, give it a plan (until a date, with
 * extra seats), or mark one of its jobs as paid for on its own. Nothing is
 * charged here.
 */
export default function AdminPlans() {
  const { user } = useAuth();
  const allowed = !!user?.is_superadmin;
  const { data: o } = useQuery({ queryKey: ['admin-plans'], enabled: allowed, queryFn: () => api.get('/admin/plans').then((res) => res.data) });
  const [email, setEmail] = useState('');
  const [account, setAccount] = useState(null);
  const find = useMutation({
    mutationFn: () => api.get('/admin/plans/account', { params: { email: email.trim() } }),
    onSuccess: (res) => setAccount(res.data),
    onError: () => setAccount(null),
  });
  if (user && !allowed) return <Navigate to="/jobs" replace />;

  return (
    <AppPage image={P('billboard')}>
      <PageTop
        eyebrow="Mkreativity"
        title="Plans."
        lead={o && (o.on
          ? 'Plans are on: each account works within its plan. Give plans here by hand; nothing is charged.'
          : 'Plans are off: nothing is limited and no link is branded. You can still give plans here, ready for when they are switched on.')}
        actions={<PillLink to="/admin" variant="glass" size="lg">At a glance</PillLink>}
        stats={o && [...o.plans.filter((p) => !p.per_job).map((p) => [p.accounts, '', `on ${p.name}`]), [o.paid_jobs, '', o.paid_jobs === 1 ? 'job paid as you go' : 'jobs paid as you go']]}
      />
      <Section>
        <div className="mx-3 grid max-w-4xl gap-5 sm:mx-6">
          <Frost>
            <PanelTitle className="mb-3">Find an account</PanelTitle>
            <form onSubmit={(e) => { e.preventDefault(); find.mutate(); }} className="space-y-4">
              <Field id="plan-email" type="email" label="Its owner’s email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)}
                error={find.error?.response?.data?.errors?.email?.[0] || find.error?.response?.data?.message} />
              <Btn type="submit" disabled={find.isPending || !email.trim()}>Find it</Btn>
            </form>
          </Frost>
          {account && <AccountPlan key={account.id} account={account} plans={o?.plans || []} onSaved={setAccount} />}
          {o && (
            <Frost>
              <PanelTitle className="mb-3">The plans</PanelTitle>
              {o.plans.map((p) => <Row key={p.id} k={p.name} v={`${p.per_job ? 'For one job: ' : ''}${limitText(p.limits, p.per_job)}.`} />)}
              <p className="mt-4 text-sm text-soft">Prices wait on the legal review.</p>
            </Frost>
          )}
        </div>
      </Section>
    </AppPage>
  );
}

function AccountPlan({ account, plans, onSaved }) {
  const queryClient = useQueryClient();
  const [plan, setPlan] = useState(account.plan);
  const [until, setUntil] = useState(account.expires_on || '');
  const [seats, setSeats] = useState(String(account.extra_seats));
  const done = (res) => {
    toast.success(res.message || 'Saved');
    onSaved(res.data);
    queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
  };
  const save = useMutation({ mutationFn: () => api.put(`/admin/plans/${account.id}`, { plan, expires_on: until || null, extra_seats: Number(seats) || 0 }), onSuccess: done });
  const paid = useMutation({ mutationFn: (job) => api.put(`/admin/plans/jobs/${job.id}`, { paid: !job.paid }), onSuccess: done });
  const err = (f) => save.error?.response?.data?.errors?.[f]?.[0];
  const free = plan === 'free';

  return (
    <>
      <Frost>
        <div className="mb-3 flex items-center justify-between gap-3">
          <PanelTitle>{account.name}</PanelTitle>
          <Pill tone="info">{account.plan_name}{account.expires_on ? ` until ${day(account.expires_on)}` : ''}</Pill>
        </div>
        <Row k="This month" v={`${account.used.jobs_per_month} new ${account.used.jobs_per_month === 1 ? 'job' : 'jobs'}, ${account.used.seats} running them, ${account.used.viewers} ${account.used.viewers === 1 ? 'viewer' : 'viewers'}`} />
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="mt-4 space-y-4">
          <Field id="plan-plan" as="select" label="Plan" value={plan} onChange={(e) => setPlan(e.target.value)} error={err('plan')}>
            {plans.filter((p) => !p.per_job).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Field>
          {!free && <Field id="plan-until" type="date" label="Until (optional)" value={until} onChange={(e) => setUntil(e.target.value)} error={err('expires_on')} hint="The plan ends at the close of that day, Kenyan time, and the account goes back to Free. Leave it empty to keep it on." />}
          {!free && <Field id="plan-seats" type="number" min="0" label="Extra seats" value={seats} onChange={(e) => setSeats(e.target.value)} error={err('extra_seats')} hint="More people who may run the account’s jobs, beyond the plan’s own." />}
          <Btn type="submit" disabled={save.isPending}>Save the plan</Btn>
        </form>
      </Frost>
      <Frost>
        <PanelTitle className="mb-2">Its jobs</PanelTitle>
        <p className="mb-3 text-sm leading-relaxed text-body">A job paid for on its own (pay as you go) has Pro’s features and two seats and two viewers of its own, and doesn’t count towards the month’s new jobs.</p>
        {account.jobs.length === 0 ? <p className="text-sm text-soft">No jobs yet.</p> : account.jobs.map((j) => (
          <div key={j.id} className="flex items-center justify-between gap-3 border-b border-white/10 py-3 text-sm last:border-0">
            <span className="min-w-0 text-ink">{j.name}<span className="text-muted"> · started {day(j.started_on)}</span></span>
            <Btn variant="glass" disabled={paid.isPending} onClick={() => paid.mutate(j)} aria-pressed={j.paid}>{j.paid ? 'Paid as you go' : 'Mark as paid'}</Btn>
          </div>
        ))}
      </Frost>
    </>
  );
}
