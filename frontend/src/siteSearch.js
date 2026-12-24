import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@okjt/dashboard';
import { BookOpen, Briefcase, CircleHelp, FileSignature, ShieldCheck, Smartphone, UserPlus } from 'lucide-react';

/* The landing pages' questions, the tour and the research: loaded when someone searches. */
const loadItems = async () => {
  const [{ LANDING }, { TOPICS }, { RESEARCH }] = await Promise.all([import('./landing.js'), import('./components/Tour.jsx'), import('./research.js')]);
  return itemsOf({ landing: LANDING, topics: TOPICS, research: RESEARCH });
};

/** The public pages' own words, as the top bar's search wants them. Links open a dialog or a section (useLinkedDialog, SiteLayout). */
export function itemsOf({ landing, topics, research }) {
  const words = (...parts) => parts.flat(3).filter(Boolean).join(' ');
  return [
    // The screens How it works has; checking a licence is a page of its own.
    ...landing['/how-it-works'].tour.topics.map((id) => ({ to: `/how-it-works#try-${id}`, title: topics[id].label, text: topics[id].short, keywords: words(topics[id].text), group: 'Try it on a phone', icon: Smartphone })),
    ...Object.entries(landing).flatMap(([path, page]) => page.pairs.cards.map((c, i) => ({ to: `${path}#question-${i + 1}`, title: c.a, text: c.b, keywords: words(c.tag, c.fix, page.eyebrow), group: 'Questions', icon: CircleHelp }))),
    ...research.map((r) => ({ to: `/#research-${r.id}`, title: r.a, text: r.fix, keywords: words(r.tag, r.b, r.context, r.found, r.job), group: 'Research', icon: BookOpen })),
  ];
}

const YOUR_WORK = { to: '/jobs', title: 'Your Work', text: 'The jobs you run and the jobs you sign', keywords: 'my jobs dashboard earnings', group: 'Pages', icon: Briefcase };
const PRIVACY = { to: '/privacy', title: 'Delete Your Details', text: 'Ask for your name and contacts to come off Mkreativity', keywords: 'privacy data protection remove erase', group: 'Pages', icon: ShieldCheck };

/** Runs only while the search is open. */
export function useSearchItems() {
  const { isAuthenticated } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ['site-search'], queryFn: loadItems, staleTime: Infinity });
  return useMemo(() => (isLoading ? undefined : [...(isAuthenticated ? [YOUR_WORK] : []), PRIVACY, ...(data ?? [])]), [data, isLoading, isAuthenticated]);
}

export const SUGGESTIONS = [
  { to: '/how-it-works', title: 'How It Works', text: 'One link and one signed licence, start to finish', icon: BookOpen },
  { to: '/demo/sign', title: 'See It on a Phone', text: 'An example release to read and sign', icon: FileSignature },
  { to: '/verify', title: 'Check a Licence', text: 'See whether the work may run, by its MKR- number', icon: ShieldCheck },
  { to: '/sign-up', title: 'Start a Job', text: 'Write the brief once and send one link', icon: UserPlus },
];
