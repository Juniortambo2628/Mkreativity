import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MoodView } from '../components/MoodPiece.jsx';
import { Frost, PanelTitle, Phone, Pill, Row } from '../components/Parts.jsx';
import { EXTRA_STATUS, extraKind } from '../licence';
import { BTN } from '../ui.js';
import { P } from '../photos.js';
import api, { apiUrl } from '../services/api';
import { day, headCount, list, time } from '../format';

/**
 * A job's one shareable link (/j/:token): the brief, where the work may run,
 * the call sheet and who's on the job. Names, contacts and fees aren't shown.
 * Once there's a version of the licence, people on the job open their own
 * part and sign it from here (JobSign).
 */
export default function JobLink() {
  const { token } = useParams();
  const { data: job, isLoading, isError } = useQuery({
    queryKey: ['link', token], retry: false,
    queryFn: () => api.get(`/link/${token}`).then((res) => res.data),
  });

  if (isLoading) return <Phone image={P('beach')} eyebrow="Mkreativity" title="Opening the job…" step="Job link" />;
  if (isError || !job) {
    return (
      <Phone image={P('beach')} eyebrow="Mkreativity" title="This link doesn’t open a job." step="Job link">
        <Frost><p className="text-sm leading-relaxed text-body">It may have been replaced by a new one. Ask whoever sent it to send the link again.</p></Frost>
      </Phone>
    );
  }

  const b = job.brief || {};
  const who = headCount(job.people);
  const days = [...new Set(job.call_sheet.map((c) => day(c.starts_at)))];

  const parts = [
    b.brief && { id: 'brief', label: 'The brief', content: (
      <Frost>
        <PanelTitle className="mb-3">The brief</PanelTitle>
        <p className="whitespace-pre-line text-sm leading-relaxed text-body">{b.brief}</p>
      </Frost>
    ) },
    job.mood?.length > 0 && { id: 'mood', label: 'The mood board', content: (
      <Frost>
        <PanelTitle className="mb-3">The mood board</PanelTitle>
        <MoodView items={job.mood} boards={job.mood_boards} photoUrl={(m) => apiUrl(`/link/${token}/mood/${m.id}?v=${m.photo_version}`)} />
      </Frost>
    ) },
    { id: 'usage', label: 'Where it may run', content: (
      <Frost>
        <PanelTitle className="mb-3">Where the work may run</PanelTitle>
        {b.purpose && <Row k="What it’s for" v={b.purpose} />}
        {b.platforms?.length ? (
          <>
            <Row k="Where" v={`${list(b.platforms)}${b.paid_promotion ? '. Paid promotion allowed.' : '. No paid promotion.'}`} />
            {b.countries?.length > 0 && <Row k="Countries" v={list(b.countries)} />}
            {(b.usage_starts_on || b.usage_ends_on) && <Row k="How long" v={[b.usage_starts_on && `From ${day(b.usage_starts_on)}`, b.usage_ends_on && `until ${day(b.usage_ends_on)}`].filter(Boolean).join(' ')} />}
            <Row k="Exclusivity" v={b.exclusive ? 'Exclusive: no work for similar brands while it runs.' : 'None. You may work for other brands.'} />
          </>
        ) : <p className="text-sm text-soft">Not agreed yet. It goes into the licence before anyone signs.</p>}
      </Frost>
    ) },
    job.call_sheet.length > 0 && { id: 'call-sheet', label: 'Call sheet', content: (
      <Frost>
        <PanelTitle className="mb-3">Call sheet{days.length === 1 ? ` · ${days[0]}` : ''}</PanelTitle>
        {job.call_sheet.map((c) => (
          <Row key={`${c.starts_at}${c.title}`}
            k={`${days.length > 1 ? `${day(c.starts_at)}, ` : ''}${time(c.starts_at)}${c.ends_at ? `–${time(c.ends_at)}` : ''}`}
            v={<>{c.title}{c.location && <span className="text-muted"> · {c.location}</span>}{c.notes && <span className="mt-1 block text-muted">{c.notes}</span>}</>} />
        ))}
      </Frost>
    ) },
    job.extras?.length > 0 && { id: 'extras', label: 'The extras', content: (
      <Frost>
        <PanelTitle className="mb-3">The extras</PanelTitle>
        {job.extras.map((e) => (
          <div key={`${e.kind}${e.name}`} className="flex items-center justify-between gap-3 border-b border-white/10 py-3 text-sm last:border-0">
            <span className="min-w-0 text-ink">{e.name}<span className="text-muted"> · {extraKind(e.kind)}</span></span>
            <Pill tone={EXTRA_STATUS[e.status]?.tone}>{EXTRA_STATUS[e.status]?.label}</Pill>
          </div>
        ))}
      </Frost>
    ) },
    who && { id: 'people', label: 'Who’s on it', content: (
      <Frost>
        <PanelTitle className="mb-2">Who’s on the job</PanelTitle>
        <p className="text-sm leading-relaxed text-body">{who}. Each person sees their own fee when they open their part.</p>
      </Frost>
    ) },
    { id: 'sign', label: 'Sign', content: (
      <Frost>
        <PanelTitle className="mb-2">{job.signing?.version ? 'Are you on this job?' : 'Signing'}</PanelTitle>
        {job.signing?.version ? (
          <>
            <p className="text-sm leading-relaxed text-body">Open your own part with a code sent to your email: what you’re agreeing to and your fee. Then sign it on your phone.</p>
            <Link to={`/j/${token}/sign`} className={`${BTN} okjt-pill-light mt-5 w-full !py-3.5`}>Open my part and sign</Link>
          </>
        ) : <p className="text-sm leading-relaxed text-body">The licence isn’t ready to sign yet. Whoever runs the job will tell you when it is.</p>}
      </Frost>
    ) },
  ].filter(Boolean);

  return <Phone image={P('beach')} eyebrow={[b.kind, b.shoot_on && day(b.shoot_on), b.location].filter(Boolean).join(' · ') || 'Your job'} title={`${job.name}.`} brand={job.brand} step="Job link" parts={parts} />;
}
