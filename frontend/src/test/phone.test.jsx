import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The phone menu is the kit's panel (nav.bg-surface) under the top bar. Its
// colours come from index.css, which jsdom doesn't apply, so this reads the
// rules and checks the words stand out from the panel (WCAG AA: 4.5 to 1).
const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8');
const rule = (selector) => {
  const at = css.lastIndexOf(`${selector}{`);
  expect(at, `no rule for ${selector}`).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};
const colour = (text, prop) => {
  const m = text.match(new RegExp(`(?:^|[;{])${prop}:\\s*(#[0-9a-f]{6}|rgb\\([^)]*\\))`, 'i'));
  expect(m, `no ${prop}`).toBeTruthy();
  const v = m[1];
  if (v.startsWith('#')) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  return v.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
};
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('the phone menu', () => {
  const panel = colour(rule('.okjt-site-nav-solid nav.bg-surface'), 'background');

  it('has links you can read on its panel', () => {
    expect(contrast(colour(rule('.okjt-site-nav-solid nav.bg-surface > a'), 'color'), panel)).toBeGreaterThanOrEqual(4.5);
  });

  it('has buttons you can read', () => {
    const button = rule('.okjt-site-nav-solid nav.bg-surface .okjt-pill');
    expect(contrast(colour(button, 'color'), colour(button, 'background'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colour(rule('.okjt-site-nav-solid nav.bg-surface .okjt-pill-outline'), 'color'), panel)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the phone pages', () => {
  it('cap the big title at the phone column, and leave the home cards as they are', async () => {
    const { render, screen } = await import('@testing-library/react');
    const { MemoryRouter } = await import('react-router-dom');
    const { Phone } = await import('../components/Parts.jsx');
    const { PHONE_TITLE, CARD_TITLE } = await import('../ui.js');
    render(<MemoryRouter><Phone image="x.jpg" eyebrow="Photo shoot" title="Coastal Linen (example)." step="Job link" /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass(...PHONE_TITLE.split(' '));
    expect(PHONE_TITLE).toContain('3.25rem)');
    expect(CARD_TITLE).toContain('6.4rem)');
  });
});
