// Answers given early, whole controls on small screens, and results that show
// what happened.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, keySpace, played, sessions, settings } from './probe';
import { seed } from './seed';

const narrow = (page: Page) => page.viewportSize()!.width <= 760;
const TEN = { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } };
const LAST = { ...BASE, level: { koch: 'koch-44', licw: 'licw-bc1-REA' } };
const STATION = { call: '9V1NE', name: 'SAM', qth: 'SINGAPORE', state: '', skcc: '' };
const cw = async (page: Page) => (await played(page)).filter((p) => p.kind === 'cw');
const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!;

test.describe('answers before the sound ends', () => {
  for (const [name, path, keys] of [
    ['Pocket', 'pocket/round/words', ['E', 'Enter']],
    ['Copy drill', 'practice/copy/words', ['E', 'Enter']],
    ['Callsign and word sprint', 'practice/sprint', ['E', 'Enter']],
    // At 5 wpm each of these numbers lasts more than 3 seconds.
    ['Tell two apart', 'practice/pair/0/9', ['0']],
  ] as const) {
    test(`${name} marks an early answer only after the last tone`, async ({ page }) => {
      await instrument(page);
      await settings(page, { ...LAST, charWpm: 5, effectiveWpm: 5, comfortWpm: 5, sprintWpm: 5 });
      await page.goto(`./#/${path}`);
      await page.getByRole('button', { name: /^Start/ }).first().click();
      await expect.poll(async () => (await cw(page)).length).toBe(1);
      const { dur } = (await cw(page))[0];
      expect(dur).toBeGreaterThan(1);
      await page.waitForTimeout(200);
      for (const k of keys) await page.keyboard.press(k);
      const marked = page.locator('.round .miss, .round .ok');
      await page.waitForTimeout(200);
      await expect(marked).toHaveCount(0);
      await expect(marked.first()).toBeVisible({ timeout: dur * 1000 + 3000 });
    });
  }

  test('Copy drill: words wait for Done, so a slip can be taken back', async ({ page }) => {
    await instrument(page);
    await settings(page, LAST);
    await page.goto('./#/practice/copy/words');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect.poll(async () => (await cw(page)).length).toBe(1);
    const { text, dur } = (await cw(page))[0];
    await page.waitForTimeout(dur * 1000);
    await page.keyboard.type(`${text.slice(0, -1)}${text.endsWith('E') ? 'T' : 'E'}`);
    await page.waitForTimeout(500);
    await expect(page.getByText(/^(Right|Missed)$/)).toHaveCount(0);
    await page.keyboard.press('Backspace');
    await page.keyboard.type(text.slice(-1));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Right', { exact: true }).first()).toBeVisible();
  });
});

test('every key of the full answer keyboard is at least 44 px each way, letters in order', async ({ page }) => {
  test.skip(!narrow(page));
  await settings(page, TEN);
  await page.goto('./#/practice/copy/groups');
  await page.getByRole('button', { name: 'Start' }).click();
  const kb = page.getByRole('group', { name: 'Answer keyboard' });
  await kb.getByRole('button', { name: 'All keys' }).click();
  const keys = await kb.locator('button').evaluateAll((bs) => bs.map((b) => ({ t: b.textContent!.trim(), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })));
  expect(keys.filter((k) => k.w < 44 || k.h < 44)).toEqual([]);
  const letters = keys.map((k) => k.t).filter((t) => /^[A-Z]$/.test(t));
  expect(letters.join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide).toBeLessThanOrEqual(0);
});

test('Pocket: the arrows of the list line up in a column of their own', async ({ page }) => {
  await settings(page, TEN);
  await page.goto('./#/pocket');
  const rows = await page.locator('.chev').evaluateAll((cs) => cs.map((c) => ({ x: Math.round(c.getBoundingClientRect().right), row: Math.round(c.parentElement!.getBoundingClientRect().right) })));
  expect(rows.length).toBeGreaterThan(3);
  expect(new Set(rows.map((r) => r.x)).size).toBe(1);
  for (const r of rows) expect(r.row - r.x).toBeLessThan(24);
});

test('Send drill: Stop ends the round and goes back to the choices', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...LAST, input: 'straight', sendWpm: 15 });
  await page.goto('./#/practice/send');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText(/reads?|Send/).first()).toBeVisible();
  await page.waitForTimeout(500);
  await keySpace(page, 'E T');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test('Listen only pauses, and Resume goes on', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...TEN, listenPause: 1 });
  await page.goto('./#/pocket/listen');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect.poll(async () => (await cw(page)).length).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Pause' }).click();
  const n = (await cw(page)).length;
  await page.waitForTimeout(3500);
  expect((await cw(page)).length).toBe(n);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(async () => (await cw(page)).length).toBeGreaterThan(n);
});

test('QSO: the newest line shows once, and the results show the whole contact without the transcript', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page);
  await settings(page, { ...BASE, charWpm: 30, sendWpm: 30, input: 'straight', you: STATION });
  await page.goto('./#/qso');
  const slider = page.getByRole('slider', { name: 'Station character speed' });
  await slider.focus();
  await page.keyboard.press('End');
  await page.getByRole('slider', { name: 'Station overall speed' }).focus();
  await page.keyboard.press('End');
  const show = page.getByRole('switch', { name: 'Show transcript' }).or(page.getByRole('checkbox', { name: 'Show transcript' })).first();
  if (await show.isChecked().catch(() => true)) await page.getByText('Show transcript').click();
  await page.getByRole('button', { name: 'Start QSO' }).click();
  await expect(page.getByText('Your turn', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.line')).toHaveCount(0);
  await page.getByRole('button', { name: /^Stop/ }).click();
  await expect(page.locator('.log .line').first()).toBeVisible();
});

test('QSO on a phone: the first call is on screen once', async ({ page }) => {
  test.skip(!narrow(page));
  test.setTimeout(90_000);
  await settings(page, { ...BASE, charWpm: 30, sendWpm: 30, input: 'straight', you: STATION });
  await page.goto('./#/qso');
  await page.getByRole('button', { name: 'Start QSO' }).click();
  await expect(page.getByText('Your turn', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.line:visible')).toHaveCount(1);
});

test('Lessons opened from a character starts at that lesson', async ({ page }) => {
  await settings(page, LAST);
  await page.goto('./#/practice/lessons/koch-20');
  const row = page.locator('.lessons button[data-lesson]:focus');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Lesson 20');
  await expect(row).toBeInViewport();
});

test('? lists the keys, and its own keys do nothing to the screen behind', async ({ page }) => {
  test.skip(narrow(page));
  await instrument(page);
  await settings(page, LAST);
  await page.goto('./#/practice/copy/chars');
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await page.keyboard.press('?');
  const list = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(page).toHaveURL(/practice\/copy\/chars/);
  // While a drill runs, ? is an answer.
  await page.getByRole('button', { name: 'Start' }).click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  await page.waitForTimeout(800);
  await page.keyboard.press('?');
  await expect(list).toHaveCount(0);
  await expect(page.getByText(/^(Right|Missed)$/).first()).toBeVisible();
});

test('Progress lists recent sessions by the names of their screens', async ({ page }) => {
  await settings(page, TEN);
  await page.goto('./#/progress');
  await seed(page);
  await page.reload();
  await page.getByRole('button', { name: 'Show recent sessions' }).click();
  const rows = page.locator('.recent li');
  expect(await rows.count()).toBeLessThanOrEqual(15);
  await expect(rows.first()).toBeVisible();
  for (const t of await rows.allTextContents()) expect(t).not.toMatch(/undefined|NaN|class:|pocket-/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('an LICW exercise played on your own text is recorded as your own', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, track: 'licw', exercisePrefs: { 'bc1/familiarity': { source: 'text', text: null } } });
  await page.goto('./#/practice/class/bc1/familiarity');
  await page.getByRole('button', { name: 'Paste text' }).click();
  await page.getByLabel('Text', { exact: true }).fill('TEA EAT ATE TEA EAT ATE');
  await page.getByRole('button', { name: 'Save text' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect.poll(async () => (await cw(page)).length, { timeout: 20_000 }).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Pause' }).click();
  const n = (await cw(page)).length;
  await page.getByRole('button', { name: 'Repeat this line' }).click();
  await expect.poll(async () => (await cw(page)).length).toBe(n + 1);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: /^Stop/ }).click();
  await expect.poll(async () => (await sessions(page)).length).toBe(1);
  expect((await sessions(page))[0].own).toBe(true);
});

test('on a computer the choices of a drill and Start share a panel', async ({ page }) => {
  test.skip(narrow(page));
  await settings(page, TEN);
  await page.goto('./#/practice/copy');
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  const p = await box(page, '.panel');
  const b = (await page.getByRole('button', { name: 'Start' }).boundingBox())!;
  expect(b.y).toBeGreaterThan(p.y);
  expect(b.y + b.height).toBeLessThanOrEqual(p.y + p.height);
});
