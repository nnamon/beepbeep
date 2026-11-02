// A VBand USB adapter turns a real key into keyboard keys: left Ctrl for a
// straight key or the dit paddle, right Ctrl for the dah paddle. [ and ] work
// the same way, as on VBand's own site.
import { test, expect, type Page } from '@playwright/test';
import { BASE, keyPaddle, keySpace, settings } from './probe';

async function live(page: Page, input: string) {
  await settings(page, { ...BASE, input, sendWpm: 15 });
  await page.goto('./#/practice/live');
  await page.getByRole('button', { name: 'Start' }).click();
}

const decoded = (page: Page) => page.getByLabel('Decoded sending');

for (const code of ['ControlLeft', 'ControlRight', 'BracketLeft', 'BracketRight']) {
  test(`straight key: ${code} keys it`, async ({ page }) => {
    await live(page, 'straight');
    await keySpace(page, 'CQ', 15, code);
    await expect(decoded(page)).toContainText('CQ', { timeout: 10_000 });
  });
}

for (const [dit, dah] of [
  ['ControlLeft', 'ControlRight'],
  ['BracketLeft', 'BracketRight'],
]) {
  test(`paddles: ${dit} for dit, ${dah} for dah`, async ({ page }) => {
    await live(page, 'iambicA');
    await keyPaddle(page, 'CQ', 15, { dit, dah });
    await expect(decoded(page)).toContainText('CQ', { timeout: 10_000 });
  });
}

test('from a text box, Space types but a VBand adapter still keys', async ({ page }) => {
  await live(page, 'straight');
  await page.evaluate(() => {
    const box = document.createElement('input');
    box.id = 'probe-box';
    document.querySelector('main')!.append(box);
    box.focus();
  });
  // Space in the text box is typing, not keying: a dah (T) must not be read.
  await keySpace(page, 'T', 15, 'Space', '#probe-box');
  await keySpace(page, 'CQ', 15, 'ControlLeft', '#probe-box');
  await expect(decoded(page)).toContainText('CQ', { timeout: 10_000 });
  expect((await decoded(page).innerText()).replace(/\s+/g, '')).toBe('CQ');
});

// Before: a key let go while the window was in the background (Ctrl+Tab to
// another tab) never reached the page, and the key stayed down.
test('a key held when the window loses focus is let go', async ({ page }) => {
  await live(page, 'straight');
  await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true })));
  await expect(page.locator('.led.on').first()).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.led.on')).toHaveCount(0);
});
