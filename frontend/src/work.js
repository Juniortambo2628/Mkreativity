import { day, PARTS } from './format';

/**
 * Your work: how each job reads on its card (the tag and the line under the
 * title), and the line at the top of the page. The server gives the facts
 * (GET /work); the words are here, so they read the same everywhere.
 */

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const count = (n) => WORDS[n] ?? String(n);
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** The status tag on a job's card: [tone, label]. The most pressing thing first. */
export function workTag(job) {
  if (job.you?.to_sign) return ['wait', 'Your signature'];
  if (job.shoot_in === 0) return ['info', 'Shoot today'];
  if (job.shoot_in === 1) return ['info', 'Shoot tomorrow'];
  if (job.version && job.days_left != null && job.days_left < 0) return ['info', 'Licence ended'];
  if (job.version && job.days_left != null && job.days_left <= 30) return ['wait', job.days_left === 0 ? 'Ends today' : `Ends in ${days(job.days_left)}`];
  if (!job.version) return job.extras_open > 0 ? ['wait', 'Extras to clear'] : ['info', 'Not signed yet'];
  if (job.signed && job.signed.count < job.signed.of) return ['wait', `${job.signed.count} of ${job.signed.of} signed`];
  return ['ok', job.you && !job.role ? 'Signed' : 'Everyone signed'];
}

/** The line under a job's title: what and where, the licence, and your part in it. */
export function workLine(job) {
  const what = [job.kind, job.location && `in ${job.location}`].filter(Boolean).join(' ');
  const licence = job.version && job.ends_on ? `licence until ${day(job.ends_on)}` : 'the licence isn’t ready to sign yet';
  const part = job.you ? `you’re the ${PARTS.find((p) => p.value === job.you.part)?.one || job.you.part}` : null;
  return [what, licence, part].filter(Boolean).join(' · ').replace(/^./, (c) => c.toUpperCase());
}

/** The line at the top of Your work. */
export function workLead(stats, jobs) {
  if (!jobs.length) return 'Jobs you run, and jobs you sign from a link, show up here.';
  const parts = [`${count(jobs.length)} ${jobs.length === 1 ? 'job' : 'jobs'} on the go.`];
  const also = [];
  if (stats.to_sign) also.push(`${count(stats.to_sign).toLowerCase()} ${stats.to_sign === 1 ? 'is' : 'are'} waiting for your signature`);
  if (stats.renewals_due) also.push(`${count(stats.renewals_due).toLowerCase()} ${stats.renewals_due === 1 ? 'licence ends' : 'licences end'} within a month`);
  if (also.length) parts.push(`${also.join(', and ').replace(/^./, (c) => c.toUpperCase())}.`);
  return parts.join(' ');
}

/** A call-sheet time ("2027-01-03T07:30", Kenyan time) as a moment, wherever the phone is. */
export const kenyan = (t) => (t ? new Date(`${t.length === 16 ? `${t}:00` : t}+03:00`) : undefined);

/** How a payment stands, as a short tag (the dashboard's Payments page says the same). */
export function paymentTag(p) {
  if (p.payment === 'paid') return ['ok', 'Paid'];
  if (p.payment === 'overdue') return ['risk', `Overdue since ${day(p.pay_by)}`];
  if (p.payment === 'part-paid') return ['wait', p.pay_by ? `Part paid, rest by ${day(p.pay_by)}` : 'Part paid'];
  if (p.payment === 'due') return ['wait', `Due ${day(p.pay_by)}`];
  if (p.payment === 'no-date') return ['info', 'No date yet'];
  return null;
}

