// The end of a round (one thing to press first), Pause in the listening
// drills, and a Pocket round that can be resumed.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, played, sessions, settings } from './probe';

const koch = (n: number, more: Record<string, unknown> = {}) => ({ ...BASE, track: 'koch', level: { koch: `koch-${n}`, licw: 'licw-bc1-REA' }, charWpm: 30, effectiveWpm: 30, ...more });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const cw = async (page: Page) => (await played(page)).filter((p) => p.kind === 'cw').map((p) => p.text);
async function heard(page: Page, n: number): Promise<string> {
  await expect.poll(async () => (await cw(page)).length, { timeout: 15_000 }).toBeGreaterThan(n);
  return (await cw(page))[n];
}
/** The filled buttons on screen. */
const filled = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main .btn.primary, .today-bar .btn')].filter((b) => b.checkVisibility()).map((b) => b.innerText.replace(/\s+Enter$/, '').trim()));
const hide = (page: Page, state: 'hidden' | 'visible') =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

test('Copy drill: after the same mistake twice, the drill for it is the one filled button, and Enter opens it', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(2));
  await page.goto('./#/practice/copy/only/K');
  await page.getByRole('radio', { name: 'Characters' }).click();
  await button(page, 'Start').click();
  let slips = 0;
  for (let k = 0; slips < 2 && k < 20; k++) {
    const item = await heard(page, k);
    await page.waitForTimeout(400);
    await page.keyboard.press(item === 'K' ? 'M' : item);
    if (item === 'K') slips++;
    await expect(page.getByText(/^(Right|Missed)$/)).toBeVisible();
    if (slips < 2) await page.keyboard.press('Enter');
  }
  await page.keyboard.press('Escape');
  await expect(page.getByText('You typed M instead of K 2 times.')).toBeVisible();
  expect(await filled(page)).toEqual(['Tell K and M apart']);
  await expect(page.getByText('Review answers')).toBeVisible();
  await expect(page.locator('.list')).toBeVisible();
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/practice\/pair\/K\/M$/);
});

test('Copy drill: one mistake in a round ended early asks for a full round, and keeps the drill for it folded away or second', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(2));
  await page.goto('./#/practice/copy/chars');
  await button(page, 'Start').click();
  const item = await heard(page, 0);
  await page.waitForTimeout(400);
  await page.keyboard.press(item === 'K' ? 'M' : 'K');
  await expect(page.getByText('Missed', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('You answered 1 of 20 prompts.')).toBeVisible();
  expect(await filled(page)).toEqual(['Start a full round']);
});

for (const route of ['practice/copy/words', 'practice/sprint', 'pocket/round/words'])
  test(`${route}: Pause stops the sound, and Resume plays the same thing again`, async ({ page }) => {
    await instrument(page);
    await settings(page, koch(43, { charWpm: 15, effectiveWpm: 15 }));
    await page.goto(`./#/${route}`);
    await button(page, 'Start').click();
    const item = await heard(page, 0);
    await page.keyboard.press('Q');
    await button(page, 'Pause').click();
    await expect(page.getByText('Press Resume to hear it again.')).toBeVisible();
    // Keys do nothing, and nothing plays.
    await page.keyboard.press('Z');
    await page.waitForTimeout(1500);
    expect(await cw(page)).toEqual([item]);
    await button(page, 'Resume').click();
    expect(await heard(page, 1)).toBe(item);
    // What was typed before is still there, and the Z is not.
    await expect(page.locator('.display .face')).toHaveText(/^\s*Q\s*$/);
    // Out of sight: it pauses by itself, and does not start by itself.
    await hide(page, 'hidden');
    await expect(button(page, 'Resume')).toBeVisible();
    await hide(page, 'visible');
    await page.waitForTimeout(500);
    await expect(button(page, 'Resume')).toBeVisible();
  });

test('Pocket: a round lost to a reload is offered again, goes on from the open question, and is saved once', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(43));
  await page.goto('./#/pocket/round/words');
  await button(page, 'Start').click();
  await heard(page, 0);
  await page.waitForTimeout(1200);
  await page.keyboard.type('Q');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Missed', { exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText('2 / 20')).toBeVisible();
  const open = (await cw(page)).at(-1)!;
  await page.reload();
  await expect(page.getByText('You answered 1 of 20 questions before you left this round.')).toBeVisible();
  expect(await filled(page)).toEqual(['Resume round']);
  const n = (await cw(page)).length;
  await button(page, 'Resume round').click();
  await expect(page.getByText('2 / 20')).toBeVisible();
  // The open question plays again, not a new one.
  await expect.poll(async () => (await cw(page)).length).toBeGreaterThan(n === 0 ? 0 : n);
  expect((await cw(page)).at(-1)).toBe(open);
  await button(page, 'Finish now').click();
  await expect(page.getByText('0 of 1', { exact: true })).toBeVisible();
  await expect.poll(async () => (await sessions(page)).map((s) => [s.mode, s.items])).toEqual([['pocket-words', 1]]);
  // Finished: there is nothing to resume.
  await page.reload();
  await expect(button(page, 'Start')).toBeVisible();
  await expect(button(page, 'Resume round')).toHaveCount(0);
});

test('Today: with a round still to do, the result offers it by number, and only once', async ({ page }) => {
  test.setTimeout(120_000);
  await instrument(page);
  await settings(page, koch(5, { sessionMinutes: 30, charWpm: 45, effectiveWpm: 45 }));
  await page.goto('./#/practice');
  await page.locator('.steps').getByRole('link', { name: /Copy drill/ }).click();
  await expect(page.locator('.today-bar')).toContainText(/\d rounds/);
  await button(page, 'Start').click();
  for (let k = 0; k < 20; k++) {
    await heard(page, k);
    await page.waitForTimeout(100);
    await page.keyboard.press('Q');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Missed', { exact: true })).toBeVisible();
    await page.keyboard.press('Enter');
  }
  await expect.poll(() => filled(page)).toEqual([expect.stringMatching(/^Start round 2 of \d$/)]);
  await button(page, /^Start round 2/).click();
  await heard(page, 20);
});

test('While Morse plays, a light runs along the display at one fixed pace, and not at all with reduced motion', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(43, { charWpm: 15, effectiveWpm: 15 }));
  await page.goto('./#/practice/copy/words');
  await button(page, 'Start').click();
  await heard(page, 0);
  const pace = () => page.locator('.display .run').evaluate((e) => getComputedStyle(e, '::before').animationDuration);
  expect(await pace()).toBe('2.4s');
  // Gone as soon as the sound is over.
  await expect(page.getByText('Type what you heard')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.display .run')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button(page, 'Replay').click();
  await expect(page.locator('.display .run')).toBeHidden();
});

test('Learn QSOs: a listening step uses the same display as the drills, with a progress line', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, qsoInput: 'type', you: { call: '9V1NE', name: 'AMY', qth: 'SINGAPORE', state: '', skcc: '' } });
  await page.goto('./#/qso/learn/answer-cq');
  await button(page, 'Start').click();
  await expect(page.locator('.drill .progress')).toHaveCount(1);
  for (let k = 0; k < 6 && !(await button(page, 'Play').isVisible() && (await page.locator('.fields').count())); k++) await button(page, 'Next').click();
  await expect(page.locator('.display')).toContainText('Press Play');
  await button(page, 'Play').click();
  await expect(page.locator('.display')).toContainText('Listen');
});
