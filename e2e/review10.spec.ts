// A round of Time to recognise that starts afresh, held keys, vibration that
// stops, a slower replay, one character at a time to send, and a header that
// makes way on a phone held sideways.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, keySpace, played, settings } from './probe';

const narrow = (page: Page) => page.viewportSize()!.width <= 760;
const LAST = { ...BASE, level: { koch: 'koch-44', licw: 'licw-bc1-REA' } };
const TEN = { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } };
const cw = async (page: Page) => (await played(page)).filter((p) => p.kind === 'cw');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const what = (page: Page) => page.locator('.display .what');

test('Time to recognise: a new round is not judged by the answers of the last one', async ({ page }) => {
  test.setTimeout(120_000);
  await instrument(page);
  await settings(page, { ...LAST, charWpm: 40, ttrDelay: 0.3 });
  await page.goto('./#/practice/ttr');
  await button(page, 'Start').click();
  // Nothing answered: from the 8th on there is more time.
  await expect.poll(async () => (await cw(page)).length, { timeout: 60_000 }).toBeGreaterThan(9);
  await button(page, 'Stop').click();
  const before = await page.locator('.delay .figure').innerText();
  expect(before).not.toContain('0.30');
  const n = (await cw(page)).length;
  await button(page, /^(Another round|Start a full round)$/).click();
  await expect.poll(async () => (await cw(page)).length, { timeout: 30_000 }).toBeGreaterThan(n + 3);
  expect(await page.locator('.delay .figure').innerText()).toBe(before);
});

test('a key held down types one character, and Backspace held down still deletes', async ({ page }) => {
  test.skip(narrow(page));
  await instrument(page);
  await settings(page, TEN);
  await page.goto('./#/practice/copy/groups');
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  for (let i = 0; i < 4; i++) await page.keyboard.down('K');
  await page.keyboard.up('K');
  await expect(page.locator('.display .face')).toHaveText(/^\s*K\s*$/);
  await page.keyboard.press('M');
  await page.keyboard.press('R');
  for (let i = 0; i < 4; i++) await page.keyboard.down('Backspace');
  await page.keyboard.up('Backspace');
  await expect(page.locator('.display .face')).not.toContainText(/[KMR]/);
});

test('vibration stops with the sound', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __buzz: unknown[] };
    w.__buzz = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p: unknown) => (w.__buzz.push(p), true) });
  });
  await instrument(page);
  await settings(page, { ...TEN, vibrate: true });
  const buzz = () => page.evaluate(() => (window as unknown as { __buzz: unknown[] }).__buzz);
  // An example, since Morse you are asked to copy does not vibrate.
  await page.goto('./#/reference');
  await page.getByLabel('Hear any text').fill('CQ CQ CQ DE 9V1NE 9V1NE K');
  await button(page, 'Play').click();
  await expect.poll(async () => (await buzz()).length).toBe(1);
  await page.getByRole('link', { name: 'Practice', exact: true }).first().click();
  await expect.poll(async () => (await buzz()).at(-1)).toBe(0);
});

test('Tell two apart: an answer pressed while it still sounds shows as entered', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...TEN, charWpm: 5, effectiveWpm: 5 });
  await page.goto('./#/practice/pair/K/M');
  await button(page, /^Start/).click();
  await expect(page.locator('.pads .pad[aria-disabled]')).toHaveCount(0, { timeout: 5000 });
  await page.locator('.pads .pad').first().click();
  await expect(page.locator('.says')).toHaveText('Answer entered', { timeout: 1000 });
});

test('Copy drill: after a miss, Hear it slower plays the same characters with more room between them', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...TEN, charWpm: 20, effectiveWpm: 12 });
  await page.goto('./#/practice/copy/groups');
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  await page.keyboard.press('K');
  await page.keyboard.press('Enter');
  await expect(what(page)).toHaveText('Missed', { timeout: 15_000 });
  const first = (await cw(page))[0];
  await button(page, 'Hear it slower').click();
  await expect.poll(async () => (await cw(page)).length).toBe(2);
  const again = (await cw(page))[1];
  expect(again.dur).toBeGreaterThan(first.dur * 1.2);
});

test('Send drill: Characters asks for one character at a time, and a short wrong answer is not thrown away', async ({ page }) => {
  test.skip(narrow(page));
  await instrument(page);
  await settings(page, { ...TEN, input: 'straight', sendWpm: 15, overTimeout: 1.5 });
  await page.goto('./#/practice/send');
  await page.getByRole('radio', { name: 'Characters' }).click();
  await button(page, /^Start/).click();
  const text = (await page.locator('.display .face .text').innerText()).trim();
  expect(text).toMatch(/^\S$/);
  // One dit or one dah, whichever it is not.
  await keySpace(page, text === 'T' ? 'E' : 'T', 15);
  await expect(page.locator('.matched')).toHaveText('0 of 1 characters matched.', { timeout: 6000 });
});

test('Learn QSOs with typed replies does not show the microphone', async ({ page }) => {
  test.skip(!narrow(page));
  await settings(page, { ...LAST, input: 'mic', qsoInput: 'type' });
  await page.goto('./#/qso/learn');
  await expect(page.getByRole('heading', { name: 'Learn QSOs' })).toBeVisible();
  await expect(page.getByText('Mic off')).toBeHidden();
});

test('a phone on its side: the header makes way while a drill runs, and comes back', async ({ page }) => {
  test.skip(!narrow(page));
  await page.setViewportSize({ width: 740, height: 360 });
  await instrument(page);
  await settings(page, TEN);
  await page.goto('./#/practice/copy/chars');
  await expect(page.locator('header.head')).toBeVisible();
  await button(page, 'Start').click();
  await expect(page.locator('header.head')).toBeHidden();
  await page.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(page.locator('header.head')).toBeVisible();
});
