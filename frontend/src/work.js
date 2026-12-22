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

/** What a job's summary says, as rows: only what is known. */
export function workRows(job) {
  const role = { owner: 'You own it', editor: 'You edit it', viewer: 'You can view it' }[job.role];
  const part = job.you && `You’re the ${PARTS.find((p) => p.value === job.you.part)?.one || job.you.part}`;
  return [
    ['Where', job.location],
    ['Shoot day', job.shoot_on && day(job.shoot_on)],
    ['Licence', !job.version ? 'Not ready to sign yet' : `Version ${job.version}${job.ends_on ? `, until ${day(job.ends_on)}` : ''}`],
    ['Signed', job.signed ? `${job.signed.count} of ${job.signed.of}` : job.you?.signed_at ? `You signed on ${day(job.you.signed_at)}` : job.you?.to_sign && 'Waiting for your signature'],
    ['Your part', [role, part].filter(Boolean).join('. ')],
  ].filter(([, v]) => v);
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

