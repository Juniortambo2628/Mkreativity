import { useActivityPanel, useCollaboration, NotificationsBell } from '@okjt/dashboard';
import { Banknote, CalendarClock, FileSignature, FileText, Image, LayoutDashboard, ListChecks, Music, NotebookPen, Users } from 'lucide-react';
import api from './services/api';
import { findRecords } from './findRecords';
import AccountMenu from './pages/dashboard/AccountMenu';

/**
 * Mkreativity's dashboard (@okjt/dashboard): its pages, roles, and shell. Add a
 * module: a page under pages/dashboard, a route in App.jsx, a sidebar item
 * here and an entry in MODULES (the key is the server's $revisionModule).
 */
export const MODULES = [
  { key: 'overview', path: '/dashboard', label: 'Overview' },
  { key: 'brief', path: '/dashboard/brief', label: 'Brief and Usage' },
  { key: 'people', path: '/dashboard/people', label: 'People and Fees' },
  { key: 'call-sheet', path: '/dashboard/call-sheet', label: 'Call Sheet' },
  { key: 'shortlists', path: '/dashboard/shortlists', label: 'Shortlists' },
  { key: 'mood', path: '/dashboard/mood', label: 'Mood Board' },
  { key: 'extras', path: '/dashboard/extras', label: 'Extras' },
  { key: 'signing', path: '/dashboard/signing', label: 'Signing' },
  { key: 'payments', path: '/dashboard/payments', label: 'Payments' },
  { key: 'notes', path: '/dashboard/notes', label: 'Notes' },
];

export const ROLES = [
  {
    value: 'owner',
    label: 'Owner',
    description: 'Can change everything, invite people and delete it.'
  },
  {
    value: 'editor',
    label: 'Editor',
    description: 'Can add and change things.'
  },
  {
    value: 'viewer',
    label: 'Viewer',
    description: 'Can see everything, and change nothing.'
  }
];

export const roleLabel = (role) => ROLES.find((r) => r.value === role)?.label || role;

/** The guided tour on a first visit (`target` is an element's id). Edit or extend it. */
export const TUTORIAL_STEPS = [
  { title: 'Welcome', content: 'A quick look around: it takes a minute.', target: 'header', position: 'bottom' },
  { title: 'Overview', content: 'Where you start: the numbers that matter, and the job’s one link to share.', target: 'sidebar-overview', position: 'right' },
  { title: 'Brief and Usage', content: 'What the job is, and where and for how long the work may run.', target: 'sidebar-brief', position: 'right' },
  { title: 'People and Fees', content: 'Everyone on the job, their part, and their day rate and usage fee, always apart.', target: 'sidebar-people', position: 'right' },
  { title: 'Call Sheet', content: 'What happens when, and where. Every change is kept, and any version can be restored.', target: 'sidebar-call-sheet', position: 'right' },
  { title: 'Shortlists', content: 'The places and people you’re considering. Choose or drop each one, and the job keeps who decided and when.', target: 'sidebar-shortlists', position: 'right' },
  { title: 'Mood Board', content: 'Photos, colours, notes and links that show the look, dragged into place by the whole team, on as many boards as you need. Start from an example, choose which are on the job’s link, and see who has looked.', target: 'sidebar-mood', position: 'right' },
  { title: 'Extras', content: 'The music, places and artwork in the work, each marked clear, ask or replace. Clear needs proof.', target: 'sidebar-extras', position: 'right' },
  { title: 'Signing', content: 'Freeze the plan as a version of the licence, see who has signed it, and open each signature’s proof record.', target: 'sidebar-signing', position: 'right' },
  { title: 'Payments', content: 'What reaches each person and by when, and a record of what the brand paid them. No money moves through Mkreativity.', target: 'sidebar-payments', position: 'right' },
  { title: 'You', content: 'Your role, your other jobs, and signing out.', target: 'header-account', position: 'bottom' },
];

export const dashboard = {
  home: { label: 'Overview', path: '/dashboard' },
  tutorialSteps: TUTORIAL_STEPS,
  useDefaultPanel: useActivityPanel,
  useAfterChange: () => useCollaboration().refresh,
  api,
  modules: MODULES,
  roles: ROLES,
  roleLabel,
  // The filled action keeps its words on a phone.
  componentDefaults: { FloatingToolbar: { mainLabel: true } },
  shell: {
    // The sidebar is deep brown like the rest of the site, so the light logo
    // (white letters). Links are cream; the open page is gold on dark brown,
    // the filled-control look (fill / onInk) the buttons use.
    sidebarBackground: 'linear-gradient(180deg, var(--color-surface) 0%, var(--color-paper) 100%)',
    sidebarScrollbar: 'var(--color-line-strong) var(--color-surface)',
    sidebarClass: 'border-r border-line',
    navTitleClass: 'px-3 mb-1 text-xs font-semibold text-soft',
    navActiveClass: 'text-on-ink bg-fill ring-1 ring-accent/30',
    navIdleClass: 'text-body hover:text-ink hover:bg-fill/60',
    badgeClass: 'bg-accent text-ink-deep',
    logoClass: 'h-8 w-auto', // leaves room for the drawer's close button on a phone
    logo: { src: '/brand/logo-light.svg', alt: "Mkreativity", to: '/jobs' },
    // The header's search (Ctrl or ⌘ K): the job's pages, by their names and
    // `keywords`, and its records (findRecords.js).
    search: { find: findRecords, placeholder: 'Search this job' },
    nav: [
      { items: [{ path: '/dashboard', icon: LayoutDashboard, label: 'Overview', id: 'sidebar-overview', keywords: 'home numbers link share' }] },
      { title: 'The Job', items: [
        { path: '/dashboard/brief', icon: FileText, label: 'Brief and Usage', id: 'sidebar-brief', keywords: 'purpose platforms countries dates renewal fee kra pin' },
        { path: '/dashboard/people', icon: Users, label: 'People and Fees', id: 'sidebar-people', keywords: 'team models creators crew day rate tax release' },
        { path: '/dashboard/call-sheet', icon: CalendarClock, label: 'Call Sheet', id: 'sidebar-call-sheet', keywords: 'schedule times places contact on set shoot day' },
        { path: '/dashboard/shortlists', icon: ListChecks, label: 'Shortlists', id: 'sidebar-shortlists', keywords: 'options locations casting' },
        { path: '/dashboard/mood', icon: Image, label: 'Mood Board', id: 'sidebar-mood', keywords: 'photos look references colours palette notes inspiration boards examples comments full screen' },
        { path: '/dashboard/extras', icon: Music, label: 'Extras', id: 'sidebar-extras', keywords: 'music artwork proof clear' },
        { path: '/dashboard/signing', icon: FileSignature, label: 'Signing', id: 'sidebar-signing', keywords: 'licence version signatures remind renew' },
        { path: '/dashboard/payments', icon: Banknote, label: 'Payments', id: 'sidebar-payments', keywords: 'paid pay-by tax certificate mpesa' },
        { path: '/dashboard/notes', icon: NotebookPen, label: 'Notes', id: 'sidebar-notes', keywords: 'comments' },
      ] },
    ],
    quickLinks: [],
    Notifications: NotificationsBell,
    AccountMenu,
  },
};
