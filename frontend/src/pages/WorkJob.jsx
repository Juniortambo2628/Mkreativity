import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Banknote, CalendarClock, FileSignature, Image, LayoutDashboard, Music, RefreshCw, ScrollText, Send, Users, Wallet } from 'lucide-react';
import { Container, Eyebrow, PillLink } from '@okjt/site';
import api, { apiUrl } from '../services/api';
import { MoodView } from '../components/MoodPiece.jsx';
import { Actions, AppPage, Btn, Field, PageTop, PhoneActions, Pill, Row, ShowcaseCard, ShowcaseRow } from '../components/Parts.jsx';
import { P } from '../photos.js';
import { day, kes, partLabel } from '../format';
import { EXTRA_STATUS, extraKind, releaseLines, usageLines } from '../licence';
import { openWorkspace } from '../workspace';
import { paymentTag, workTag } from '../work';

const months = (from, to) => {
  if (!from || !to) return null;
  const a = new Date(from); const b = new Date(to);
  return Math.max(1, Math.round(((b - a) / 86400000 + 1) / 30.4));
};

/**
 * One job, signed in: a short top, then what the licence covers and the
 * money, a part at a time. Someone in the job sees
 * their own part and fee; the team sees everyone's signing and payments.
 */
export default function WorkJob() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { data: job, isLoading, isError } = useQuery({ queryKey: ['work', slug], queryFn: () => api.get(`/work/${slug}`).then((res) => res.data), retry: false });

  if (isLoading) return <AppPage image={P('beach')}><PageTop eyebrow="Your work" title="One moment." /></AppPage>;
  if (isError || !job) {
    return (
      <AppPage image={P('beach')}>
        <PageTop eyebrow="Your work" title="This job didn’t open." lead="It may not be one of yours, or it has been closed. Open it from the link you were sent, or go back to your work."
          actions={<PillLink to="/jobs" variant="light" size="lg" arrow>Your work</PillLink>} />
      </AppPage>
    );
  }

  const w = job.work || {};
  const you = job.you;
  const team = job.team;
  const dashboard = () => { openWorkspace(slug); navigate('/dashboard'); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/j/${job.link}`); toast.success('Link copied. Anyone with it sees the plan; names and fees stay inside.'); } catch { toast.error('That didn’t copy. Try again.'); }
  };

  const actions = [
    { id: 'sign', label: 'Read and Sign', icon: FileSignature, main: true, hidden: !(you?.to_sign && job.link), onClick: () => navigate(`/j/${job.link}/sign`) },
    { id: 'dashboard', label: 'Open the Dashboard', icon: LayoutDashboard, main: !you?.to_sign, hidden: !job.role, onClick: dashboard },
    { id: 'copy', label: 'Copy Job Link', icon: Send, hidden: !(job.role === 'owner' && job.link), onClick: copy },
    { id: 'day', label: 'Open Shoot Day', icon: CalendarClock, hidden: job.call_sheet.length === 0, onClick: () => navigate(`/jobs/${slug}/day`) },
  ];

  // The day alone is the big number: "31 May" is too wide for a phone's column.
  const [remindDay, remindMonth] = day(job.renewal?.remind_on).split(' ');

  return (
    <AppPage image={P('beach')}>
      <PageTop
        compact
        eyebrow={[job.kind, job.shoot_on && day(job.shoot_on), job.location].filter(Boolean).join(' · ') || 'Your work'}
        title={`${job.name}.`}
        lead={job.brief || (you ? 'Your part in this job: the licence, your fee and the shoot day.' : 'The plan, the licence and the payments, in one place.')}
        actions={<Actions actions={actions} />}
        stats={[
          team ? [job.signed ? `${job.signed.count} of ${job.signed.of}` : '–', '', 'signed'] : [you?.signed_at ? 'Signed' : you?.to_sign ? 'To sign' : '–', '', 'your licence'],
          ...(months(w.usage_starts_on, w.usage_ends_on) ? [[months(w.usage_starts_on, w.usage_ends_on), '', 'months licensed']] : []),
          ...(job.renewal ? [[remindDay, '', `${remindMonth} reminder`]] : []),
        ]}
      />
      <Container as="section" className="pb-20">
        <JobParts job={job} />
      </Container>
      <PhoneActions actions={actions} />
    </AppPage>
  );
}

/** The licence and the money, a part at a time: the parts on the left, the chosen one on the right. */
function JobParts({ job }) {
  const w = job.work || {};
  const { you, team } = job;
  const [tone, label] = workTag(job);
  const open = job.extras.filter((e) => e.status !== 'clear');
  const card = (rest) => <ShowcaseCard {...rest} />;
  const parts = [
    { id: 'allows', name: 'What It Allows', note: 'Where it runs, and for how long', icon: ScrollText, render: () => card({
      image: P('beach'), meta: 'The licence', title: 'What it allows.', tag: <Pill tone={job.version ? 'ok' : 'info'}>{job.version ? `Version ${job.version}` : 'Not agreed yet'}</Pill>,
      children: (<>
        {w.platforms?.length ? (
          <ul className="space-y-2 text-sm leading-relaxed text-body">{[...releaseLines(w, you || {}, you?.ai_copies), ...usageLines(w)].map((t) => <li key={t}>{t}</li>)}</ul>
        ) : <p className="text-sm text-soft">Not agreed yet. It goes into the licence before anyone signs.</p>}
        {/* TODO(legal review): who issues the licence (Mkreativity or an advocate's practice) and its template. */}
        <p className="border-t border-white/10 pt-4 text-sm leading-relaxed text-soft">
          {job.licence_number && <>Licence number <span className="font-semibold text-ink">{job.licence_number}</span>. Anyone about to run the work can check it. <Link to={`/verify/${job.licence_number}`} className="text-accent underline underline-offset-4">See what they see</Link>. </>}
          The licence wording is a draft until the legal review. Each signature still holds the time, the device and a fingerprint of what was signed.
        </p>
      </>),
    }) },
    { id: 'people', name: 'The People', note: 'Who signs, and who has', icon: Users, render: () => card({
      image: P('hero'), meta: 'Faces, voices, names', title: 'The people.', tag: <Pill tone={tone}>{label}</Pill>,
      children: <p className="text-sm leading-relaxed text-body">{team ? (job.signed ? `Version ${job.version}: ${job.signed.count} of ${job.signed.of} have signed.` : 'No version to sign yet. Make one on the dashboard’s Signing page.')
        : you.signed_at ? `You signed version ${job.version} on ${day(you.signed_at)}.` : you.to_sign ? `Version ${job.version} is waiting for your signature.` : 'The licence isn’t ready to sign yet.'}</p>,
    }) },
    { id: 'extras', name: 'The Extras', note: 'Music, places and artwork', icon: Music, render: () => card({
      image: P('music'), meta: 'Music, places, art', title: 'The extras.', tag: <Pill tone={open.length ? 'wait' : 'ok'}>{open.length ? `${open.length} to clear` : 'Cleared'}</Pill>,
      children: job.extras.length ? (<>
        <div>{job.extras.map((e) => (
          <Row key={`${e.kind}${e.name}`} k={extraKind(e.kind)} v={<span className="flex items-center justify-between gap-3">{e.name}<Pill tone={EXTRA_STATUS[e.status]?.tone}>{EXTRA_STATUS[e.status]?.label}</Pill></span>} />
        ))}</div>
        <p className="text-sm text-soft">{open.length ? `${open.length} still to clear before anyone signs.` : 'Each one cleared, with proof kept on the job.'}</p>
      </>) : <p className="text-sm text-soft">No music, places or artwork to clear.</p>,
    }) },
    { id: 'renewal', name: 'Renew Usage Licence', note: 'The reminder, and what it pays', icon: RefreshCw, render: () => card({
      image: P('billboard'), meta: 'Renewals', title: 'Renewing.', tag: <Pill tone={job.renewal?.reminded_at ? 'ok' : 'info'}>{job.renewal?.reminded_at ? 'Reminded' : job.renewal ? 'Reminder set' : 'After signing'}</Pill>,
      children: <p className="text-sm leading-relaxed text-body">{job.renewal
        ? `Both sides are reminded on ${day(job.renewal.remind_on)}.${job.renewal.percent != null ? ` Renewal at ${job.renewal.percent}%${you?.renewal_fee != null ? `: ${kes(you.renewal_fee)} to you` : ''}.` : ' A renewal is agreed afresh.'}`
        : 'Once the licence is signed, both sides are reminded a month before it ends.'}</p>,
    }) },
    job.mood?.items.length > 0 && { id: 'mood', name: 'The Mood Board', note: 'The look of the work', icon: Image, render: () => <Mood job={job} /> },
    you?.payment && { id: 'fee', name: 'Your Fee', note: 'What reaches you, and when', icon: Wallet, render: () => <YourFee slug={job.slug} you={you} /> },
    team && { id: 'payments', name: 'Payments', note: 'Who has been paid', icon: Banknote, render: () => <TeamPayments team={team} /> },
  ].filter(Boolean);

  // A link can open a part: "#extras", and "#mpesa" for the number on your fee.
  const { hash } = useLocation();
  const asked = hash === '#mpesa' ? 'fee' : hash.slice(1);
  const [active, setActive] = useState(() => (parts.some((p) => p.id === asked) ? asked : parts[0].id));
  // On a phone the parts are a row: keep the open one in view.
  const row = useRef(null);
  useEffect(() => {
    const list = row.current?.querySelector('[role="tablist"]');
    const tab = list?.querySelector('[aria-selected="true"]');
    if (tab) list.scrollLeft = tab.offsetLeft - 16;
  }, [active]);
  return <div ref={row}><ShowcaseRow label="This job" heading={<Eyebrow>What the licence covers</Eyebrow>} items={parts} value={active} onChange={setActive} /></div>;
}

function YourFee({ slug, you }) {
  const tag = paymentTag(you);
  return (
    <ShowcaseCard image={P('creator')} meta="Paid to you directly" title="Your fee." tag={tag && <Pill tone={tag[0]}>{tag[1]}</Pill>}>
      <div>
      <Row k="Day rate" v={kes(you.day_rate)} />
      <Row k="Usage fee" v={kes(you.usage_fee)} />
      {you.renewal_fees > 0 && <Row k="Renewals" v={kes(you.renewal_fees)} />}
      {you.tax_percent > 0 && <Row k={`Tax deducted (${you.tax_percent}%)`} v={kes(you.tax_amount)} />}
      <Row k="You receive" v={`${kes(you.net_fee)}${you.pay_by ? ` by ${day(you.pay_by)}` : ''}`} />
      {you.paid > 0 && you.paid < you.net_fee && <Row k="Paid so far" v={kes(you.paid)} />}
      </div>
      <p className="text-xs text-muted">The brand pays you directly. Mkreativity never holds money.</p>
      <Mpesa slug={slug} you={you} />
    </ShowcaseCard>
  );
}

/** Your M-Pesa number on this job: yours to give, for the brand to pay you directly. */
function Mpesa({ slug, you }) {
  const queryClient = useQueryClient();
  const [number, setNumber] = useState(you.mpesa || '');
  const save = useMutation({
    mutationFn: () => api.put(`/work/${slug}/mpesa`, { number }),
    onSuccess: (res) => {
      setNumber(res.data?.mpesa || number); // as it's kept: "0722 000 111"
      toast.success(res.message || 'Saved');
      queryClient.invalidateQueries({ queryKey: ['work'] });
    },
  });
  const changed = number.trim() !== (you.mpesa || '');
  return (
      <form id="mpesa" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="max-w-md scroll-mt-[45vh] space-y-4 border-t border-white/10 pt-5">
        <Field id="mpesa-number" type="tel" inputMode="tel" autoComplete="tel" label="Your M-Pesa number" placeholder="0712 345 678"
          value={number} onChange={(e) => setNumber(e.target.value)} required
          error={save.error?.response?.data?.errors?.number?.[0] || save.error?.response?.data?.message}
          hint="The brand pays you on this number, directly. Only you, the job’s owners and those they let see the fees can read it." />
        <Btn type="submit" disabled={save.isPending || !changed}>{you.mpesa ? 'Change it' : 'Save it'}</Btn>
      </form>
  );
}

function TeamPayments({ team }) {
  const paid = team.people.filter((p) => p.payment);
  return (
    <ShowcaseCard image={P('creator')} meta="From the brand, directly" title="Payments.">
      <div>
      {paid.length === 0 ? <p className="text-sm text-soft">Nobody to pay yet.</p> : paid.map((p) => {
        const [t, l] = paymentTag(p);
        return (
          <div key={p.name} className="flex items-center justify-between gap-3 border-b border-white/10 py-3 text-sm last:border-0">
            <span className="min-w-0 text-body">{p.name}<span className="text-muted"> · {partLabel(p.part)}{team.sees_fees ? ` · ${kes(p.net_fee)}` : ''}</span></span>
            <Pill tone={t}>{l}</Pill>
          </div>
        );
      })}
      </div>
      {!team.sees_fees && <p className="text-xs text-muted">Amounts are shown to the people the job’s owner allows. You can ask on the dashboard’s People and Fees page.</p>}
    </ShowcaseCard>
  );
}

/**
 * The job's mood board (photos through the job's link), and for a model,
 * creator or crew member, saying you've seen it, which whoever runs the job
 * sees. Something new on the board asks you to look again.
 */
function Mood({ job }) {
  const queryClient = useQueryClient();
  const seen = useMutation({
    mutationFn: () => api.post(`/work/${job.slug}/mood-seen`),
    onSuccess: (res) => {
      toast.success(res.message || 'Thanks');
      queryClient.invalidateQueries({ queryKey: ['work', job.slug] });
    },
  });
  const m = job.mood;
  return (
    <ShowcaseCard image={P('rooftop')} meta="The look of the work" title="The mood board." tag={m.asked && <Pill tone={m.up_to_date ? 'ok' : 'wait'}>{m.up_to_date ? `Seen, ${day(m.seen_at)}` : m.seen_at ? 'New since you looked' : 'Have a look'}</Pill>}>
      {job.link
        ? <MoodView items={m.items} boards={m.boards} photoUrl={(i) => apiUrl(`/link/${job.link}/mood/${i.id}?v=${i.photo_version}`)} />
        : <p className="text-sm text-soft">{m.items.length} on the board. Open it from the job’s dashboard.</p>}
      {m.asked && !m.up_to_date && <Btn onClick={() => seen.mutate()} disabled={seen.isPending}>I’ve seen it</Btn>}
    </ShowcaseCard>
  );
}
