import { P } from './photos.js';

/*
 * The story the public pages share: the three parts of a licence (and its
 * renewal), and how a job runs. The home page and How it works show the
 * same words, so a change here shows on both.
 */
export const PARTS = [
  { title: 'The people', tag: 'Faces, voices, names', image: P('hero'), text: 'Who appears, where, for how long and for what fee. AI copies only if you say yes.' },
  { title: 'The work', tag: 'Photos, video, words', image: P('billboard'), text: 'Who made it, who owns it, and where it can run: which platforms, which countries, until when.' },
  { title: 'The extras', tag: 'Music, places, art', image: P('music'), text: 'The tracks, places and artwork in the frame, each marked clear, ask or replace.' },
  { title: 'Renew Usage Licence', tag: 'Renewals', image: P('sign'), text: 'Before it ends, both sides get a reminder. The brand renews at the agreed fee, or the work comes down.' },
];

export const STEPS = [
  { title: 'The brief', who: 'Brand or organiser', when: 'First message', text: 'One link with the job, the call sheet, the usage and the fee.', image: P('rooftop') },
  { title: 'Everyone signs', who: 'Models and crew', when: 'Before the shoot', text: 'On their phones, with a one-time code.', image: P('sign') },
  { title: 'The shoot', who: 'Everyone', when: 'Shoot day', text: 'The schedule, contacts and releases, all in one place.', image: P('beach') },
  { title: 'Paid', who: 'Brand pays each person', when: 'Date agreed', text: 'The fee, the 5% tax and what reaches you, on record. Mkreativity never holds the money.', image: P('creator') },
  { title: 'Before it ends', who: 'Both sides', when: '30 days out', text: 'A reminder, with the renewal fee already agreed.', image: P('billboard') },
  { title: 'Next season', who: 'Brand and team', when: 'Renewal', text: 'The brand renews and pays again, or the work comes down. Either way, it was agreed.', image: P('hero') },
];
