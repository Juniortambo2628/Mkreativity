import { FileText, ShieldCheck } from 'lucide-react';
import { useAuth } from '@okjt/dashboard';

/**
 * Mkreativity's public pages (@okjt/site): the words, links and pictures the
 * kit's layout and sections show. Colours and fonts are in okjt.config.js.
 */
export const site = {
  brand: { name: "Mkreativity", logo: { light: '/brand/logo-light.svg', dark: '/brand/logo-dark.svg' } },

  nav: [
    { to: '/', label: 'Home' },
    { to: '/#faq', label: 'Questions' },
  ],

  useAccount: () => ({ signedIn: useAuth().isAuthenticated }),
  accountLinks: {
    signIn: { to: '/sign-in', label: 'Sign in' },
    signUp: { to: '/sign-up', label: 'Get started' },
    home: { to: '/jobs', label: "Your jobs" },
  },

  // Photos are keys; add pictures to public/photos and name them here.
  usePhotos: () => ({ url: (key) => `/photos/${key}.jpg`, alt: () => '' }),
  usePlaces: () => () => null,
  media: {},

  footer: {
    about: "One link and one signed licence for every shoot and brand deal.",
    columns: [
      { title: 'Product', links: [{ to: '/sign-up', label: 'Get started', signedIn: false }, { to: '/sign-in', label: 'Sign in', signedIn: false }] },
    ],
    promises: [{ icon: ShieldCheck, text: 'Your data stays yours' }],
    watermark: "mkreativity.",
    copyright: "Mkreativity",
    madeBy: { label: 'Built by', name: 'OKJ Technologies', href: 'https://okjtech.co.ke', logo: '/brand/okjt-mark.svg' },
  },

  legal: {
    documents: [{ to: '/terms', label: 'Terms of service', icon: FileText }],
    contact: 'Contact OKJ Technologies through okjtech.co.ke.',
    lastUpdated: "2026-12-18",
    seeAlso: [],
  },

  seo: {
    origin: "https://mkreativity.okjtech.co.ke",
    siteName: "Mkreativity",
    locale: 'en_KE',
    defaultTitle: "Mkreativity",
    defaultDescription: "One link and one signed licence for every shoot and brand deal.",
    pages: { '/': { title: "Mkreativity", description: "One link and one signed licence for every shoot and brand deal." } },
    resolve: () => undefined,
  },
};
