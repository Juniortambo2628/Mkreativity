import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { forServer, seo } from '../seo';

/** What the server puts in each page for WhatsApp, Facebook, LinkedIn and search engines. */
describe('link previews', () => {
  const pages = Object.entries(forServer().pages);

  it('gives every page its own title, with the site’s name, and a description', () => {
    expect(new Set(pages.map(([, page]) => page.title)).size).toBe(pages.length);
    for (const [path, page] of pages) {
      expect(page.title, path).toContain('Mkreativity');
      expect(page.description, path).toBeTruthy();
    }
  });

  it('has a picture WhatsApp will show', () => {
    const file = resolve(process.cwd(), 'public', `.${seo.image.src}`);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(300 * 1024);
  });
});
