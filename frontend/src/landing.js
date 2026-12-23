import { P } from './photos.js';
import { PARTS, STEPS } from './story.js';

/*
 * The landing pages in the top bar: how it works, and one for each kind of
 * person on a job. Each is the home page's hero, the questions people ask
 * (TallPairs), how a job runs from their side (CardRail), the parts of the app to try on a
 * phone (`tour`, TourCards) and a closing card.
 * Everything said here is what the app does today.
 */
const START = { to: '/sign-up', label: 'Start a job' };
const PHONE = { to: '/demo/sign', label: 'See it on a phone' };
const NOTICE = [30, '', 'days’ notice before it ends'];

export const LANDING = {
  '/how-it-works': {
    image: 'rooftop', eyebrow: 'How it works', title: 'One link,', accent: 'start to finish.',
    lead: 'A brand or organiser writes the job once: the brief, the people and their fees, the call sheet and where the work will run. Everyone on it opens the same link, reads their part and signs on their phone. Mkreativity keeps the record; the brand pays each person directly.',
    actions: [START, PHONE],
    stats: [[1, '', 'link per job'], [3, '', 'parts, one signature'], NOTICE],
    rail: { title: ['From start to finish', 'How a job runs.'], items: STEPS },
    parts: PARTS,
    pairs: {
      eyebrow: 'Who sees what',
      lead: 'Everyone works from the same plan, and each person sees only what is theirs.',
      cards: [
        { a: 'Who sees my fee?', b: 'You, and who runs the job.', tag: 'Fees', image: 'creator', fix: 'Each person sees their own fee and pay, never anyone else’s. The brand and agency don’t see the team’s fees either.' },
        { a: 'What does the link show?', b: 'The plan, not the people.', tag: 'The link', image: 'rooftop', fix: 'Anyone with the job’s link sees the brief, the usage and the call sheet. Names, contacts and fees stay inside the job.' },
        { a: 'What if the plan changes?', b: 'A new version to sign.', tag: 'Versions', image: 'sign', fix: 'A signed version never changes. Change the plan and everyone signs the new one, with a record of exactly what each person saw.' },
        { a: 'Can anyone check it?', b: 'With the licence number.', tag: 'Check', image: 'billboard', fix: 'A media house or billboard owner enters the MKR- number at /verify and sees whether the work may run, without anyone’s details.' },
      ],
    },
    tour: { title: 'Try each part yourself.', topics: ['brief', 'people', 'before', 'extras', 'sign', 'day', 'pay', 'renew'] },
    end: { eyebrow: 'Got a shoot coming up?', title: 'Start it with', accent: 'one link.', actions: [START, PHONE] },
  },

  '/models': {
    image: 'beach', eyebrow: 'For models', title: 'Know where', accent: 'your face will run.',
    lead: 'Before you arrive, your link shows the shoot, the call time, where the pictures will run and for how long, and what each part pays. You sign on your phone, and the brand pays you directly.',
    actions: [PHONE, { to: '/verify', label: 'Check a licence' }],
    stats: [[0, 'KES ', 'to sign'], [2, '', 'fees, shown apart'], NOTICE],
    pairs: {
      eyebrow: 'Your side of the job',
      lead: 'The questions you would ask on set, answered before you get there.',
      cards: [
        { a: 'Where will my photos run?', b: 'Signed before you arrive.', tag: 'Usage', image: 'billboard', fix: 'The platforms, the countries and the dates are on your licence. AI copies of you only if you tick yes.' },
        { a: 'What am I paid for?', b: 'Day rate and usage, apart.', tag: 'Fees', image: 'beach', fix: 'Your time on set and the use of your pictures are separate fees, with the 5% tax and what reaches you shown under them.' },
        { a: 'When do I get paid?', b: 'The date is on the job.', tag: 'Payment', image: 'creator', fix: 'You give your own M-Pesa number and the brand pays you directly. You hear three days before your pay-by date, and again if it passes.' },
        { a: 'What if they keep using it?', b: 'They renew, or it comes down.', tag: 'Renewals', image: 'sign', fix: 'Thirty days before your licence ends, you and the brand both hear. Renewing pays you again, at the fee agreed at the start.' },
      ],
    },
    rail: {
      title: ['Your side of a job', 'From link to paid.'],
      items: [
        { title: 'The link', who: 'From the brand', when: 'Before the shoot', text: 'Open it to see the job, the call sheet and your part.', image: 'rooftop' },
        { title: 'Sign', who: 'You', when: 'Before the shoot', text: 'Read your release and your fee, then sign with a one-time code.', image: 'sign' },
        { title: 'Shoot day', who: 'Everyone', when: 'On the day', text: 'Call times, the place and who to call on set. Add it to your calendar.', image: 'beach' },
        { title: 'Paid', who: 'The brand pays you', when: 'Date agreed', text: 'Straight to your M-Pesa number. Mkreativity never holds the money.', image: 'creator' },
        { title: 'Tax time', who: 'You', when: 'Each year', text: 'Download your earnings with the tax withheld and each certificate, set out for your return.', image: 'hero' },
      ],
    },
    tour: { title: 'See it before you sign up.', topics: ['sign', 'day', 'pay', 'renew'] },
    end: { eyebrow: 'Got a link from a brand?', title: 'Open it,', accent: 'then sign.', actions: [{ to: '/jobs', label: 'Your work' }, PHONE] },
  },

  '/creators': {
    image: 'creator', eyebrow: 'For creators', title: 'Brand deals,', accent: 'in plain words.',
    lead: 'The brand, the agency and you on one link: what you’ll make, where it runs and until when, and what you’re paid and by when. Your content keeps an end date, and the brand renews to keep using it.',
    actions: [PHONE, { to: '/check', label: 'Check a brand contract' }],
    stats: [[3, '', 'parties, one link'], [1, '', 'end date on your licence'], [0, 'KES ', 'held by Mkreativity']],
    pairs: {
      eyebrow: 'Before you post',
      lead: 'Most brand deals arrive as a chat. Here they arrive as a plan you can read and sign.',
      cards: [
        { a: 'How long can they use it?', b: 'Until the date you agree.', tag: 'Usage', image: 'billboard', fix: 'Many platform terms never end. Your licence names the platforms, the countries and an end date, and renewing pays you again.' },
        { a: 'Can I use this song?', b: 'Checked first.', tag: 'Music', image: 'music', fix: 'Every track, place and artwork in your video is marked clear, ask or replace, with proof, before a version goes out to sign.' },
        { a: 'Who pays me?', b: 'It’s on the job.', tag: 'Payment', image: 'creator', fix: 'The brand and the agency are both named, with your fee, the tax and your pay-by date. You hear when it’s close and when it passes.' },
        { a: 'What about tax?', b: 'Ready for your return.', tag: 'Tax', image: 'sign', fix: 'Your earnings download lists each payment, who paid it, their KRA PIN, the tax withheld and the certificate number.' },
      ],
    },
    rail: {
      title: ['Your side of a deal', 'From brief to renewal.'],
      items: [
        { title: 'The brief', who: 'Brand or agency', when: 'First message', text: 'What you’ll make, where it runs and until when, in one link.', image: 'rooftop' },
        { title: 'Your part', who: 'You', when: 'Before you agree', text: 'Your fee, your release and the extras in your video, in plain words.', image: 'creator' },
        { title: 'Sign', who: 'You', when: 'Before you post', text: 'On your phone, with a one-time code. You keep a copy.', image: 'sign' },
        { title: 'Paid', who: 'The brand pays you', when: 'Date agreed', text: 'Paid to you directly, and recorded on the job.', image: 'beach' },
        { title: 'Renewal', who: 'Both sides', when: '30 days out', text: 'The brand renews at the agreed fee, or the content comes down.', image: 'billboard' },
      ],
    },
    tour: { title: 'See it before you sign up.', topics: ['sign', 'extras', 'pay', 'renew'] },
    end: { eyebrow: 'Got a brand deal on the table?', title: 'Read it,', accent: 'then sign.', actions: [PHONE, { to: '/check', label: 'Check a brand contract' }] },
  },

  '/organisers': {
    image: 'billboard', eyebrow: 'For organisers and brands', title: 'Every yes,', accent: 'in one place.',
    lead: 'Write the job once: the brief, the people and their fees, the call sheet and where the work will run. Everyone signs on their phone, and you keep the proof, the payments and the renewal dates together.',
    actions: [START, PHONE],
    stats: [[1, '', 'link per job'], [3, '', 'parts, one signature'], NOTICE],
    pairs: {
      eyebrow: 'Run it properly',
      lead: 'The parts of a shoot that usually live in chats, kept on the job.',
      cards: [
        { a: 'Did everyone agree?', b: 'Signed, with proof.', tag: 'Signatures', image: 'sign', fix: 'Each signature keeps who, when, the device and a fingerprint of exactly what they saw. Remind anyone who hasn’t signed in one tap.' },
        { a: 'Is the music cleared?', b: 'Before it goes out.', tag: 'Extras', image: 'music', fix: 'Each track, place and artwork needs proof before a version can be made, so nothing open reaches a billboard.' },
        { a: 'Who’s been paid?', b: 'It’s on record.', tag: 'Payments', image: 'creator', fix: 'Record each payment you make, with the tax and its certificate. Everyone gives their own M-Pesa number, and pay-by reminders go out for you.' },
        { a: 'Can we run it here?', b: 'Check the licence.', tag: 'Check', image: 'billboard', fix: 'A media house enters the licence number at /verify and sees whether the work may run, with no one’s details shown.' },
      ],
    },
    rail: {
      title: ['From brief to renewal', 'How you run a job.'],
      items: [
        { title: 'The brief', who: 'You', when: 'Day one', text: 'The job, its purpose, where it may run and until when. Start from a past job to save time.', image: 'rooftop' },
        { title: 'The people', who: 'You', when: 'Day one', text: 'Add people you’ve worked with before, with their fees, tax and pay-by dates.', image: 'hero' },
        { title: 'The call sheet', who: 'You', when: 'Before the shoot', text: 'Call times, places and the contact on set.', image: 'beach' },
        { title: 'Everyone signs', who: 'The team', when: 'Before the shoot', text: 'One version, signed on phones. A change makes a new version.', image: 'sign' },
        { title: 'Paid', who: 'You pay each person', when: 'Date agreed', text: 'Record payments as you make them. Mkreativity never holds the money.', image: 'creator' },
        { title: 'Renewal', who: 'Both sides', when: '30 days out', text: 'Renew in one step at the agreed fee, or take the work down.', image: 'billboard' },
      ],
    },
    tour: { title: 'Run a job before you start one.', topics: ['brief', 'people', 'before', 'extras', 'sign', 'pay', 'renew', 'check'] },
    end: { eyebrow: 'Got a shoot coming up?', title: 'Start it with', accent: 'one link.', actions: [START, PHONE] },
  },
};


// A photo named by its key ('beach') becomes its picture; one already resolved (STEPS, PARTS) stays.
export const photo = (k) => (/^[a-z]+$/.test(k) ? P(k) : k);
