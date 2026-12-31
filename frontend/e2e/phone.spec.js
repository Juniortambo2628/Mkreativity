import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Every page on a phone: it loads without errors, nothing scrolls sideways,
 * no heading breaks inside a word, and axe finds nothing against WCAG A and
 * AA (names, labels, contrast, zoom), and no field is small enough for an
 * iPhone to zoom in on it. Still mode (?shot=1), so motion
 * doesn't move things mid-check.
 */
const auth = () => JSON.parse(readFileSync(resolve(import.meta.dirname, '.auth.json'), 'utf8'));

const PUBLIC = ['/', '/how-it-works', '/models', '/creators', '/organisers', '/verify', '/demo/sign', '/advocates', '/check', '/sign-in', '/sign-up', '/privacy'];
const LINK = (a) => [`/j/${a.link}`];
const SIGNER = (a) => ['/jobs', `/jobs/${a.slug}`, `/jobs/${a.slug}/day`];
const DASHBOARD = ['/dashboard', '/dashboard/brief', '/dashboard/people', '/dashboard/call-sheet', '/dashboard/shortlists', '/dashboard/mood', '/dashboard/extras', '/dashboard/signing', '/dashboard/payments', '/dashboard/notes', '/privacy/requests', '/admin', '/admin/health', '/admin/plans'];

async function signIn(page, token) {
  await page.addInitScript((t) => {
    localStorage.setItem('auth_token', t);
    localStorage.setItem('workspace', 'coastal-linen-demo');
    localStorage.setItem('admin-tutorial-complete', 'true');
  }, token);
}

async function open(page, path) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${path}${path.includes('?') ? '&' : '?'}shot=1`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  return errors;
}

/** Words in headings that the browser had to split across two lines. */
const brokenWords = (page) => page.evaluate(() => {
  const broken = [];
  for (const h of document.querySelectorAll('h1, h2, h3')) {
    const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const m of node.textContent.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
        const tops = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
        if (tops.size > 1) broken.push(m[0]);
      }
    }
  }
  return broken;
});

const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Fields under 16px, on a touch screen: Safari on an iPhone zooms in when one is tapped and stays there, so the page scrolls sideways. */
const zoomingFields = (page) => page.evaluate(() => (!matchMedia('(pointer: coarse)').matches ? [] : [...document.querySelectorAll('input, select, textarea')]
  .filter((f) => !['checkbox', 'radio', 'range', 'color', 'file', 'hidden', 'button', 'submit'].includes(f.type) && parseFloat(getComputedStyle(f).fontSize) < 16)
  .map((f) => `${f.getAttribute('aria-label') || f.name || f.id || f.type}: ${getComputedStyle(f).fontSize}`)));

/** What axe finds against WCAG A and AA: names for screen readers, labels, contrast, zoom, structure. */
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function accessibility(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}, ${n.target.join(' ')}: ${n.any[0]?.message ?? v.help}`));
}

async function check(page, path) {
  const errors = await open(page, path);
  expect(errors, 'page errors').toEqual([]);
  expect(await sideways(page), 'scrolls sideways (px)').toBeLessThanOrEqual(1);
  expect(await zoomingFields(page), 'fields an iPhone zooms in on').toEqual([]);
  expect(await brokenWords(page), 'headings broken inside a word').toEqual([]);
  expect(await accessibility(page), 'what axe finds').toEqual([]);
}

test.describe('public pages', () => {
  for (const path of PUBLIC) test(path, async ({ page }) => check(page, path));
});

test.describe('the job’s link', () => {
  test('link', async ({ page }) => { for (const path of LINK(auth())) await check(page, path); });

  test('its whole mood board', async ({ page }) => {
    await open(page, LINK(auth())[0]);
    await page.getByRole('button', { name: 'See the Whole Board' }).click();
    await expect(page.getByRole('dialog', { name: 'The mood board' })).toBeVisible();
    await page.waitForTimeout(500);
    expect(await accessibility(page), 'what axe finds').toEqual([]);
  });
});

test.describe('someone on the job', () => {
  for (const [i, name] of ['your work', 'one job', 'shoot day'].entries()) {
    test(name, async ({ page }) => { const a = auth(); await signIn(page, a.signer); await check(page, SIGNER(a)[i]); });
  }

  // On a laptop the card beside the parts keeps one height and fits a short screen, its arrows included; what's inside scrolls.
  test('the job’s card fits a short laptop screen', async ({ page }, info) => {
    test.skip(info.project.name !== 'laptop', 'phones scroll the page');
    const a = auth();
    await signIn(page, a.signer);
    await page.setViewportSize({ width: 1280, height: 600 });
    await open(page, `/jobs/${a.slug}`);
    const heights = new Set();
    for (const tab of await page.getByRole('tab').all()) {
      await tab.click();
      const card = await page.locator('.okjt-showcase > div').last().evaluate((el) => ({ height: Math.round(el.getBoundingClientRect().height), under: parseFloat(getComputedStyle(el).top) }));
      heights.add(card.height);
      expect(card.under + card.height, 'its foot, once scrolled under the top bar').toBeLessThanOrEqual(600);
      expect(await accessibility(page), `${await tab.innerText()}: what axe finds`).toEqual([]);
    }
    expect(heights.size, 'one height for every part').toBe(1);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('tab').first()).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('a licence check', () => {
  test('a real number', async ({ page, request }) => {
    const a = auth();
    const headers = { Authorization: `Bearer ${a.owner}`, 'X-Workspace': a.slug, Accept: 'application/json' };
    await request.post('http://localhost:8000/api/licence', { headers }); // a version, unless there is one for this plan already
    const number = (await (await request.get('http://localhost:8000/api/licence', { headers })).json()).data.current.licence_number;
    expect(number).toMatch(/^MKR-[0-9A-F]{5}-[0-9A-F]{5}$/);
    await check(page, `/verify/${number}`);
    await expect(page.getByRole('heading', { level: 1 })).not.toContainText('No licence');
  });

  test('a number that isn’t one', async ({ page }) => {
    await check(page, '/verify/MKR-00000-00000');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('No licence');
  });
});

test.describe('the job’s dashboard', () => {
  for (const path of DASHBOARD) test(path, async ({ page }) => { await signIn(page, auth().owner); await check(page, path); });

  // On a laptop the job's pages fit the screen: only the card's body scrolls, and tables never go sideways.
  test('fits a laptop’s screen', async ({ page }, info) => {
    test.skip(info.project.name !== 'laptop', 'phones scroll the page');
    test.slow();
    await signIn(page, auth().owner);
    for (const path of DASHBOARD.filter((p) => p.startsWith('/dashboard'))) {
      await open(page, path);
      const over = await page.evaluate(() => ({
        down: document.documentElement.scrollHeight - window.innerHeight,
        tables: [...document.querySelectorAll('table')].filter((t) => t.scrollWidth > t.parentElement.clientWidth + 1).length,
      }));
      expect(over, path).toEqual({ down: 0, tables: 0 });
    }
  });

  test('the mood board moves by a drag, saves it and takes it back', async ({ page, request }, info) => {
    test.skip(info.project.name !== 'laptop', 'a phone moves a piece from the bar');
    const a = auth();
    const link = async () => (await (await request.get('http://localhost:8000/api/mood', { headers: { Authorization: `Bearer ${a.owner}`, 'X-Workspace': a.slug, Accept: 'application/json' } })).json()).data.items.find((m) => m.kind === 'link');
    const { y } = await link();
    await signIn(page, a.owner);
    await open(page, '/dashboard/mood');
    const piece = page.getByRole('button', { name: /^Link:/ }).first();
    const box = await piece.boundingBox();
    await page.mouse.move(box.x + 30, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 30, box.y + 130, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await link()).y).toBeGreaterThan(y + 100);
    expect(await accessibility(page), 'with a piece picked').toEqual([]);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await link()).y).toBe(y);
  });

  test('the mood board’s bar and dialogs', async ({ page }) => {
    await signIn(page, auth().owner);
    await open(page, '/dashboard/mood');
    await page.getByRole('button', { name: /^Note:/ }).first().click();
    await page.getByRole('button', { name: 'Arrange', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Bigger', exact: true })).toBeVisible();
    expect(await sideways(page)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: /^Comment/ }).click();
    await page.waitForTimeout(500);
    expect(await accessibility(page), 'the comments').toEqual([]);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Add a Piece' }).click();
    await page.getByText('Colours', { exact: true }).last().click();
    await page.waitForTimeout(500);
    expect(await accessibility(page), 'adding colours').toEqual([]);
  });

  test('many photos at once, a board from an example, and full screen', async ({ page }) => {
    await signIn(page, auth().owner);
    await open(page, '/dashboard/mood');
    // A new board from an example, which the page opens.
    await page.getByRole('button', { name: 'New Board', exact: true }).click();
    await page.getByText('Example: Studio, Warm and Plain').click();
    await expect(page.getByRole('radio', { name: /Studio, Warm and Plain/ })).toBeChecked();
    await page.waitForTimeout(500);
    expect(await accessibility(page), 'a new board').toEqual([]);
    await page.getByRole('button', { name: 'Make the Board' }).click();
    const canvas = page.getByRole('group', { name: 'The mood board' });
    await expect(canvas.getByRole('button', { name: /^Section:.*The Set/ })).toBeVisible();
    // On the whole screen: nothing of the page over it, and the bar still there.
    await page.getByRole('button', { name: 'Full Screen', exact: true }).click();
    const full = page.getByRole('region', { name: 'The mood board, full screen' });
    await expect(full).toBeVisible();
    const box = await full.boundingBox();
    expect([box.x, box.width]).toEqual([0, await page.evaluate(() => window.innerWidth)]);
    expect(await page.evaluate(() => document.elementFromPoint(8, 200).closest('[role=region]')?.getAttribute('aria-label'))).toMatch(/full screen/);
    const pieces = await canvas.getByRole('button').count();
    await page.getByLabel('Photos to add').setInputFiles(['beach', 'music', 'sign'].map((f) => `src/photos/${f}.webp`));
    await expect(canvas.getByRole('button')).toHaveCount(pieces + 3, { timeout: 15_000 });
    expect(await sideways(page)).toBeLessThanOrEqual(1);
    await page.waitForTimeout(500);
    expect(await accessibility(page), 'full screen').toEqual([]);
    await page.getByRole('button', { name: 'Close Full Screen' }).click();
    await expect(full).toBeHidden();
    // And the board goes again.
    await page.getByRole('button', { name: /^More/ }).last().click();
    await page.getByText('Delete This Board').click();
    await page.getByRole('button', { name: 'Delete the Board' }).click();
    await expect(page.getByText('Board deleted')).toBeVisible();
  });
});

/**
 * The menu panel's words against the panel itself. Measured here rather than
 * by axe: over the see-through, blurred top bar axe can't tell what is behind
 * the words, and leaves them unchecked.
 */
const menuContrast = (page) => page.locator('header nav.bg-surface').evaluate((nav) => {
  const rgb = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const over = (top, under) => { const [r, g, b, a = 1] = rgb(top); return a >= 1 ? [r, g, b] : [r, g, b].map((v, i) => v * a + under[i] * (1 - a)); };
  const page = rgb(getComputedStyle(document.body).backgroundColor);
  const panel = over(getComputedStyle(nav).backgroundColor, page.length >= 3 ? page : [7, 5, 4]);
  return [...nav.querySelectorAll('a')].map((a) => {
    const own = getComputedStyle(a).backgroundColor;
    const behind = rgb(own)[3] === 0 ? panel : over(own, panel);
    return { link: a.textContent.trim(), ratio: Math.round(ratio(over(getComputedStyle(a).color, behind), behind) * 100) / 100 };
  });
});

test.describe('the phone menu', () => {
  for (const path of ['/', '/verify']) {
    test(`opens readable on ${path}`, async ({ page }) => {
      await open(page, path);
      await page.getByRole('button', { name: 'Open menu' }).click();
      await expect(page.locator('header nav.bg-surface').getByRole('link', { name: 'Check a Licence' })).toBeVisible();
      const hard = (await menuContrast(page)).filter((l) => l.ratio < 4.5);
      expect(hard, 'menu words below 4.5 to 1').toEqual([]);
    });
  }
});

test.describe('the dialogs on the public pages', () => {
  const inside = async (page, name) => {
    for (const tab of await page.getByRole('tab').all()) {
      await tab.click();
      expect(await accessibility(page), `${name}, ${await tab.innerText()}: what axe finds`).toEqual([]);
      expect(await sideways(page), 'scrolls sideways (px)').toBeLessThanOrEqual(1);
    }
  };
  test('the research', async ({ page }) => {
    await open(page, '/');
    await page.getByRole('button', { name: /^Read the Research: Can we use/ }).click();
    await inside(page, 'research');
  });
  test('the tour, with what a tap does in view', async ({ page }) => {
    await open(page, '/how-it-works');
    await page.getByRole('button', { name: /Set up the Job/ }).click();
    await inside(page, 'tour');
    await page.getByRole('tab', { name: 'People and Fees' }).click();
    await page.getByRole('button', { name: 'See Achieng’s Fee' }).click();
    await expect(page.getByText('Achieng sees this too, and nobody else’s.')).toBeInViewport();
    await expect(page.getByText('KES 23,750')).toBeInViewport();
  });
});

test.describe('the search', () => {
  const searchFor = async (page, words) => {
    await page.getByRole('button', { name: 'Search', exact: true }).filter({ visible: true }).first().click();
    await page.getByRole('combobox').fill(words);
    await expect(page.getByRole('option').first()).toBeVisible();
    expect(await accessibility(page), 'what axe finds').toEqual([]);
    expect(await sideways(page), 'scrolls sideways (px)').toBeLessThanOrEqual(1);
  };
  test('on the site opens what it found', async ({ page }) => {
    await open(page, '/verify');
    await searchFor(page, 'getting paid');
    await page.getByRole('option', { name: /^Getting paid/ }).click();
    await expect(page.getByRole('dialog').getByRole('heading', { name: /^Getting paid/i })).toBeVisible();
  });
  test('in the dashboard finds a page by what it holds', async ({ page }) => {
    await signIn(page, auth().owner);
    await open(page, '/dashboard');
    await searchFor(page, 'music');
    await page.getByRole('option', { name: /^Extras/ }).click();
    await expect(page).toHaveURL(/\/dashboard\/extras/);
  });
  test('in the dashboard opens the record it found, on the page already open too', async ({ page }) => {
    await signIn(page, auth().owner);
    await open(page, '/dashboard/people');
    for (const name of ['Nia W.', 'Brian K.']) {
      await searchFor(page, name);
      await page.getByRole('option', { name: new RegExp(`^${name}`) }).click();
      await expect(page.getByRole('button', { name, exact: true, pressed: true })).toBeInViewport();
      await expect(page.locator('tr[data-picked]')).toHaveCount(1);
    }
  });
});

test('a message never covers a dialog’s close button', async ({ page }) => {
  await signIn(page, auth().owner);
  await open(page, '/dashboard/extras');
  await page.route('**/api/**', (route) => (route.request().method() === 'POST'
    ? route.fulfill({ status: 500, json: { message: 'Something went wrong. Please try again in a minute.' } })
    : route.continue()));
  await page.getByRole('button', { name: 'Add an Extra' }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill('Example track');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Something went wrong. Please try again in a minute.').first()).toBeVisible();
  await page.waitForTimeout(500);
  await dialog.getByRole('button', { name: 'Close' }).click({ timeout: 1500 });
  await expect(dialog).toBeHidden();
});

test.describe('asking to delete your details', () => {
  test('the request reaches the people who run Mkreativity', async ({ page }) => {
    const email = `example.${Date.now()}@example.com`;
    await page.goto('/privacy');
    await page.getByLabel('Your name').fill('Example Person');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Delete my details' }).click();
    await expect(page.getByRole('status')).toContainText('within 14 days');
    expect(await accessibility(page), 'what axe finds').toEqual([]);

    await signIn(page, auth().owner);
    await page.goto('/privacy/requests');
    await expect(page.getByText(email)).toBeVisible();
  });
});
