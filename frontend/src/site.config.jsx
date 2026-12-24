import { FileSignature, ShieldCheck } from 'lucide-react';
import { useAuth } from '@okjt/dashboard';
import { P, ALT } from './photos.js';
import { SUGGESTIONS, useSearchItems } from './siteSearch.js';

/**
 * Mkreativity's public pages (@okjt/site): the words, links and pictures the
 * kit's layout and sections show, as in the approved prototype. Colours and
 * fonts are in okjt.config.js.
 */
const ABOUT = 'Mkreativity gives every shoot and brand deal one link and one signed licence: who is in the work, where it may run, for how long and for what pay.';

export const site = {
  // The pages are dark, so the light logo (white letters) is used everywhere.
  brand: { name: 'Mkreativity', logo: { light: '/brand/logo-light.svg', dark: '/brand/logo-light.svg' } },

  nav: [
    { to: '/', label: 'Home' },
    { to: '/how-it-works', label: 'How It Works' },
    { to: '/models', label: 'Models' },
    { to: '/creators', label: 'Creators' },
    { to: '/organisers', label: 'Organisers and Brands' },
    { to: '/verify', label: 'Check a Licence' },
  ],
  linkHover: 'dot',
  // The top bar's search (Ctrl or ⌘ K, or "/"): the pages under `seo`, the questions, the tour and the research.
  search: { useItems: useSearchItems, suggestions: SUGGESTIONS, placeholder: 'Search Mkreativity', help: { to: '/how-it-works', label: 'See How It Works' } },

  useAccount: () => ({ signedIn: useAuth().isAuthenticated }),
  accountLinks: {
    signIn: { to: '/sign-in', label: 'Sign In' },
    signUp: { to: '/sign-up', label: 'Start a Job' },
    home: { to: '/jobs', label: 'Your Work' },
  },

  // Photos are keys: see photos.js.
  usePhotos: () => ({ url: (key) => P(key), alt: (key) => ALT[key] || '' }),
  usePlaces: () => (place) => ({ footer: 'venue' })[place],
  media: {},

  footer: {
    about: ABOUT,
    columns: [
      { title: 'Mkreativity', links: [{ to: '/how-it-works', label: 'How It Works' }, { to: '/verify', label: 'Check a Licence' }, { to: '/advocates', label: 'For Advocates' }, { to: '/privacy', label: 'Delete Your Details' }] },
      { title: 'For You', links: [{ to: '/models', label: 'Models' }, { to: '/creators', label: 'Creators' }, { to: '/organisers', label: 'Organisers and Brands' }] },
    ],
    // TODO(legal review): "Wording approved by an advocate" holds once the review is done.
    promises: [{ icon: ShieldCheck, text: 'Mkreativity never holds your money' }, { icon: FileSignature, text: 'Wording approved by an advocate' }],
    cta: {
      place: 'footer', eyebrow: 'Already on a Job?', title: 'Open it, sign it, or check it first.', text: 'Find a licence someone sent you, or read a brand contract in plain words before you agree.',
      primary: { to: '/jobs', label: 'Your Work' }, secondary: { to: '/check', label: 'Check a Brand Contract' },
    },
    watermark: 'mkreativity.',
    copyright: 'Mkreativity',
    madeBy: { label: 'Built by', name: 'OKJ Technologies', href: 'https://okjtech.co.ke', logo: '/brand/okjtech-logo-white.png' },
  },

  // TODO(legal review): the terms and privacy notice.
  legal: { documents: [], contact: 'Contact OKJ Technologies through okjtech.co.ke.', lastUpdated: '2026-12-18', seeAlso: [] },

  seo: {
    origin: 'https://mkreativity.okjtech.co.ke',
    siteName: 'Mkreativity',
    locale: 'en_KE',
    defaultTitle: 'Mkreativity',
    defaultDescription: ABOUT,
    pages: {
      '/': { title: 'Mkreativity', description: ABOUT },
      '/how-it-works': { title: 'How it works', description: 'One link and one signed licence for every shoot and brand deal: the brief, the people, the call sheet, signatures, payments and renewals.' },
      '/models': { title: 'For models', description: 'See where your pictures will run, for how long and what each part pays, before you arrive. Sign on your phone; the brand pays you directly.' },
      '/creators': { title: 'For creators', description: 'Brand deals in plain words: what you make, where it runs, until when, and when you are paid. Your content keeps an end date.' },
      '/organisers': { title: 'For organisers and brands', description: 'One link for the brief, the people, the call sheet and the licence. Signatures with proof, payment records and renewals in one place.' },
      '/verify': { title: 'Check a licence', description: 'Check a Mkreativity licence before you run the work. No personal details are shown.' },
    },
    resolve: () => undefined,
  },
};
