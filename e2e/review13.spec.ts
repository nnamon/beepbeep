// The microphone line before the microphone is on, prosign keys in Tell two
// apart, buttons when the theme changes, and results on a narrow phone.
import { test, expect } from '@playwright/test';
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
