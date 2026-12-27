// Prosigns from the computer's own keys, a time to answer that is the one on
// screen, drills that go on after a right answer, and the first sound on iPhone.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, played, settings } from './probe';

const narrow = (page: Page) => page.viewportSize()!.width <= 760;
const LAST = { ...BASE, level: { koch: 'koch-44', licw: 'licw-bc1-REA' } };
const cw = async (page: Page) => (await played(page)).filter((p) => p.kind === 'cw');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
/** The keys that type what played: prosigns have one key each. */
const KEY: Record<string, string> = { '<AR>': '+', '<BT>': '=', '<SK>': '*', '<BK>': '%', '<KN>': '(' };
const lastSent = async (page: Page) => (await cw(page)).at(-1)!;
const ended = async (page: Page) => page.waitForTimeout((await lastSent(page)).dur * 1000 + 400);

test('every prosign of the last lesson can be typed on a computer keyboard, and the screen says how', async ({ page }) => {
  test.skip(narrow(page));
  await instrument(page);
  await settings(page, { ...LAST, autoNext: false });
  await page.goto('./#/practice/copy/groups');
  await button(page, 'Start').click();
  await expect(page.getByText(/Prosigns:/)).toContainText('* types SK');
  await expect(page.getByText(/Prosigns:/)).toContainText('% types BK');
  await page.keyboard.type('*%+=(');
  await expect(page.locator('.display')).toContainText(/SK\s*BK\s*AR\s*BT/);
});

test('Copy drill goes on by itself after a right answer and waits after a miss', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, autoNext: true, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy/chars');
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  await ended(page);
  await page.keyboard.press((await lastSent(page)).text);
  await expect(page.locator('.display .what')).toHaveText('Right');
  // The answer keys have not made way for Next.
  await expect(button(page, 'Next')).toHaveCount(0);
  await expect.poll(async () => (await cw(page)).length, { timeout: 5000 }).toBe(2);
  await ended(page);
  await page.keyboard.press('7'); // not in this lesson
  await expect(page.locator('.display .what')).toHaveText('Missed');
  await page.waitForTimeout(2500);
  expect((await cw(page)).length).toBe(2);
  await expect(button(page, 'Next')).toBeVisible();
});

test('Copy drill: Replay after a right answer keeps it there until Next', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, autoNext: true, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy/chars');
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  await ended(page);
  const sent = (await lastSent(page)).text;
  await page.keyboard.press(sent);
  await expect(page.locator('.display .what')).toHaveText('Right');
  await button(page, 'Replay').click();
  await expect.poll(async () => (await cw(page)).length).toBe(2);
  expect((await lastSent(page)).text).toBe(sent);
  await page.waitForTimeout(2500);
  expect((await cw(page)).length).toBe(2);
  await expect(button(page, 'Next')).toBeVisible();
});

test('Sprint goes on by itself after a right answer', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...LAST, autoNext: true });
  await page.goto('./#/practice/sprint');
  await expect(page.getByRole('heading', { name: 'Speed' })).toBeVisible();
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  await ended(page);
  for (const c of (await lastSent(page)).text) await page.keyboard.press(KEY[c] ?? c);
  await page.keyboard.press('Enter');
  await expect(page.locator('.display .what')).toHaveText('Right');
  await expect.poll(async () => (await cw(page)).length, { timeout: 5000 }).toBe(2);
});

test('Sprint says at once when the lesson is too early for it, and has no Start', async ({ page }) => {
  await settings(page, { ...BASE, level: { koch: 'koch-1', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/sprint');
  await expect(page.getByText(/needs more characters than|have enough characters for words yet/)).toBeVisible();
  await expect(button(page, 'Start')).toHaveCount(0);
});

test('an answer typed while it still plays says it is in', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, charWpm: 5, effectiveWpm: 5, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy/chars');
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  await page.keyboard.press('7');
  await expect(page.locator('.display .what')).toHaveText('Answer entered');
  await expect(page.getByText('BeepBeep checks it when the sound ends.')).toBeVisible();
  await expect(page.locator('.display .what')).toHaveText('Missed', { timeout: 10_000 });
});

test('Time to recognise in strict mode: the time on screen is the time given', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page);
  await settings(page, { ...BASE, track: 'licw', licwAsked: true, licwStrict: true, useCourseSpeeds: false, charWpm: 30, ttrDelay: 0.5 });
  await page.goto('./#/practice/ttr');
  await button(page, 'Start').click();
  // Nothing typed: from the 8th on the time for the next round grows, not this one's.
  await expect.poll(async () => (await cw(page)).length, { timeout: 60_000 }).toBeGreaterThan(14);
  await expect(page.locator('.figure')).toContainText('0.50');
  expect(await page.locator('.scale span').evaluate((e: HTMLElement) => e.style.animationDuration)).toBe('0.5s');
  await button(page, 'Stop').click();
  await expect(page.locator('.figure')).not.toContainText('0.50');
});

test('Pocket: Short combinations is called that during the round', async ({ page }) => {
  await instrument(page);
  await settings(page, LAST);
  await page.goto('./#/pocket/round/chunks');
  await expect(page.locator('.round .top')).toContainText('Short combinations');
});

test('Pocket: a first lesson says which new character this is, not question 0', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, level: { koch: 'koch-1', licw: 'licw-bc1-REA' } });
  await page.goto('./#/pocket/round/characters');
  await button(page, 'Start the round').click();
  await expect(page.getByText('New character 1 of 2')).toBeVisible();
  await expect(page.locator('.round .top')).not.toContainText('/ 20');
});

test('Progress: pressing Play both again starts the pair again, and the first one stops', async ({ page }) => {
  const { seed } = await import('./seed');
  await instrument(page);
  await settings(page, LAST);
  await page.goto('./#/progress');
  await seed(page);
  await page.reload();
  const both = page.locator('.pairs').getByRole('button', { name: /^Play both/ }).first();
  const [a, b] = (await both.evaluate((e) => e.textContent!.replace(/^.*?: /, ''))).split(', then ');
  // In the page, so a slow test browser can't let the first pair finish in between.
  await both.evaluate((e: HTMLElement) => { e.click(); setTimeout(() => e.click(), 150); });
  await page.waitForTimeout(5000);
  // The first press is cut short; the second plays the whole pair once.
  expect((await cw(page)).map((p) => p.text)).toEqual([a, a, b]);
});

test('Pocket on a computer: the display is no taller than the others', async ({ page }) => {
  test.skip(narrow(page));
  await page.setViewportSize({ width: 1280, height: 1000 });
  await instrument(page);
  await settings(page, LAST);
  await page.goto('./#/pocket/round/words');
  await button(page, 'Start the round').click();
  await expect(page.getByText('Press Play to hear it again.')).toBeVisible();
  expect((await page.locator('.well').boundingBox())!.height).toBeLessThan(420);
});

test('Practice on a phone: All drills under Today goes to the list', async ({ page }) => {
  test.skip(!narrow(page));
  await settings(page, { ...LAST, track: 'licw' });
  await page.goto('./#/practice');
  await button(page, 'All drills').click();
  await expect(page.getByRole('heading', { name: 'All drills' })).toBeInViewport();
});

test('the main button has dark text on bright amber in every theme, and an edge that shows on the page', async ({ page }) => {
  for (const theme of ['dark', 'light', 'paper']) {
    await page.goto('./#/practice/copy');
    await page.evaluate((s) => localStorage.setItem('beepbeep.settings.v1', JSON.stringify(s)), { ...LAST, theme });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const c = await button(page, 'Start').evaluate((e) => {
      const lum = (s: string) => {
        const [r, g, b] = s.match(/[\d.]+/g)!.map((v) => { const x = +v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const s = getComputedStyle(e);
      return { text: ratio(s.color, s.backgroundColor), edge: ratio(s.borderTopColor, getComputedStyle(document.body).backgroundColor), fill: lum(s.backgroundColor) };
    });
    expect(c.text, theme).toBeGreaterThan(7);
    expect(c.edge, theme).toBeGreaterThan(3);
    expect(c.fill, theme).toBeGreaterThan(0.4);
  }
});

test('on iPhone, the first tap for sound plays the first character to learn', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await instrument(page);
  await settings(page, { ...BASE, guideSeen: false, level: { koch: 'koch-1', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice');
  await expect(page.getByText(/Tap Turn sound on to hear K, your first character\./)).toBeVisible();
  await button(page, 'Turn sound on').tap();
  await expect.poll(async () => (await cw(page)).at(-1)?.text).toBe('K');
  await expect(button(page, 'Hear K')).toBeVisible();
});
