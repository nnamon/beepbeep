// KN from the ( key, the time that is saved, results on Stop, a callsign to copy,
// lamps that follow the key, and first visits.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, keySpace, played, sessions, settings } from './probe';

const narrow = (page: Page) => page.viewportSize()!.width <= 760;
const LAST = { ...BASE, level: { koch: 'koch-44', licw: 'licw-bc1-REA' } };
const TEN = { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } };
const FIRST = { ...BASE, level: { koch: 'koch-1', licw: 'licw-bc1-REA' } };
const cw = async (page: Page) => (await played(page)).filter((p) => p.kind === 'cw');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const what = (page: Page) => page.locator('.display .what');

test('the ( key answers with KN, as the screen says', async ({ page }) => {
  test.skip(narrow(page));
  await settings(page, { ...LAST });
  await page.goto('./#/practice/ttr');
  // Find the keys has no sound and no time: press through to KN, if it comes up.
  for (let round = 0; round < 60; round++) {
    await button(page, 'Find the keys').click();
    for (let k = 0; k < 5; k++) {
      const t = (await page.locator('.display .text').innerText()).trim();
      if (t === 'KN') {
        await page.keyboard.press('(');
        await expect(page.getByText(/You pressed/)).toHaveCount(0);
        return void (await expect(page.locator('.display').or(button(page, 'Find the keys')).first()).toBeVisible());
      }
      await page.keyboard.press({ AR: '+', BT: '=', SK: '*', BK: '%' }[t] ?? t);
    }
  }
  throw new Error('KN never came up');
});

test('Time to recognise saves the time you had, not the one for the next round', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page);
  await settings(page, { ...BASE, track: 'licw', licwStrict: true, useCourseSpeeds: false, charWpm: 30, ttrDelay: 0.5 });
  await page.goto('./#/practice/ttr');
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length, { timeout: 60_000 }).toBeGreaterThan(12);
  await button(page, 'Stop').click();
  // Nothing was answered, so the next round gives longer; this one had half a second throughout.
  await expect(page.locator('.delay .figure')).not.toContainText('0.50');
  await expect.poll(async () => (await sessions(page))[0]?.ttrDelay).toBe(0.5);
});

test('an answer to Time to recognise typed while it plays shows at once', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...LAST, charWpm: 5, effectiveWpm: 5 });
  await page.goto('./#/practice/ttr');
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  await page.keyboard.press('E');
  await expect(what(page)).toHaveText('Answer entered', { timeout: 1000 });
});

test('Send drill: Stop shows what you sent, and it is saved once', async ({ page }) => {
  test.skip(narrow(page));
  await instrument(page);
  await settings(page, { ...TEN, input: 'straight', sendWpm: 15 });
  await page.goto('./#/practice/send');
  await button(page, /^Start/).click();
  const text = (await page.locator('.display .face .text').innerText()).replace(/\s+/g, ' ').trim();
  await expect(what(page)).toHaveText('Start sending');
  await keySpace(page, text, 15);
  await expect(what(page)).toHaveText('Sending');
  await button(page, /^Done/).click();
  await expect(page.locator('.matched')).toContainText('characters matched');
  await expect(button(page, /^Play both/)).toBeVisible();
  await button(page, /^Stop/).click();
  await expect(page.getByText('Text sent')).toBeVisible();
  await expect(page.getByText('Timing of your last send')).toBeVisible();
  // Leaving now saves nothing twice.
  await button(page, 'Change options').click();
  await expect(button(page, /^Start/)).toBeVisible();
  expect((await sessions(page)).filter((s) => s.mode === 'send')).toHaveLength(1);
});

test('Send drill: the lamp is lit only while the key is down', async ({ page }) => {
  test.skip(narrow(page));
  await instrument(page);
  await settings(page, { ...TEN, input: 'straight', overTimeout: 6 });
  await page.goto('./#/practice/send');
  await button(page, /^Start/).click();
  await expect(page.locator('.lamp')).not.toHaveClass(/live/);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.down('Space');
  await expect(page.locator('.lamp')).toHaveClass(/live/);
  await page.keyboard.up('Space');
  await expect(page.locator('.lamp')).not.toHaveClass(/live/);
});

test('Hear it, send it: Enter presses Done', async ({ page }) => {
  test.skip(narrow(page));
  await instrument(page);
  // At 5 wpm a pause has to be over 2 seconds long to end the answer by itself.
  await settings(page, { ...TEN, input: 'straight', comfortWpm: 5 });
  await page.goto('./#/practice/hear-send');
  await button(page, /^Start/).click();
  await expect(what(page)).toHaveText('Start sending', { timeout: 15_000 });
  await keySpace(page, 'E', 5);
  await page.keyboard.press('Enter');
  await expect(button(page, /^Send it again/).or(page.locator('.display.ok')).first()).toBeVisible({ timeout: 1500 });
});

test('a QSO has a box for the callsign', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...LAST, input: 'straight', you: { call: '9V1NE', name: 'SAM', qth: 'SINGAPORE', state: '', skcc: '' } });
  await page.goto('./#/qso');
  await button(page, 'Start QSO').click();
  await expect(page.getByLabel(/^Callsign/)).toBeVisible();
});

test('Tell two apart: the pads take no answer before the sound has started, and say so', async ({ page }) => {
  await instrument(page);
  await settings(page, TEN);
  await page.goto('./#/practice/pair');
  // In the page: the first look is in the same moment as the press.
  const first = await button(page, /^Start/).evaluate(async (e: HTMLElement) => {
    e.click();
    for (let k = 0; k < 200; k++) {
      const pads = [...document.querySelectorAll('.pads:not(.preview) .pad')];
      if (pads.length) return pads.map((p) => p.getAttribute('aria-disabled'));
      await new Promise((r) => setTimeout(r, 1));
    }
    return null;
  });
  expect(first).toEqual(['true', 'true']);
  await expect(page.locator('.pads .pad[aria-disabled]')).toHaveCount(0, { timeout: 5000 });
});

test('Tell two apart on a phone: the pads fill the space above the buttons', async ({ page }) => {
  test.skip(!narrow(page));
  await instrument(page);
  await settings(page, TEN);
  await page.goto('./#/practice/pair');
  await button(page, /^Start/).click();
  const pad = (await page.locator('.pads .pad').first().boundingBox())!;
  const replay = (await button(page, /^Replay/).boundingBox())!;
  expect(replay.y - (pad.y + pad.height)).toBeLessThan(40);
});

test('the first visit: Today says how to begin, and the first drill starts with a try', async ({ page }) => {
  await settings(page, { ...FIRST, guideSeen: false, spotTried: false });
  await page.goto('./#/practice/familiarity');
  await expect(page.getByText(/Catch at least 6/)).toHaveCount(0);
  await expect(button(page, 'Try 5 sounds')).toBeVisible();
  await expect(button(page, 'Start the full round')).toBeVisible();
  // Once tried, the full round comes first.
  await button(page, 'Try 5 sounds').click();
  await button(page, 'Stop').click();
  await expect(button(page, 'Start')).toBeVisible();
  await expect(page.getByText(/Catch at least 6/)).toBeVisible();
});

test('on iPhone, past the first lesson the sound bar offers a test tone', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await settings(page, { ...LAST, guideSeen: false });
  await page.goto('./#/practice');
  await expect(page.getByText(/to hear a test tone/)).toBeVisible();
  await expect(page.getByText(/your first character/)).toHaveCount(0);
});

test('Sprint names the lesson that opens each kind of round', async ({ page }) => {
  await settings(page, FIRST);
  await page.goto('./#/practice/sprint');
  await expect(page.getByText(/Words open at Lesson \d+, and callsigns open at Lesson \d+\./)).toBeVisible();
  await expect(button(page, 'Start')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Choose a lesson' })).toBeVisible();
});

test('nothing in a drill title is cut off on a phone', async ({ page }) => {
  test.skip(!narrow(page));
  await instrument(page);
  await settings(page, LAST);
  for (const p of ['ttr', 'copy', 'sprint', 'pair', 'ifr', 'hear-send']) {
    await page.goto('./#/practice');
    await page.goto(`./#/practice/${p}`);
    await button(page, /^Start/).first().click();
    const cut = await page.locator('.eyebrow').evaluate((e) => e.scrollWidth > e.clientWidth + 1);
    expect(cut, p).toBe(false);
  }
});

test('the answer keys are never empty', async ({ page }) => {
  test.skip(!narrow(page));
  // A set of 26 letters and nothing else gets the full keyboard; its other layer has every digit.
  await instrument(page);
  await settings(page, LAST);
  await page.goto('./#/pocket/custom');
  await button(page, 'Letters').click();
  await button(page, 'Start a round').click();
  await expect(page.locator('.kb').getByRole('button', { name: /^[A-Z]$/ })).toHaveCount(26);
  await button(page, '123').click();
  await expect(page.locator('.kb').getByRole('button', { name: /^\d$/ })).toHaveCount(10);
});

test('Learn QSOs without a callsign: one press starts, and the form waits behind a button', async ({ page }) => {
  await settings(page, LAST);
  await page.goto('./#/qso/learn/answer-cq');
  await expect(button(page, 'Start with practice details')).toBeVisible();
  await expect(page.getByLabel(/^Name/)).toHaveCount(0);
  await button(page, 'Enter my details').click();
  await expect(page.getByLabel(/^Name/)).toBeVisible();
});
