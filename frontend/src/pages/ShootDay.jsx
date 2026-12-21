import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CompanionPage, Notices, NowNext, TaskList, getLiveStatus, useNow } from '@okjt/companion';
import api from '../services/api';
import { Btn, Frost, Phone } from '../components/Parts.jsx';
import { P } from '../photos.js';
import { day, kes, partLabel, time } from '../format';
import { openWorkspace } from '../workspace';
import { download } from '../download';
import { kenyan } from '../work';

// The kit's task list renders links with `href`; the app routes with react-router.
const RouterLink = ({ href, ...rest }) => <Link to={href} {...rest} />;
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/** What you have to do on the day: as someone in the job, or as the team running it. */
export function shootTasks(job, { dashboard } = {}) {
  const tasks = [];
  if (job.you) {
    // Only once there's a version with you in it: then it's to sign, or signed.
    if (job.you.signed_at || job.you.to_sign) {
      tasks.push({
        id: 'sign', label: 'Sign your release', steps: 3, done: !job.you.to_sign,
        description: 'Read your part and sign it with a code',
        href: `/j/${job.link}/sign`,
      });
    }
    if (job.you.payment) {
      tasks.push({
        id: 'mpesa', label: 'Confirm your M-Pesa number', steps: 1, done: !!job.you.mpesa,
        description: job.you.mpesa ? `The brand pays you on ${job.you.mpesa}` : 'The brand pays you directly',
        href: `/jobs/${job.slug}#mpesa`,
      });
      tasks.push({
        id: 'paid', label: 'Get paid', steps: 1, done: job.you.payment === 'paid',
        description: `${kes(job.you.net_fee - (job.you.paid || 0))} reaches you${job.you.pay_by ? ` by ${day(job.you.pay_by)}` : ''}, from the brand directly`,
        href: `/jobs/${job.slug}`,
      });
    }
  }
  if (job.team) {
    const s = job.signed;
    tasks.push({
      id: 'signed', label: 'Everyone signs', steps: 2, done: !!s && s.count === s.of,
      description: s ? `${s.count} of ${s.of} have signed version ${job.version}` : 'Make the licence’s first version',
      onClick: () => dashboard?.('/dashboard/signing'),
    });
    const open = job.extras.filter((e) => e.status !== 'clear').length;
    if (job.extras.length) {
      tasks.push({ id: 'extras', label: 'Clear the extras', steps: 2, done: open === 0, count: open || undefined, description: open ? 'Each one needs its proof' : undefined, onClick: () => dashboard?.('/dashboard/extras') });
    }
  }
  return tasks;
}

/**
 * Who to ask for on set: everyone on the job sees it, never the public link.
 * The number comes masked ("07** *** 902"); "Show the number" asks for the
 * full one, to call.
 */
function Contact({ slug, c }) {
  const [phone, setPhone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const who = c.role ? `${c.name}, ${c.role.toLowerCase()}` : `${c.name} (${partLabel(c.part).toLowerCase()})`;
  const show = async () => {
    setBusy(true); setFailed(false);
    try { setPhone((await api.post(`/work/${slug}/contact`)).data.phone); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return (
    <>
      Contact on set: {who},{' '}
      {phone
        ? <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="font-semibold underline underline-offset-4">{phone}</a>
        : <span className="font-semibold">{c.phone}</span>}
      {!phone && (
        <span className="mt-2 block">
          <button type="button" onClick={show} disabled={busy} className="font-semibold text-accent underline underline-offset-4 disabled:opacity-60">Show the number</button>
          {failed && <span className="ml-2 text-xs">That didn’t work. Try again in a moment.</span>}
        </span>
      )}
    </>
  );
}

/**
 * The shoot day, on a phone: what's on now and next (the call sheet, live),
 * what you still have to do (your M-Pesa number among it), who to call on
 * set, and the notes on the day's items.
 */
export default function ShootDay() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const now = useNow(30000);
  const { data: job, isLoading, isError } = useQuery({ queryKey: ['work', slug], queryFn: () => api.get(`/work/${slug}`).then((res) => res.data), retry: false });

  if (isLoading) return <Phone image={P('beach')} eyebrow="Shoot day" title="One moment." step="Shoot day" />;
  if (isError || !job) {
    return (
      <Phone image={P('beach')} eyebrow="Shoot day" title="Not found." step="Shoot day">
        <Frost><p className="text-sm leading-relaxed text-body">This job isn’t one of yours, or it has been closed. <Link to="/jobs" className="font-semibold text-accent hover:underline">Go to your work</Link>.</p></Frost>
      </Phone>
    );
  }

  const items = job.call_sheet.map((c) => ({ title: c.title, start: kenyan(c.starts_at), end: kenyan(c.ends_at), location: c.location || undefined, shown: new Date(c.starts_at) }));
  // Now and next go by Kenyan time; the times read as the call sheet has them
  // ("07:30"), as they do on every other page, whatever the phone's clock says.
  const status = getLiveStatus(items, now);
  const live = status.next ? { ...status, next: { ...status.next, start: status.next.shown } } : status;
  const notes = job.call_sheet.filter((c) => c.notes).map((c, i) => ({ id: `${slug}-${i}-${c.starts_at}`, title: c.notes, at: `${c.title}, ${time(c.starts_at)}` }));
  const shoot = job.shoot_on ? weekday.format(kenyan(`${job.shoot_on}T12:00`)) : null;
  const dashboard = (to) => { openWorkspace(slug); navigate(to); };

  return (
    <Phone image={P('beach')} eyebrow={[shoot, job.location].filter(Boolean).join(' · ') || job.name} title="Shoot day." step={job.name}>
      <div className="buni-companion">
        <CompanionPage
          nowNext={<NowNext items={items} status={live} notice={job.contact && <Contact slug={slug} c={job.contact} />} emptyText="The call sheet appears here once it’s written." doneText="That’s everything on the call sheet." />}
          tasks={<TaskList tasks={shootTasks(job, { dashboard })} linkAs={RouterLink} title="Your tasks" emptyText="Nothing to do. Enjoy the shoot." />}
          notices={<Notices notices={notes} title="On the day" emptyText="No notes on the call sheet." storageKey={`mkreativity-day-${slug}`} />}
        />
      </div>
      {(job.call_sheet.length > 0 || job.shoot_on) && <AddToCalendar slug={slug} />}
      <p className="px-2 pt-2 text-center text-xs text-muted"><Link to={`/jobs/${slug}`} className="hover:text-body">Back to {job.name}</Link></p>
    </Phone>
  );
}

/** The call sheet in your own calendar: a file your phone or laptop opens. The contact's number stays masked. */
function AddToCalendar({ slug }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = async () => {
    setBusy(true); setFailed(false);
    try { await download(`/work/${slug}/calendar`, `${slug}-shoot-day.ics`); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return (
    <Frost className="mt-3">
      <Btn variant="glass" className="w-full !py-3.5" onClick={save} disabled={busy}>Add the shoot day to your calendar</Btn>
      <p className={`mt-2 text-center text-xs ${failed ? 'text-[#f6b8a8]' : 'text-muted'}`}>{failed ? 'That didn’t download. Try again in a moment.' : 'Each call time, at Kenyan time, with who to call on set.'}</p>
    </Frost>
  );
}
