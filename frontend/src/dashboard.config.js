import { useActivityPanel, useCollaboration, NotificationsBell } from '@okjt/dashboard';
import { LayoutDashboard, NotebookPen } from 'lucide-react';
import api from './services/api';
import AccountMenu from './pages/dashboard/AccountMenu';

/**
 * Mkreativity's dashboard (@okjt/dashboard): its pages, roles, and shell. Add a
 * module: a page under pages/dashboard, a route in App.jsx, a sidebar item
 * here and an entry in MODULES (the key is the server's $revisionModule).
 */
export const MODULES = [
  { key: 'overview', path: '/dashboard', label: 'Overview' },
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
  { title: 'Overview', content: 'Where you start: the numbers that matter, at a glance.', target: 'sidebar-overview', position: 'right' },
  { title: 'Notes', content: 'Write things down together. Every change is kept, and any version can be restored.', target: 'sidebar-notes', position: 'right' },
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
  shell: {
    logo: { src: '/brand/logo-light.svg', alt: "Mkreativity", to: '/jobs' },
    nav: [
      { items: [{ path: '/dashboard', icon: LayoutDashboard, label: 'Overview', id: 'sidebar-overview' }] },
      { title: 'Work', items: [{ path: '/dashboard/notes', icon: NotebookPen, label: 'Notes', id: 'sidebar-notes' }] },
    ],
    quickLinks: [],
    Notifications: NotificationsBell,
    AccountMenu,
  },
};
