import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiteProvider } from '@okjt/site';
import { site } from '../site.config';
import { itemsOf } from '../siteSearch';
import { ALL, TOPICS } from '../components/Tour';
import { LANDING } from '../landing';
import { RESEARCH } from '../research';
import { dashboard } from '../dashboard.config';
import Home from '../pages/Home';
import Landing from '../pages/Landing';

let signedIn = false;
vi.mock('@okjt/dashboard', async (real) => ({ ...(await real()), useAuth: () => ({ isAuthenticated: signedIn }) }));
afterEach(() => { cleanup(); signedIn = false; });

const show = (path = '/') => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[path]}>
      <SiteProvider site={site}>
        <Link to="/how-it-works#try-pay">the same link</Link>
        <Routes><Route path="/" element={<Home />} /><Route path="/how-it-works" element={<Landing path="/how-it-works" />} /></Routes>
      </SiteProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);
const search = async (words) => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Search' })[0]);
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: words } });
};

describe('the site’s search', () => {
  it('opens the research card it found', async () => {
    show();
    await search('use this song');
    const results = await screen.findByRole('group', { name: 'Research' });
    fireEvent.click(within(results).getByRole('option', { name: /^Can we use this song/ }));
    expect(await screen.findByRole('dialog', { name: /Can we use this song/ })).toBeInTheDocument();
  });

  it('opens the tour at the part it found', async () => {
    show();
    await search('getting paid');
    fireEvent.click(await screen.findByRole('option', { name: /^Getting paid/ }));
    expect(await screen.findByRole('tab', { name: 'Getting Paid' })).toHaveAttribute('aria-selected', 'true');
  });

  it('offers your work only when you’re signed in', async () => {
    show();
    await search('my jobs');
    expect(await screen.findByText(/^Nothing found/)).toBeInTheDocument();
    cleanup();
    signedIn = true;
    show();
    await search('my jobs');
    expect(await screen.findByRole('option', { name: /^Your Work/ })).toHaveAttribute('href', '/jobs');
  });

  it('only gives links that lead somewhere', () => {
    const items = itemsOf({ landing: LANDING, topics: TOPICS, research: RESEARCH });
    expect(items.length).toBeGreaterThan(20);
    for (const { to, title, text } of items) {
      const [path, hash] = to.split('#');
      expect(title && text, to).toBeTruthy();
      expect(path === '/' || path in LANDING, to).toBe(true);
      if (hash.startsWith('try-')) expect(ALL).toContain(hash.slice(4));
      else if (hash.startsWith('research-')) expect(RESEARCH.map((r) => r.id)).toContain(hash.slice(9));
      else expect(LANDING[path].pairs.cards[hash.replace('question-', '') - 1]?.a).toBe(title);
    }
  });
});

describe('a dialog opened by a link', () => {
  it('closes, and opens again when the link is followed again', async () => {
    show('/how-it-works#try-pay');
    expect(document.getElementById('question-1')).toHaveTextContent('Who sees my fee?');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Close/ }));
    expect(screen.queryByRole('tab', { name: 'Getting Paid' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('the same link'));
    expect(await screen.findByRole('tab', { name: 'Getting Paid' })).toBeInTheDocument();
  });
});

it('the dashboard’s search is on, and every page has other words to be found by', () => {
  expect(dashboard.shell.search).toBeTruthy();
  for (const { items } of dashboard.shell.nav) for (const page of items) expect(page.keywords, page.label).toBeTruthy();
});
