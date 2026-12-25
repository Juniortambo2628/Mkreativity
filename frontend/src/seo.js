/*
 * Every public page's title and description: the browser tab, search engines,
 * and the preview when a link is shared. The build writes them to seo.json
 * (scripts/write-seo.mjs), where Laravel reads them (the kit's PageTags),
 * since WhatsApp and the others don't run the app. Plain JavaScript only: the
 * build reads this file without Vite.
 */
export const ABOUT = 'Mkreativity gives every shoot and brand deal one link and one signed licence: who is in the work, where it may run, for how long and for what pay.';

/** Pages people can open but search engines leave out. */
const UNLISTED = {
  '/sign-in': { title: 'Sign in | Mkreativity', description: 'Sign in to see your jobs.' },
  '/sign-up': { title: 'Start a job | Mkreativity', description: 'Create your account. It takes a minute.' },
  '/demo/sign': { title: 'See it on a phone | Mkreativity', description: 'An example release to read and sign on a phone, with invented details.' },
  '/advocates': { title: 'For advocates | Mkreativity', description: ABOUT },
  '/check': { title: 'Check a brand contract | Mkreativity', description: ABOUT },
};

export const seo = {
  origin: 'https://mkreativity.okjtech.co.ke',
  siteName: 'Mkreativity',
  locale: 'en_KE',
  defaultTitle: 'Mkreativity',
  defaultDescription: ABOUT,
  // Made from the home page's photo and words: 1200 by 630, JPG, under 300 KB.
  image: { src: '/share.jpg', width: 1200, height: 630, alt: 'A model on set under a softbox, with the words: From the booking to the timeline.' },
  pages: {
    '/': { title: 'Mkreativity: one link and one signed licence for every shoot', description: ABOUT },
    '/how-it-works': { title: 'How it works | Mkreativity', description: 'One link and one signed licence for every shoot and brand deal: the brief, the people, the call sheet, signatures, payments and renewals.' },
    '/models': { title: 'For models | Mkreativity', description: 'See where your pictures will run, for how long and what each part pays, before you arrive. Sign on your phone; the brand pays you directly.' },
    '/creators': { title: 'For creators | Mkreativity', description: 'Brand deals in plain words: what you make, where it runs, until when, and when you are paid. Your content keeps an end date.' },
    '/organisers': { title: 'For organisers and brands | Mkreativity', description: 'One link for the brief, the people, the call sheet and the licence. Signatures with proof, payment records and renewals in one place.' },
    '/verify': { title: 'Check a licence | Mkreativity', description: 'Check a Mkreativity licence before you run the work. No personal details are shown.' },
    '/privacy': { title: 'Your details | Mkreativity', description: 'Ask us to delete your name, contacts and M-Pesa number from Mkreativity. We deal with it within 14 days.' },
  },
  resolve: (path) => UNLISTED[path] && { ...UNLISTED[path], indexable: false },
  // Links that aren't for everyone: what kind of page it is, never whose.
  private: {
    '/j/': { title: 'A job on Mkreativity', description: 'Open the link to see the plan: the brief, the call sheet and where the work will run. If you’re on the job, you can sign on your phone.' },
    '/verify/': { title: 'Check a licence | Mkreativity', description: 'See whether this work may run, and until when. No personal details are shown.' },
  },
};

/** What the build writes for the server. */
export const forServer = () => ({
  ...seo,
  pages: { ...seo.pages, ...Object.fromEntries(Object.keys(UNLISTED).map((path) => [path, seo.resolve(path)])) },
});
