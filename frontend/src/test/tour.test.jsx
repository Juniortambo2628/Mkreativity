import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SiteProvider } from '@okjt/site';
import { site } from '../site.config';
import Home from '../pages/Home';
import Landing from '../pages/Landing';
import { ALL, TourDialog } from '../components/Tour';
import { LANDING } from '../landing';
import { PARTS, STEPS } from '../story';
import { RESEARCH } from '../research';

const signedOut = { ...site, useAccount: () => ({ signedIn: false }) };
const show = (page) => render(<MemoryRouter><SiteProvider site={signedOut}>{page}</SiteProvider></MemoryRouter>);
const tab = (name) => fireEvent.click(screen.getByRole('tab', { name }));
const tap = (name) => fireEvent.click(screen.getByRole('button', { name }));

describe('the research behind the home page’s cards', () => {
  it('opens on a card’s question, with its context, findings and named sources', () => {
    show(<Home />);
    tap('Read the Research: Can we use this song?');
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('heading', { name: 'Can we use this song?' })).toBeInTheDocument();
    expect(dialog.getByText('Why we asked')).toBeInTheDocument();
    tab('Findings');
    expect(dialog.getByText('One song, two permissions')).toBeInTheDocument();
    tab('Sources');
    expect(dialog.getByRole('link', { name: 'The Standard' })).toHaveAttribute('href', expect.stringContaining('standardmedia.co.ke'));
    expect(dialog.getByText('Read in part: the rest is for subscribers.')).toBeInTheDocument();
    tap('Close');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('names every source, and nobody in a dispute', () => {
    for (const r of RESEARCH) {
      expect(r.sources.length).toBeGreaterThan(0);
      for (const s of r.sources) { expect(s.name && s.what).toBeTruthy(); expect(s.url).toMatch(/^https:\/\//); }
      const ours = JSON.stringify([r.fix, r.context, r.found, r.job, r.sources.map((s) => [s.name, s.what])]);
      expect(ours).not.toMatch(/Oppo|AIfluence|Nonini|Wambui|Mind Quest|Twiva|Wowzi/i);
    }
  });
});

describe('the tour on a phone', () => {
  it('opens on the screen its card is about', () => {
    show(<Home />);
    fireEvent.click(screen.getByRole('button', { name: 'Try It on a Phone: The extras' }));
    expect(screen.getByRole('tab', { name: 'Music, Places and Art' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('group', { name: 'Example: music, places and art' })).toBeInTheDocument();
    tap('Add the Proof');
    expect(screen.getByText('Everything is clear. Now the licence can go out to sign.')).toBeInTheDocument();
  });

  it('signs only after the box is ticked, as in the app', () => {
    show(<TourDialog topic="sign" onClose={() => {}} />);
    expect(screen.getByRole('button', { name: 'Sign My Release' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('I’ve read this, and I agree to it.'));
    tap('Sign My Release');
    expect(screen.getByText(/^Signed\./)).toBeInTheDocument();
  });

  it('is marked as an example on every screen, and every button to try answers', () => {
    show(<TourDialog topic="brief" onClose={() => {}} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(ALL.length);
    for (const t of tabs) {
      fireEvent.click(t);
      const phone = within(screen.getByRole('group', { name: /^Example: / }));
      expect(phone.getByText('Example')).toBeInTheDocument();
      const agree = phone.queryByRole('checkbox');
      if (agree) fireEvent.click(agree);
      const before = phone.getByRole('status').textContent;
      fireEvent.click(phone.getByRole('button'));
      expect(phone.getByRole('status').textContent).not.toBe(before);
      expect(phone.getByRole('status')).not.toBeEmptyDOMElement();
    }
  });

  it('is on each landing page as cards, with only that page’s topics', () => {
    for (const path of Object.keys(LANDING)) {
      const { unmount } = show(<Landing path={path} />);
      const { topics, title } = LANDING[path].tour;
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
      const cards = screen.getAllByRole('button', { name: /Try It on a Phone$/ });
      expect(cards).toHaveLength(topics.length);
      fireEvent.click(cards[1]);
      expect(screen.getAllByRole('tab')).toHaveLength(topics.length);
      expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true');
      unmount();
    }
    for (const c of [...PARTS, ...STEPS]) expect(ALL).toContain(c.tour);
  });
});
