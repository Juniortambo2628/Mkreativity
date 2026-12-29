import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file) => readFileSync(resolve(__dirname, '..', file), 'utf8');

// Dialogs are white with dark words on the dark pages (Kevin, 29 December 2026).
describe('dialogs', () => {
  it('turn the theme’s own colours dark inside', () => {
    const block = read('okjt-theme.css').match(/\.okjt-dialog \{([^}]*)\}/)[1];

    expect(block).toMatch(/--color-surface: #ffffff/i);
    for (const name of ['ink', 'body', 'accent', 'line', 'contrast']) expect(block).toContain(`--color-${name}:`);
  });

  it('write nothing cream, gold or white by hand', () => {
    for (const file of ['components/ResearchDialog.jsx']) {
      expect(read(file)).not.toMatch(/\b(?:text|bg|border)-(?:white|cream|\[#)/);
    }
  });
});
