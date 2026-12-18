import { day, list } from './format';

/**
 * What a licence version says about the work, in plain sentences: where it
 * may run, for how long, and exclusivity. Used on the job's link and on the
 * signing page. Not the licence wording (that waits on the legal review).
 */
export function usageLines(work = {}) {
  const lines = [];
  if (work.platforms?.length) lines.push(`The work may run on ${list(work.platforms)}${work.paid_promotion ? ', including paid adverts' : ', without paid adverts'}.`);
  if (work.countries?.length) lines.push(`In ${list(work.countries)}.`);
  if (work.usage_starts_on && work.usage_ends_on) lines.push(`From ${day(work.usage_starts_on)} until ${day(work.usage_ends_on)}. After that it comes down unless it’s renewed.`);
  lines.push(work.exclusive ? 'While it runs, you don’t work for similar brands.' : 'You may work for other brands.');
  return lines;
}

/** The brand and any agency: who the licence is with. */
export const PAYERS = ['brand', 'agency'];
