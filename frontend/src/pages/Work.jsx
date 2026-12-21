import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { PillLink } from '@okjt/site';
import { useAuth } from '@okjt/dashboard';
import api from '../services/api';
import { AppPage, Btn, Field, Frost, PageTop, PanelTitle, Pill, Row, Section } from '../components/Parts.jsx';
import { HugeCard, Stagger, StaggerItem } from '../motion.jsx';
import { P } from '../photos.js';
import { day, kes } from '../format';
import { openWorkspace, useWorkspaces } from '../workspace';
import { download } from '../download';
import { workLead, workLine, workTag } from '../work';

const PHOTOS = ['beach', 'creator', 'billboard', 'rooftop', 'music', 'hero'];

/** Your work: every job you're on, the ones you run and the ones you signed from a link. */
export default function Work() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['work'], queryFn: () => api.get('/work').then((res) => res.data) });
  const { logout, user } = useAuth();
  const [starting, setStarting] = useState(false);
  const [earnings, setEarnings] = useState(false);
  const [plan, setPlan] = useState(false);
  const jobs = data?.jobs || [];
  const s = data?.stats;

  return (
    <AppPage image={P('hero')}>
      <PageTop
        eyebrow="Your work"
        title={data ? `Karibu, ${data.first_name}.` : 'Your work.'}
        lead={isError ? 'Your jobs didn’t load. Try again in a moment.' : data ? workLead(s, jobs) : null}
        actions={data && <>
          {data.can_start && <Btn onClick={() => setStarting((v) => !v)} aria-expanded={starting}>Start a job</Btn>}
          {s?.earned_this_year != null && <Btn variant="glass" onClick={() => setEarnings((v) => !v)} aria-expanded={earnings}>Your earnings</Btn>}
          {data.plans_on && data.can_start && <Btn variant="glass" onClick={() => setPlan((v) => !v)} aria-expanded={plan}>Your plan</Btn>}
          <PillLink to="/check" variant="glass" size="lg">Check a contract</PillLink>
          {user?.is_superadmin && <PillLink to="/admin" variant="glass" size="lg">At a glance</PillLink>}
          <Btn variant="glass" onClick={logout}>Sign out</Btn>
        </>}
        stats={s && [
          ...(s.earned_this_year != null ? [[kes(s.earned_this_year), '', 'paid to you this year']] : []),
          [s.active, '', s.active === 1 ? 'licence active' : 'licences active'],
          [s.renewals_due, '', s.renewals_due === 1 ? 'renewal due' : 'renewals due'],
          [s.to_sign, '', 'to sign'],
        ]}
      />
      {starting && <StartJob />}
      {earnings && <Earnings kraPin={data?.kra_pin} />}
      {plan && <YourPlan />}
      <Section eyebrow="On the go">
        {!isLoading && jobs.length === 0 ? (
          <Frost className="mx-3 max-w-2xl sm:mx-6">
            <PanelTitle className="mb-2">Nothing here yet.</PanelTitle>
            <p className="text-sm leading-relaxed text-body">When someone sends you a job’s link and you sign it, the job shows up here.{data?.can_start ? ' Or start one of your own.' : ''}</p>
          </Frost>
        ) : (
          <Stagger className="grid gap-4 lg:grid-cols-2">
            {jobs.map((j, i) => {
              const [tone, label] = workTag(j);
              return (
                <StaggerItem key={j.slug}>
                  <Link to={`/jobs/${j.slug}`} className="block focus-visible:outline-none">
                    <HugeCard image={P(PHOTOS[i % PHOTOS.length])} n={i + 1} meta={[j.kind || 'Job']} title={j.name} text={workLine(j)} top={<Pill tone={tone}>{label}</Pill>} />
                  </Link>
                </StaggerItem>
              );
            })}
          </Stagger>
        )}
      </Section>
    </AppPage>
  );
}

/** Starting a job: its name, empty or from a past job you run, then its dashboard. */
function StartJob() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [shootOn, setShootOn] = useState('');
  const { data: mine = [] } = useWorkspaces();
  const past = mine.filter((j) => ['owner', 'editor'].includes(j.role));
  const create = useMutation({
    mutationFn: () => api.post('/jobs', { name, ...(from ? { from, shoot_on: shootOn || null } : {}) }).then((res) => res.data),
    onSuccess: (job) => {
      queryClient.setQueryData(['workspaces'], (list = []) => [...list, job]);
      openWorkspace(job.slug);
      navigate('/dashboard');
    },
  });
  return (
    <Section>
      <Frost className="mx-3 max-w-xl sm:mx-6">
        <PanelTitle className="mb-4">Start a job</PanelTitle>
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
          <Field id="job-name" label="What’s it called?" placeholder="Coastal Linen lookbook" value={name} onChange={(e) => setName(e.target.value)} required
            error={create.error?.response?.data?.errors?.name?.[0] || (!create.error?.response?.data?.errors && create.error?.response?.data?.message)} />
          {past.length > 0 && (
            <Field id="job-from" as="select" label="Start from" value={from} onChange={(e) => setFrom(e.target.value)} error={create.error?.response?.data?.errors?.from?.[0]}
              hint={from ? 'Its brief, usage and people come across, without dates, fees or signatures. Set the fees again on People and fees.' : undefined}>
              <option value="">An empty job</option>
              {past.map((j) => <option key={j.slug} value={j.slug}>{j.name}</option>)}
            </Field>
          )}
          {from && (
            <Field id="job-shoot-on" type="date" label="The new shoot day (optional)" value={shootOn} onChange={(e) => setShootOn(e.target.value)}
              error={create.error?.response?.data?.errors?.shoot_on?.[0]} hint="Given a day, the call sheet comes across too, with its times on that day." />
          )}
          <Btn type="submit" disabled={create.isPending}>Start it</Btn>
        </form>
      </Frost>
    </Section>
  );
}

/** Your earnings for a year, as a spreadsheet set out for your tax return. Only your own pay. */
function Earnings({ kraPin }) {
  const queryClient = useQueryClient();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(String(thisYear));
  const [pin, setPin] = useState(kraPin || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const savePin = useMutation({
    mutationFn: () => api.put('/work/kra-pin', { kra_pin: pin.trim() || null }),
    onSuccess: (res) => {
      setPin(res.data?.kra_pin || '');
      toast.success(res.message || 'Saved');
      queryClient.invalidateQueries({ queryKey: ['work'] });
    },
  });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await download(`/work/earnings?year=${year}`, `mkreativity-earnings-${year}.csv`);
    } catch (err) {
      // The answer was asked for as a file, so a refusal's words are read from it.
      let message = null;
      try { message = JSON.parse(await err.response.data.text()).message; } catch { /* not JSON: the general words */ }
      setError(message || 'That didn’t download. Try again in a moment.');
    } finally { setBusy(false); }
  };
  return (
    <Section>
      <Frost className="mx-3 max-w-xl sm:mx-6">
        <PanelTitle className="mb-2">Your earnings</PanelTitle>
        <p className="mb-4 text-sm leading-relaxed text-body">A spreadsheet of your pay that year, set out for your tax return: each payment with who paid it, their KRA PIN, the tax they withheld and its certificate number; the totals by who paid you, to check against your withholding tax credits on iTax; and your fees on each job. Only your own pay.</p>
        <form onSubmit={(e) => { e.preventDefault(); savePin.mutate(); }} className="mb-6 space-y-4">
          <Field id="kra-pin" label="Your KRA PIN (optional)" placeholder="A123456789B" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)}
            error={savePin.error?.response?.data?.errors?.kra_pin?.[0] || savePin.error?.response?.data?.message}
            hint="It goes on your statement only. Nobody on a job sees it." />
          <Btn type="submit" variant="glass" disabled={savePin.isPending || pin.trim().toUpperCase() === (kraPin || '')}>{kraPin ? 'Change it' : 'Save it'}</Btn>
        </form>
        <form onSubmit={save} className="space-y-4">
          <Field id="earnings-year" as="select" label="Which year?" value={year} onChange={(e) => setYear(e.target.value)} error={error}>
            {[0, 1, 2, 3].map((n) => <option key={n} value={thisYear - n}>{thisYear - n}</option>)}
          </Field>
          <Btn type="submit" disabled={busy}>Download</Btn>
        </form>
      </Frost>
    </Section>
  );
}

const of = (used, max) => (max == null ? `${used}, no limit` : `${used} of ${max}`);

/**
 * Your plan (once plans are on), for the owner of an account: what it
 * includes and what is used, and on Pro and Studio your brand for your jobs'
 * links. Plans are given by hand for now; no prices until the legal review.
 */
function YourPlan() {
  const queryClient = useQueryClient();
  const { data: p } = useQuery({ queryKey: ['plan'], queryFn: () => api.get('/plan').then((res) => res.data) });
  const [name, setName] = useState(null);
  const [accent, setAccent] = useState(null);
  const [logo, setLogo] = useState(null);
  const save = useMutation({
    mutationFn: (extra = {}) => {
      const form = new FormData();
      form.append('name', name ?? p?.brand?.name ?? '');
      if (p?.can_colour) form.append('accent', accent ?? p?.brand?.accent ?? '');
      if (logo) form.append('logo', logo);
      if (extra.removeLogo) form.append('remove_logo', '1');
      return api.post('/plan/brand', form, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onSuccess: (res) => {
      toast.success(res.message || 'Saved');
      setLogo(null);
      queryClient.invalidateQueries({ queryKey: ['plan'] });
    },
  });
  if (!p?.plan) return null;
  const err = (f) => save.error?.response?.data?.errors?.[f]?.[0];

  return (
    <Section>
      <div className="mx-3 grid max-w-4xl gap-5 sm:mx-6 lg:grid-cols-2">
        <Frost>
          <div className="mb-3 flex items-center justify-between gap-3">
            <PanelTitle>Your plan</PanelTitle>
            <Pill tone="info">{p.plan.name}{p.plan.expires_on ? ` until ${day(p.plan.expires_on)}` : ''}</Pill>
          </div>
          <Row k="New jobs" v={`${of(p.used.jobs_per_month, p.limits.jobs_per_month)} this month`} />
          <Row k="People on a job" v={p.limits.people_per_job == null ? 'No limit' : `Up to ${p.limits.people_per_job}`} />
          <Row k="Running your jobs" v={`${of(p.used.seats, p.limits.seats)} owners and editors${p.plan.extra_seats ? `, with ${p.plan.extra_seats} extra` : ''}`} />
          <Row k="Viewers" v={of(p.used.viewers, p.limits.viewers)} />
          <p className="mt-4 text-sm leading-relaxed text-body">Models, creators and crew sign from the link and never count. Signing, each person’s own fee and the licence check are free on every plan. To change your plan, ask the Mkreativity team.</p>
        </Frost>
        <Frost>
          <PanelTitle className="mb-3">What it includes</PanelTitle>
          {p.features.map((f) => <Row key={f.key} k={f.name} v={f.included ? 'Included' : 'Not on your plan'} />)}
        </Frost>
        <Frost className="lg:col-span-2">
          <PanelTitle className="mb-2">Your brand on your links</PanelTitle>
          {p.can_brand ? (
            <form onSubmit={(e) => { e.preventDefault(); save.mutate({}); }} className="space-y-4">
              <p className="text-sm leading-relaxed text-body">Your name and logo go at the top of each job’s link and signing page, with a small “Made with Mkreativity” at the foot. Every licence keeps its MKR- number and the line to check it.</p>
              <Field id="brand-name" label="Your name on the link" maxLength={80} value={name ?? p.brand?.name ?? ''} onChange={(e) => setName(e.target.value)} error={err('name')} />
              {p.can_colour && <Field id="brand-accent" label="Your colour" placeholder="#C8A24A" value={accent ?? p.brand?.accent ?? ''} onChange={(e) => setAccent(e.target.value)} error={err('accent')} hint="A hex code. It shows as a thin line under your logo." />}
              <Field id="brand-logo" type="file" accept="image/png,image/jpeg,image/webp" label="Your logo" onChange={(e) => setLogo(e.target.files?.[0] || null)} error={err('logo')}
                hint="A PNG, JPG or WebP of up to 1 MB. Light letters read best on the dark pages." />
              {p.brand?.logo_url && <img src={p.brand.logo_url} alt="Your logo as it shows now" className="h-8 max-w-[12rem] object-contain object-left" />}
              <div className="flex flex-wrap gap-3">
                <Btn type="submit" disabled={save.isPending}>Save your brand</Btn>
                {p.brand?.logo_url && <Btn type="button" variant="glass" disabled={save.isPending} onClick={() => save.mutate({ removeLogo: true })}>Take the logo off</Btn>}
              </div>
            </form>
          ) : <p className="text-sm leading-relaxed text-body">Your logo and name on your jobs’ links come with Pro and Studio. Until then your links carry Mkreativity’s logo.</p>}
        </Frost>
      </div>
    </Section>
  );
}
