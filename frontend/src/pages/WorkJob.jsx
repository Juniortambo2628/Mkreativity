import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Scale, Send } from 'lucide-react';
import { PillLink } from '@okjt/site';
import api, { apiUrl } from '../services/api';
import { AppPage, Btn, Field, Frost, MoodGrid, PageTop, PanelTitle, Pill, Row, Section } from '../components/Parts.jsx';
import { HugeCard } from '../motion.jsx';
import { P } from '../photos.js';
import { day, kes, list, partLabel } from '../format';
import { EXTRA_STATUS, extraKind, releaseLines, usageLines } from '../licence';
import { openWorkspace } from '../workspace';
import { paymentTag, workTag } from '../work';

const months = (from, to) => {
  if (!from || !to) return null;
  const a = new Date(from); const b = new Date(to);
  return Math.max(1, Math.round(((b - a) / 86400000 + 1) / 30.4));
};

/**
 * One job, signed in: what the licence covers (the people, the work, the
 * extras, renewing), the details, and the money. Someone in the job sees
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
  const [tone, label] = workTag(job);
  const open = job.extras.filter((e) => e.status !== 'clear');
  const dashboard = () => { openWorkspace(slug); navigate('/dashboard'); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/j/${job.link}`); toast.success('Link copied. Anyone with it sees the plan; names and fees stay inside.'); } catch { toast.error('That didn’t copy. Try again.'); }
  };

  return (
    <AppPage image={P('beach')}>
      <PageTop
        eyebrow={[job.kind, job.shoot_on && day(job.shoot_on), job.location].filter(Boolean).join(' · ') || 'Your work'}
        title={`${job.name}.`}
        lead={job.brief || (you ? 'Your part in this job: the licence, your fee and the shoot day.' : 'The plan, the licence and the payments, in one place.')}
        actions={<>
          {you?.to_sign && job.link && <PillLink to={`/j/${job.link}/sign`} variant="light" size="lg" arrow>Read and sign</PillLink>}
          {job.role && <Btn onClick={dashboard}>Open the dashboard</Btn>}
          {job.role === 'owner' && job.link && <Btn variant="glass" onClick={copy}><Send className="h-4 w-4" aria-hidden="true" />Copy job link</Btn>}
          {job.call_sheet.length > 0 && <PillLink to={`/jobs/${slug}/day`} variant="glass" size="lg">Open shoot day</PillLink>}
        </>}
        stats={[
          team ? [job.signed ? `${job.signed.count} of ${job.signed.of}` : '–', '', 'signed'] : [you?.signed_at ? 'Signed' : you?.to_sign ? 'To sign' : '–', '', 'your licence'],
          ...(months(w.usage_starts_on, w.usage_ends_on) ? [[months(w.usage_starts_on, w.usage_ends_on), '', 'months licensed']] : []),
          ...(job.renewal ? [[day(job.renewal.remind_on).replace(/ \d{4}$/, ''), '', 'reminder']] : []),
        ]}
      />

      <Section eyebrow="What the licence covers">
        <div className="grid gap-4 lg:grid-cols-2">
          <HugeCard image={P('hero')} n={1} meta={['Faces, voices, names']} title="The people"
            text={team ? (job.signed ? `Version ${job.version}: ${job.signed.count} of ${job.signed.of} have signed.` : 'No version to sign yet. Make one on the dashboard’s Signing page.')
              : you.signed_at ? `You signed version ${job.version} on ${day(you.signed_at)}.` : you.to_sign ? `Version ${job.version} is waiting for your signature.` : 'The licence isn’t ready to sign yet.'}
            top={<Pill tone={tone}>{label}</Pill>} />
          <HugeCard image={P('beach')} n={2} meta={['Where it runs']} title="The work"
            text={w.platforms?.length ? `${list(w.platforms)}${w.paid_promotion ? ', with paid adverts' : ''}${w.usage_ends_on ? `, until ${day(w.usage_ends_on)}` : ''}.` : 'Where the work may run isn’t agreed yet.'}
            top={<Pill tone={job.version ? 'ok' : 'info'}>{job.version ? `Version ${job.version}` : 'Not agreed yet'}</Pill>} />
          <HugeCard image={P('music')} n={3} meta={['Music, places, art']} title="The extras"
            text={job.extras.length ? `${list(job.extras.map((e) => e.name))}.${open.length ? ` ${open.length} still to clear.` : ' Each one cleared, with proof kept on the job.'}` : 'No music, places or artwork to clear.'}
            top={<Pill tone={open.length ? 'wait' : 'ok'}>{open.length ? `${open.length} to clear` : 'Cleared'}</Pill>} />
          <HugeCard image={P('billboard')} n={4} meta={['Renewals']} title="Renew Usage Licence"
            text={job.renewal
              ? `Both sides are reminded on ${day(job.renewal.remind_on)}.${job.renewal.percent != null ? ` Renewal at ${job.renewal.percent}%${you?.renewal_fee != null ? `: ${kes(you.renewal_fee)} to you` : ''}.` : ' A renewal is agreed afresh.'}`
              : 'Once the licence is signed, both sides are reminded a month before it ends.'}
            top={<Pill tone={job.renewal?.reminded_at ? 'ok' : 'info'}>{job.renewal?.reminded_at ? 'Reminded' : job.renewal ? 'Reminder set' : 'After signing'}</Pill>} />
        </div>
      </Section>

      <Section eyebrow="The details">
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Frost>
            <PanelTitle className="mb-3">What the licence allows</PanelTitle>
            {w.platforms?.length ? (
              <ul className="space-y-2 text-sm leading-relaxed text-body">{[...releaseLines(w, job.you || {}, job.you?.ai_copies), ...usageLines(w)].map((t) => <li key={t}>{t}</li>)}</ul>
            ) : <p className="text-sm text-soft">Not agreed yet. It goes into the licence before anyone signs.</p>}
            {job.extras.length > 0 && (
              <div className="mt-4">
                {job.extras.map((e) => (
                  <Row key={`${e.kind}${e.name}`} k={extraKind(e.kind)} v={<span className="flex items-center justify-between gap-3">{e.name}<Pill tone={EXTRA_STATUS[e.status]?.tone}>{EXTRA_STATUS[e.status]?.label}</Pill></span>} />
                ))}
              </div>
            )}
          </Frost>
          <div className="grid content-start gap-4">
            <Frost>
              <div className="flex items-start gap-3">
                <Scale className="mt-1 h-6 w-6 shrink-0 text-accent" aria-hidden="true" />
                <div>
                  {/* TODO(legal review): who issues the licence (Mkreativity or an advocate's practice) and its template. */}
                  <PanelTitle>The wording</PanelTitle>
                  <p className="mt-2 text-sm leading-relaxed text-soft">The licence wording is a draft until the legal review. Each signature still holds the time, the device and a fingerprint of what was signed.</p>
                  {job.licence_number && (
                    <p className="mt-3 text-sm leading-relaxed text-soft">
                      Licence number <span className="font-semibold text-ink">{job.licence_number}</span>. Anyone about to run the work can check it.{' '}
                      <Link to={`/verify/${job.licence_number}`} className="text-accent underline underline-offset-4">See what they see</Link>
                    </p>
                  )}
                </div>
              </div>
            </Frost>
            {job.mood?.items.length > 0 && <Mood job={job} />}
            {you && you.payment && <YourFee you={you} />}
            {you && you.payment && <Mpesa slug={job.slug} you={you} />}
            {team && <TeamPayments team={team} />}
          </div>
        </div>
      </Section>
    </AppPage>
  );
}

function YourFee({ you }) {
  const tag = paymentTag(you);
  return (
    <Frost>
      <div className="mb-3 flex items-center justify-between gap-3"><PanelTitle>Your fee</PanelTitle>{tag && <Pill tone={tag[0]}>{tag[1]}</Pill>}</div>
      <Row k="Day rate" v={kes(you.day_rate)} />
      <Row k="Usage fee" v={kes(you.usage_fee)} />
      {you.renewal_fees > 0 && <Row k="Renewals" v={kes(you.renewal_fees)} />}
      {you.tax_percent > 0 && <Row k={`Tax deducted (${you.tax_percent}%)`} v={kes(you.tax_amount)} />}
      <Row k="You receive" v={`${kes(you.net_fee)}${you.pay_by ? ` by ${day(you.pay_by)}` : ''}`} />
      {you.paid > 0 && you.paid < you.net_fee && <Row k="Paid so far" v={kes(you.paid)} />}
      <p className="mt-3 text-xs text-muted">The brand pays you directly. Mkreativity never holds money.</p>
    </Frost>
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
    <Frost>
      <form id="mpesa" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="scroll-mt-28 space-y-4">
        <Field id="mpesa-number" type="tel" inputMode="tel" autoComplete="tel" label="Your M-Pesa number" placeholder="0712 345 678"
          value={number} onChange={(e) => setNumber(e.target.value)} required
          error={save.error?.response?.data?.errors?.number?.[0] || save.error?.response?.data?.message}
          hint="The brand pays you on this number, directly. Only you, the job’s owners and those they let see the fees can read it." />
        <Btn type="submit" disabled={save.isPending || !changed}>{you.mpesa ? 'Change it' : 'Save it'}</Btn>
      </form>
    </Frost>
  );
}

function TeamPayments({ team }) {
  const paid = team.people.filter((p) => p.payment);
  return (
    <Frost>
      <PanelTitle className="mb-3">Payments</PanelTitle>
      {paid.length === 0 ? <p className="text-sm text-soft">Nobody to pay yet.</p> : paid.map((p) => {
        const [t, l] = paymentTag(p);
        return (
          <div key={p.name} className="flex items-center justify-between gap-3 border-b border-white/10 py-3 text-sm last:border-0">
            <span className="min-w-0 text-body">{p.name}<span className="text-muted"> · {partLabel(p.part)}{team.sees_fees ? ` · ${kes(p.net_fee)}` : ''}</span></span>
            <Pill tone={t}>{l}</Pill>
          </div>
        );
      })}
      {!team.sees_fees && <p className="mt-3 text-xs text-muted">Amounts are shown to the people the job’s owner allows. You can ask on the dashboard’s People and fees page.</p>}
    </Frost>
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
    <Frost>
      <div className="mb-3 flex items-center justify-between gap-3">
        <PanelTitle>The mood board</PanelTitle>
        {m.asked && <Pill tone={m.up_to_date ? 'ok' : 'wait'}>{m.up_to_date ? `Seen, ${day(m.seen_at)}` : m.seen_at ? 'New since you looked' : 'Have a look'}</Pill>}
      </div>
      {job.link
        ? <MoodGrid items={m.items} photoUrl={(i) => apiUrl(`/link/${job.link}/mood/${i.id}?v=${i.photo_version}`)} />
        : <p className="text-sm text-soft">{m.items.length} on the board. Open it from the job’s dashboard.</p>}
      {m.asked && !m.up_to_date && <Btn className="mt-4" onClick={() => seen.mutate()} disabled={seen.isPending}>I’ve seen it</Btn>}
    </Frost>
  );
}
