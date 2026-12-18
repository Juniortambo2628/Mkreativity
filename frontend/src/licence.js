import { day, list, partLabel } from './format';

// Paid again on renewal: the whole fee (day rate and usage fee, before tax) times the agreed percentage.
export const renewalFee = (fee, percent) => (percent == null ? null : Math.round(((Number(fee) || 0) * percent) / 100));

/**
 * What a licence version says about the work, in plain sentences: where it
 * may run, for how long, exclusivity, and renewing. Used on the job's link and on the
 * signing page. Not the licence wording (that waits on the legal review).
 */
export function usageLines(work = {}) {
  const lines = [];
  if (work.platforms?.length) lines.push(`The work may run on ${list(work.platforms)}${work.paid_promotion ? ', including paid adverts' : ', without paid adverts'}.`);
  if (work.countries?.length) lines.push(`In ${list(work.countries)}.`);
  if (work.usage_starts_on && work.usage_ends_on) lines.push(`From ${day(work.usage_starts_on)} until ${day(work.usage_ends_on)}. After that it comes down unless it’s renewed.`);
  lines.push(work.exclusive ? 'While it runs, you don’t work for similar brands.' : 'You may work for other brands.');
  if (work.usage_ends_on) {
    lines.push(work.renewal_percent != null
      ? `A month before it ends, everyone on the job is reminded. Renewing pays each person ${work.renewal_percent}% of their whole fee again.`
      : 'A month before it ends, everyone on the job is reminded. A renewal is agreed afresh.');
  }
  return lines;
}

/** The brand and any agency: who the licence is with. */
export const PAYERS = ['brand', 'agency'];

/** The kinds of extra (the server's Extra::KINDS). */
export const EXTRA_KINDS = [
  { value: 'music', label: 'Music' },
  { value: 'place', label: 'A place' },
  { value: 'artwork', label: 'Artwork' },
];
export const extraKind = (k) => EXTRA_KINDS.find((x) => x.value === k)?.label || k;

/** How an extra stands, and the status tag's tone for it (the server's Extra::STATUSES). */
export const EXTRA_STATUS = {
  clear: { tone: 'ok', label: 'Clear', hint: 'Allowed, and the proof is attached.' },
  ask: { tone: 'wait', label: 'Ask', hint: 'Not cleared yet: ask whose it is.' },
  replace: { tone: 'risk', label: 'Replace', hint: 'Can’t be used: swap it for something else.' },
};

/** Who chose an extra, as a signer is shown it: a name for the parties and themselves, otherwise the part. */
export function chosenBy(c) {
  if (!c) return '';
  return c.name ? `Chosen by ${c.name}` : `Chosen by the ${partLabel(c.part).toLowerCase()}`;
}

/** What can be recorded of someone, for their release (the server's JobPerson::MEDIA), and how each reads in a sentence. */
export const MEDIA = [
  { value: 'photo', label: 'Photos', phrase: 'photos of you' },
  { value: 'video', label: 'Video', phrase: 'video of you' },
  { value: 'voice', label: 'Voice', phrase: 'your voice' },
  { value: 'name', label: 'Their name', phrase: 'your name' },
];
const mediaOf = (values) => MEDIA.filter((m) => (values || []).includes(m.value));

/** A person's release in a few words, for lists: "Photos and name · No AI copies". */
export function releaseSummary(p = {}) {
  const media = mediaOf(p.media);
  if (!media.length) return p.ai_copies ? 'AI copies: yes' : '';
  return `${list(media.map((m, i) => (i ? m.label.toLowerCase() : m.label)))} · ${p.ai_copies ? 'AI copies: yes' : 'No AI copies'}`;
}

/**
 * Someone's release, in plain sentences: what the work is for, what is
 * recorded of them, and AI copies (none unless they said yes). Where and
 * for how long are the usage lines. Not the release wording, which waits
 * on the legal review.
 */
export function releaseLines(work = {}, you = {}) {
  const lines = [];
  if (work.purpose) lines.push(`What it’s for: ${work.purpose.replace(/\.$/, '')}.`);
  const media = mediaOf(you.media);
  if (media.length) {
    const said = list(media.map((m) => m.phrase));
    lines.push(`What’s recorded: ${said}.`);
    lines.push(you.ai_copies ? 'You’ve said yes to AI copies of your face or voice.' : 'No AI copies of your face or voice.');
  }
  return lines;
}
