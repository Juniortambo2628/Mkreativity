import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SiteProvider } from '@okjt/site';
import { site } from '../site.config';
import Home from '../pages/Home';
import Verify from '../pages/Verify';
import DemoSign from '../pages/DemoSign';
import NotReady from '../pages/NotReady';

// The real site settings, signed out (useAuth needs the API).
const signedOut = { ...site, useAccount: () => ({ signedIn: false }) };

function show(page, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><SiteProvider site={signedOut}>{page}</SiteProvider></MemoryRouter>);
}
const hrefs = (name) => screen.getAllByRole('link', { name }).map((a) => a.getAttribute('href'));

describe('home page', () => {
  it('tells the story from the prototype', () => {
    show(<Home />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('From the booking to the billboard, the timeline, the lookbook and the reel.');
    expect(screen.getByText(/crosses your T’s and dots your I’s/)).toBeInTheDocument();
    expect(screen.getAllByText('Everyone signs').length).toBeGreaterThan(0);
    expect(screen.getByText('What the research found')).toBeInTheDocument();
    expect(screen.queryByText(/Kevin/)).not.toBeInTheDocument();
  });

  it('leads to the real app, not the prototype', () => {
    show(<Home />);
    expect(hrefs(/Start a job/)).toContain('/sign-up');
    expect(hrefs(/See it on a phone/)).toEqual(['/demo/sign', '/demo/sign']);
    expect(hrefs(/^Sign in$/)).toContain('/sign-in');
    expect(hrefs(/For advocates/)).toEqual(['/advocates']);
    expect(screen.queryByText('Prototype screens')).not.toBeInTheDocument();
    for (const a of screen.getAllByRole('link')) expect(a.getAttribute('href')).not.toMatch(/^\/app/);
  });

  it('shows the real logo, light letters on the dark page', () => {
    show(<Home />);
    const logos = [...document.querySelectorAll('header img, footer img')].filter((i) => i.getAttribute('src').startsWith('/brand/logo'));
    expect(logos.length).toBeGreaterThan(1);
    for (const l of logos) expect(l.getAttribute('src')).toBe('/brand/logo-light.svg');
  });
});

describe('licence check', () => {
  it('says the licence shown is an example, and shows no personal details', () => {
    show(<Verify />, '/verify');
    expect(screen.getByText('Example · Licence MKR-27-0412')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Valid until30 June 2027.');
    expect(screen.getByText('Coastal Linen may publish this work')).toBeInTheDocument();
    expect(screen.getByText('2 models, both signed. No AI copies.')).toBeInTheDocument();
    expect(screen.queryByText(/07\*\*/)).not.toBeInTheDocument();
  });
});

describe('signing on a phone', () => {
  it('is marked as an example and splits the day rate from the usage fee', () => {
    show(<DemoSign />, '/demo/sign');
    expect(screen.getByText('Example')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Your release.' })).toBeInTheDocument();
    expect(screen.getByText('Day rate')).toBeInTheDocument();
    expect(screen.getByText('Usage fee')).toBeInTheDocument();
    expect(screen.getByLabelText(/Sign with the code/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mkreativity' })).toHaveAttribute('href', '/');
  });
});

describe('not open yet', () => {
  it('says so plainly and offers a way on', () => {
    show(<NotReady eyebrow="For advocates" />, '/advocates');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Not open yet.');
    expect(screen.getByText(/still being checked by an advocate/)).toBeInTheDocument();
    expect(hrefs(/Start a job/).every((h) => h === '/sign-up')).toBe(true);
    expect(hrefs(/See it on a phone/)).toEqual(['/demo/sign']);
  });
});
