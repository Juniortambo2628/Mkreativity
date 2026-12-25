import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Container, DetailDialog, Eyebrow } from '@okjt/site';
import { CalendarClock, Clapperboard, Fingerprint, FolderOpen, LayoutDashboard, ListChecks, LogOut, MessageCircle, Palette, Plus, Presentation, ReceiptText, WalletCards } from 'lucide-react';
import { useAuth } from '@okjt/dashboard';
import api from '../services/api';
import { AppPage, Btn, Field, Frost, PageTop, PanelTitle, PhoneActions, Pill, Row, Section, ShowcaseCard, ShowcaseRow, Tick } from '../components/Parts.jsx';
import { P } from '../photos.js';
import { day, kes } from '../format';
import { openWorkspace, useWorkspaces } from '../workspace';
import { download } from '../download';
import { workLead, workRows, workTag } from '../work';

const PHOTOS = ['beach', 'creator', 'billboard', 'rooftop', 'music', 'hero'];

/**
 * Your work: every job you're on, the ones you run and the ones you signed
 * from a link, in a list with the chosen one beside it. What you can do is
 * on the page's buttons, and on a phone on the floating bar.
 */
export default function Work() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['work'], queryFn: () => api.get('/work').then((res) => res.data) });
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  const [chosen, setChosen] = useState(null);
  const close = useCallback(() => setDialog(null), []);
  const jobs = data?.jobs || [];
  const job = jobs.find((j) => j.slug === chosen) || jobs[0];
  const s = data?.stats;

  const page = data ? [
    { id: 'start', label: 'Start a Job', icon: Plus, main: true, hidden: !data.can_start, onClick: () => setDialog('start') },
    { id: 'earnings', label: 'Your Earnings', icon: ReceiptText, hidden: s?.earned_this_year == null, onClick: () => setDialog('earnings') },
    { id: 'whatsapp', label: 'WhatsApp Reminders', icon: MessageCircle, hidden: !(data.whatsapp?.ready || data.whatsapp?.number), onClick: () => setDialog('whatsapp') },
    { id: 'plan', label: 'Your Plan', icon: WalletCards, hidden: !(data.plans_on && data.can_start), onClick: () => setDialog('plan') },
    { id: 'glance', label: 'At a Glance', icon: Presentation, hidden: !user?.is_superadmin, onClick: () => navigate('/admin') },
    { id: 'sign-out', label: 'Sign Out', icon: LogOut, onClick: logout },
  ] : [];
  const actionsFor = (j) => [
    { id: 'open', label: 'Open the Job', icon: FolderOpen, main: true, onClick: () => navigate(`/jobs/${j.slug}`) },
    { id: 'dashboard', label: 'Open the Dashboard', icon: LayoutDashboard, hidden: !j.role, onClick: () => { openWorkspace(j.slug); navigate('/dashboard'); } },
    { id: 'day', label: 'Open Shoot Day', icon: CalendarClock, hidden: !j.shoot_on, onClick: () => navigate(`/jobs/${j.slug}/day`) },
  ];

  return (
    <AppPage image={P('hero')}>
      <PageTop
        compact
        eyebrow="Your work"
        title={data ? `Karibu, ${data.first_name}.` : 'Your work.'}
        lead={isError ? 'Your jobs didn’t load. Try again in a moment.' : data ? workLead(s, jobs) : null}
        actions={data && page.filter((a) => !a.hidden).map(({ id, label, icon: Icon, main, onClick }) => (
          <Btn key={id} variant={main ? 'light' : 'glass'} onClick={onClick}><Icon className="h-4 w-4" aria-hidden="true" />{label}</Btn>
        ))}
        stats={s && [
          ...(s.earned_this_year != null ? [[kes(s.earned_this_year), '', 'paid to you this year']] : []),
          [s.active, '', s.active === 1 ? 'licence active' : 'licences active'],
          [s.renewals_due, '', s.renewals_due === 1 ? 'renewal due' : 'renewals due'],
          [s.to_sign, '', 'to sign'],
        ]}
      />
      {!isLoading && jobs.length === 0 ? (
        <Section eyebrow="On the go">
          <Frost className="mx-3 max-w-2xl sm:mx-6">
            <PanelTitle className="mb-2">Nothing here yet.</PanelTitle>
            <p className="text-sm leading-relaxed text-body">When someone sends you a job’s link and you sign it, the job shows up here.{data?.can_start ? ' Or start one of your own.' : ''}</p>
          </Frost>
        </Section>
      ) : jobs.length > 0 && (
        <Container as="section" className="pb-20">
          <ShowcaseRow
            label="Your jobs"
            heading={<Eyebrow>On the go</Eyebrow>}
            value={job.slug}
            onChange={setChosen}
            items={jobs.map((j, i) => ({
              id: j.slug, name: j.name, note: workTag(j)[1], icon: Clapperboard,
              render: () => {
                const [tone, label] = workTag(j);
                return (
                  <ShowcaseCard image={P(PHOTOS[i % PHOTOS.length])} meta={j.kind || 'Job'} title={j.name} tag={<Pill tone={tone}>{label}</Pill>} actions={actionsFor(j)}>
                    <div>{workRows(j).map(([k, v]) => <Row key={k} k={k} v={v} />)}</div>
                  </ShowcaseCard>
                );
              },
            }))}
          />
        </Container>
      )}
      {job && !dialog && <PhoneActions actions={actionsFor(job)} />}
      {dialog === 'start' && <StartJob onClose={close} />}
      {dialog === 'earnings' && <Earnings onClose={close} kraPin={data.kra_pin} />}
      {dialog === 'whatsapp' && <WhatsAppReminders onClose={close} ready={data.whatsapp.ready} current={data.whatsapp.number} />}
      {dialog === 'plan' && <YourPlan onClose={close} />}
    </AppPage>
  );
}

/** Said in the dialog itself: a toast would sit behind it. */
function Saved({ when }) {
  return <p role="status" className="text-sm text-soft">{when.isSuccess ? when.data?.message || 'Saved.' : ''}</p>;
}

/** Starting a job: its name, empty or from a past job you run, then its dashboard. */
function StartJob({ onClose }) {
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
    <DetailDialog open onClose={onClose} eyebrow="Your work" title="Start a Job" action={<Btn type="submit" form="start-job" disabled={create.isPending}>Start it</Btn>}
      items={[{ id: 'job', label: 'The job', content: (
        <form id="start-job" onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="max-w-xl space-y-5">
          <Field id="job-name" label="What’s it called?" placeholder="Coastal Linen lookbook" value={name} onChange={(e) => setName(e.target.value)} required
            error={create.error?.response?.data?.errors?.name?.[0] || (!create.error?.response?.data?.errors && create.error?.response?.data?.message)} />
          {past.length > 0 && (
            <Field id="job-from" as="select" label="Start from" value={from} onChange={(e) => setFrom(e.target.value)} error={create.error?.response?.data?.errors?.from?.[0]}
              hint={from ? 'Its brief, usage and people come across, without dates, fees or signatures. Set the fees again on People and Fees.' : undefined}>
              <option value="">An empty job</option>
              {past.map((j) => <option key={j.slug} value={j.slug}>{j.name}</option>)}
            </Field>
          )}
          {from && (
            <Field id="job-shoot-on" type="date" label="The new shoot day (optional)" value={shootOn} onChange={(e) => setShootOn(e.target.value)}
              error={create.error?.response?.data?.errors?.shoot_on?.[0]} hint="Given a day, the call sheet comes across too, with its times on that day." />
          )}
        </form>
      ) }]} />
  );
}

/** Your earnings for a year, as a spreadsheet set out for your tax return. Only your own pay. */
function Earnings({ onClose, kraPin }) {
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
    <DetailDialog open onClose={onClose} eyebrow="Your work" title="Your Earnings" items={[
      {
        id: 'statement', label: 'Your statement', icon: ReceiptText,
        content: (
          <form onSubmit={save} className="max-w-xl space-y-5">
            <p className="text-sm leading-relaxed text-body">A spreadsheet of your pay that year, set out for your tax return: each payment with who paid it, their KRA PIN, the tax they withheld and its certificate number; the totals by who paid you, to check against your withholding tax credits on iTax; and your fees on each job. Only your own pay.</p>
            <Field id="earnings-year" as="select" label="Which year?" value={year} onChange={(e) => setYear(e.target.value)} error={error}>
              {[0, 1, 2, 3].map((n) => <option key={n} value={thisYear - n}>{thisYear - n}</option>)}
            </Field>
            <Btn type="submit" disabled={busy}>Download</Btn>
          </form>
        ),
      },
      {
        id: 'kra-pin', label: 'Your KRA PIN', icon: Fingerprint,
        content: (
          <form onSubmit={(e) => { e.preventDefault(); savePin.mutate(); }} className="max-w-xl space-y-5">
            <Field id="kra-pin" label="Your KRA PIN (optional)" placeholder="A123456789B" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)}
              error={savePin.error?.response?.data?.errors?.kra_pin?.[0] || savePin.error?.response?.data?.message}
              hint="It goes on your statement only. Nobody on a job sees it." />
            <Btn type="submit" disabled={savePin.isPending || pin.trim().toUpperCase() === (kraPin || '')}>{kraPin ? 'Change it' : 'Save it'}</Btn>
            <Saved when={savePin} />
          </form>
        ),
      },
    ]} />
  );
}

/** Reminders on WhatsApp: your own number, and your yes to being reminded on it. Emails carry on either way. */
function WhatsAppReminders({ onClose, ready, current }) {
  const queryClient = useQueryClient();
  const [number, setNumber] = useState(current || '');
  const [agree, setAgree] = useState(!!current);
  const save = useMutation({
    mutationFn: (body) => api.put('/work/whatsapp', body),
    onSuccess: (res) => {
      setNumber(res.data?.number || '');
      setAgree(!!res.data?.number);
      queryClient.invalidateQueries({ queryKey: ['work'] });
    },
  });
  const errors = save.error?.response?.data?.errors;
  return (
    <DetailDialog open onClose={onClose} eyebrow="Your work" title="WhatsApp Reminders" items={[{ id: 'whatsapp', label: 'Your number', content: (
      <form onSubmit={(e) => { e.preventDefault(); save.mutate({ number: number.trim(), agree }); }} className="max-w-xl space-y-5">
        <p className="text-sm leading-relaxed text-body">
          {ready ? 'Get your reminders to sign, to be paid and to renew on WhatsApp as well as by email.' : 'Reminders on WhatsApp are paused for now. Yours still come by email.'} Each names the job and the date, never a fee, because messages can show on a locked phone.
        </p>
        <Field id="whatsapp-number" type="tel" inputMode="tel" autoComplete="tel" label="Your WhatsApp number" placeholder="0712 345 678" value={number} onChange={(e) => setNumber(e.target.value)} required disabled={!ready}
          error={errors?.number?.[0] || (!errors && save.error?.response?.data?.message)} hint="Only you see it here. WhatsApp, which belongs to Meta, carries the messages." />
        {ready && <Tick id="whatsapp-agree" label="Send my reminders to this number on WhatsApp. I can turn them off here at any time." checked={agree} onChange={(e) => setAgree(e.target.checked)} error={errors?.agree?.[0]} />}
        <div className="flex flex-wrap gap-3">
          {ready && <Btn type="submit" disabled={save.isPending || !agree || number.trim() === (current || '')}>{current ? 'Change it' : 'Save it'}</Btn>}
          {current && <Btn variant="glass" disabled={save.isPending} onClick={() => save.mutate({ number: null })}>Turn them off</Btn>}
        </div>
        <Saved when={save} />
      </form>
    ) }]} />
  );
}

const of = (used, max) => (max == null ? `${used}, no limit` : `${used} of ${max}`);

/**
 * Your plan (once plans are on), for the owner of an account: what it
 * includes and what is used, and on Pro and Studio your brand for your jobs'
 * links. Plans are given by hand for now; no prices until the legal review.
 */
function YourPlan({ onClose }) {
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
    onSuccess: () => {
      setLogo(null);
      queryClient.invalidateQueries({ queryKey: ['plan'] });
    },
  });
  if (!p?.plan) return null;
  const err = (f) => save.error?.response?.data?.errors?.[f]?.[0];

  return (
    <DetailDialog open onClose={onClose} eyebrow="Your work" title="Your Plan" items={[
      { id: 'plan', label: 'What you’ve used', title: `${p.plan.name}${p.plan.expires_on ? ` until ${day(p.plan.expires_on)}` : ''}`, icon: WalletCards, content: (
        <div className="max-w-xl">
          <Row k="New jobs" v={`${of(p.used.jobs_per_month, p.limits.jobs_per_month)} this month`} />
          <Row k="People on a job" v={p.limits.people_per_job == null ? 'No limit' : `Up to ${p.limits.people_per_job}`} />
          <Row k="Running your jobs" v={`${of(p.used.seats, p.limits.seats)} owners and editors${p.plan.extra_seats ? `, with ${p.plan.extra_seats} extra` : ''}`} />
          <Row k="Viewers" v={of(p.used.viewers, p.limits.viewers)} />
          <p className="mt-4 text-sm leading-relaxed text-body">Models, creators and crew sign from the link and never count. Signing, each person’s own fee and the licence check are free on every plan. To change your plan, ask the Mkreativity team.</p>
        </div>
      ) },
      { id: 'includes', label: 'What it includes', icon: ListChecks, content: (
        <div className="max-w-xl">
          {p.features.map((f) => <Row key={f.key} k={f.name} v={f.included ? 'Included' : 'Not on your plan'} />)}
        </div>
      ) },
      { id: 'brand', label: 'Your brand on your links', icon: Palette, content: (
        <div>
          {p.can_brand ? (
            <form onSubmit={(e) => { e.preventDefault(); save.mutate({}); }} className="max-w-xl space-y-5">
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
              <Saved when={save} />
            </form>
          ) : <p className="text-sm leading-relaxed text-body">Your logo and name on your jobs’ links come with Pro and Studio. Until then your links carry Mkreativity’s logo.</p>}
        </div>
      ) },
    ]} />
  );
}
