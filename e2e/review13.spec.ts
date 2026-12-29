// The microphone line before the microphone is on, prosign keys in Tell two
// apart, buttons when the theme changes, and results on a narrow phone.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, settings } from './probe';

const koch = (n: number, more: Record<string, unknown> = {}) => ({ ...BASE, track: 'koch', level: { koch: `koch-${n}`, licw: 'licw-bc1-REA' }, ...more });

test('Send drill does not say the microphone is listening before it is on', async ({ page }) => {
  await settings(page, koch(5, { input: 'mic' }));
  await page.goto('./#/practice/send');
  await expect(page.getByText('The microphone turns on when you start.')).toBeVisible();
  await expect(page.getByText(/microphone is listening/)).toHaveCount(0);
});

test('Tell two apart: + answers AR', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(43, { charWpm: 30, effectiveWpm: 30 }));
  await page.goto(`./#/practice/pair/${encodeURIComponent('<AR>')}/K`);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('main')).toContainText('1 / 20');
  await page.waitForTimeout(2500);
  await page.keyboard.press('+');
  // Answered: marked right or missed, and either way on to the next step.
  await expect(page.locator('main')).toContainText(/You pressed AR|2 \/ 20/);
});

test('A button at rest changes its colours at once with the theme', async ({ page }) => {
  await settings(page, koch(5));
  await page.goto('./#/settings');
  const slow = await page.locator('main .btn').evaluateAll((all) => all.filter((b) => !b.matches(':hover') && getComputedStyle(b).transitionDuration.split(',').some((d) => parseFloat(d) > 0)).length);
  expect(slow).toBe(0);
});

test('Guide: only the page links stay on one line', async ({ page }) => {
  await settings(page, koch(5));
  await page.goto('./#/guide');
  const wrap = await page.locator('main table').evaluateAll((all) => all.map((t) => getComputedStyle(t.querySelector('td:nth-child(2)')!).whiteSpace));
  expect(wrap.length).toBeGreaterThan(1);
  expect(wrap[0]).toBe('nowrap');
  expect(wrap.slice(1).every((w) => w === 'normal')).toBe(true);
});

test('Today on a phone: a tap on the minutes opens the step', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 700, 'on a computer the minutes have a column of their own');
  await settings(page, koch(5));
  await page.goto('./#/practice');
  const step = page.locator('.steps li:not(.next)', { has: page.locator('a') }).first();
  const at = (await step.locator('.min').boundingBox())!;
  await page.mouse.click(at.x + at.width - 8, at.y + at.height / 2);
  await expect(page).not.toHaveURL(/#\/practice$/);
});

test('Live decoder on a phone: Start is in reach on the first visit', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 700, 'the tab bar is on phones');
  await settings(page, koch(1, { input: 'mic' }));
  await page.goto('./#/practice/live');
  const start = (await page.getByRole('button', { name: 'Start', exact: true }).boundingBox())!;
  const tabs = (await page.getByRole('navigation', { name: 'Main' }).last().boundingBox())!;
  expect(start.y + start.height).toBeLessThanOrEqual(tabs.y);
});

/** How often the light came on, and every vibration asked for, from here on. */
const watchCue = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __lit: number };
    w.__lit = 0;
    const cue = document.querySelector('.cue')!;
    new MutationObserver(() => cue.classList.contains('on') && w.__lit++).observe(cue, { attributes: true, attributeFilter: ['class'] });
  });
const lit = (page: Page) => page.evaluate(() => (window as unknown as { __lit: number }).__lit);
const buzzes = (page: Page) => page.evaluate(() => (window as unknown as { __buzz: number }).__buzz);

test('Flashing light and vibration: nothing shows the rhythm until the answer is in, then a replay does', async ({ page }) => {
  await instrument(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __buzz: number };
    w.__buzz = 0;
    Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: (p: unknown) => (Array.isArray(p) && w.__buzz++, true) });
  });
  await settings(page, koch(43, { visualCue: 'flash', vibrate: true, charWpm: 12, effectiveWpm: 12 }));
  await page.goto('./#/practice/copy/only/H/5');
  await page.locator('.cue').waitFor({ state: 'attached' });
  await watchCue(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(2500);
  expect(await lit(page)).toBe(1);
  expect(await buzzes(page)).toBe(0);
  await page.keyboard.press('Q');
  await page.waitForTimeout(3000);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Missed', { exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  await watchCue(page);
  await page.getByRole('button', { name: /^Replay/ }).first().click();
  await page.waitForTimeout(3000);
  expect(await lit(page)).toBeGreaterThanOrEqual(4);
  expect(await buzzes(page)).toBeGreaterThan(0);
});

test('Answer keys on a phone: a longer lesson is in QWERTY order, without the characters it does not have', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 700, 'touch screens only');
  await settings(page, koch(20));
  await page.goto('./#/practice/copy/chars');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const letters = async () => (await page.locator('.kb .key').allInnerTexts()).map((t) => t.trim()).filter((t) => /^[A-Z]$/.test(t)).join('');
  const some = await letters();
  expect(some.length).toBeGreaterThan(8);
  expect(some).toBe([...'QWERTYUIOPASDFGHJKLZXCVBNM'].filter((c) => some.includes(c)).join(''));
});
