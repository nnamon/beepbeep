// From a result to the drill for its mistake and back, keys reached with Tab,
// and Pocket on the stages past the lessons.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, played, settings } from './probe';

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

test('Copy drill: Practise starts a round for the character missed, and its result leads back', async ({ page }) => {
  test.setTimeout(120_000);
  await instrument(page);
  await settings(page, koch(5));
  await page.goto('./#/practice/copy/chars');
  await button(page, 'Start').click();
  const first = await heard(page, 0);
  await page.waitForTimeout(400);
  await page.keyboard.press('Q');
  await expect(page.getByText('Missed', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await button(page, `Practise ${first}`).or(page.getByRole('link', { name: `Practise ${first}`, exact: true })).click();
  // It plays without another Start.
  await heard(page, 1);
  await expect(page.locator('main')).toContainText(`practising ${first}`);
  for (let k = 1; k <= 20; k++) {
    const item = await heard(page, k);
    await page.waitForTimeout(250);
    await page.keyboard.type(item);
    await page.keyboard.press('Enter');
    await expect(page.getByText('Right', { exact: true })).toBeVisible();
    await page.keyboard.press('Enter');
  }
  await expect(page.getByText('Characters right')).toBeVisible({ timeout: 10_000 });
  expect(await filled(page)).toEqual(['Back to Copy drill']);
  await page.getByRole('link', { name: /^Back to Copy drill/ }).click();
  await expect(page).toHaveURL(/practice\/copy\/chars$/);
  await expect(button(page, 'Start')).toBeVisible();
});

test('Copy drill for one character offers only what it can play', async ({ page }) => {
  await settings(page, koch(43));
  await page.goto('./#/practice/copy/only/K');
  await expect(page.getByRole('radio', { name: 'Groups' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Words|Short phrases|Your text/ })).toHaveCount(0);
});

test('A key reached with Tab is pressed by Enter and by Space; it does not send the answer', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(5, { lessonKeys: true }));
  await page.goto('./#/practice/copy/groups');
  await button(page, 'Start').click();
  await heard(page, 0);
  await expect(page.getByText('Type what you heard')).toBeVisible({ timeout: 15_000 });
  const show = button(page, 'Show on-screen keyboard');
  if (await show.isVisible()) await show.click();
  const kb = page.getByRole('group', { name: 'Answer keyboard' });
  await page.keyboard.press('Tab');
  const key = kb.getByRole('button', { name: 'K', exact: true });
  await key.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(page.locator('main .display')).toContainText(/K\s*K/);
  await expect(page.getByText(/^(Right|Missed)$/)).toHaveCount(0);
});

test('Pocket past the lessons: no lesson to move between, and no promise of the next one', async ({ page }) => {
  await settings(page, koch(1, { track: 'licw', licwAsked: true, licwClass: 'int1' }));
  await page.goto('./#/pocket');
  await expect(page.locator('main')).toContainText('Stage INT 1');
  await expect(button(page, 'Next lesson')).toHaveCount(0);
  await expect(page.getByText(/suggests the next lesson/)).toHaveCount(0);
  await page.goto('./#/pocket');
  await expect(page.locator('main')).toContainText('A full round has 20 questions.');
});

test('First visit on a phone: the lesson can be changed from the top of Today', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 700, 'on a computer the lesson panel is beside Today');
  await settings(page, koch(1, { guideSeen: false }));
  await page.goto('./#/practice');
  // Once it is known that nothing has been practised, too.
  await page.waitForTimeout(1500);
  await expect(page.getByRole('link', { name: /choose another lesson/ })).toBeVisible();
});

test('On iPhone, the first character is offered only on Practice', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await settings(page, koch(1, { guideSeen: false }));
  await page.goto('./#/qso');
  await expect(button(page, 'Turn sound on')).toBeVisible();
  await expect(page.getByText(/your first character/)).toHaveCount(0);
});
