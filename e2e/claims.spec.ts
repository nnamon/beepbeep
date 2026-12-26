// What a screen says about a round is what happened in it, and each control
// does what its label says.
import { test, expect, type Page } from '@playwright/test';
import { buildSchedule } from '../src/lib/morse/schedule';
import { BASE, instrument, keySpace, played, seen, sessions, settings } from './probe';

test.skip(({ browserName }) => browserName !== 'chromium');

const KOCH = { track: 'koch', level: { koch: 'koch-3', licw: 'licw-bc1-REA' }, input: 'straight' };
const LAST = { ...KOCH, level: { koch: 'koch-44', licw: 'licw-bc1-REA' } };
const STRICT_BC = { ...KOCH, track: 'licw', licwStrict: true };

async function heard(page: Page, n: number): Promise<string> {
  await expect.poll(async () => (await played(page)).filter((p) => p.kind === 'cw').length, { timeout: 10_000 }).toBeGreaterThan(n);
  return (await played(page)).filter((x) => x.kind === 'cw')[n].text;
}
const start = (page: Page) => page.getByRole('button', { name: /^(Start|Play)/ }).last().click();

for (const [name, path] of [['TTR', 'practice/ttr'], ['Pocket', 'pocket/round/characters'], ['Sprint', 'practice/sprint'], ['Sound surfing', 'practice/ifr']] as const) {
  test(`${name}: a round stopped early is recorded as part of a round`, async ({ page }) => {
    test.setTimeout(60_000);
    await instrument(page);
    await settings(page, { ...BASE, ...KOCH });
    if (name === 'Pocket') await seen(page, 'KMRSU');
    await page.goto(`./#/${path}`);
    await start(page);
    await heard(page, 0);
    await page.waitForTimeout(name === 'Sound surfing' ? 7000 : 1500);
    await page.keyboard.press('K');
    if (name === 'Sprint') await page.keyboard.press('Enter');
    await page.waitForTimeout(name === 'Sound surfing' ? 100 : 1500);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await sessions(page)).length).toBe(1);
    expect((await sessions(page))[0].partial).toBe(true);
  });
}

test('The bar of a round marks the next question only while it plays or waits for an answer', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...LAST });
  await page.goto('./#/practice/copy/groups');
  await start(page);
  await heard(page, 0);
  await expect(page.locator('.round .now')).toHaveCount(1);
  await page.keyboard.press('E');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^(Right|Missed)$/)).toBeVisible();
  await expect(page.locator('.round .miss')).toHaveCount(1);
  await expect(page.locator('.round .now')).toHaveCount(0);
});

test('TTR: the bar starts to empty when the character has ended, not when it starts', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...LAST, charWpm: 12, effectiveWpm: 12, ttrDelay: 3 });
  await page.goto('./#/practice/ttr');
  await start(page);
  await heard(page, 0);
  expect(await page.locator('.scale .counting').count()).toBe(0);
  await expect(page.locator('.scale .counting')).toHaveCount(1, { timeout: 4000 });
});

test('TTR: an answer given early does not start the bar of the next character', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...LAST, charWpm: 5, effectiveWpm: 5, ttrDelay: 3 });
  await page.goto('./#/practice/ttr');
  await page.evaluate(() => {
    const w = window as unknown as { __bars: number[] };
    w.__bars = [];
    let on = false;
    setInterval(() => {
      const now = !!document.querySelector('.scale .counting');
      if (now && !on) w.__bars.push(performance.now());
      on = now;
    }, 20);
  });
  // The first 2 are answered as they start; the third is left to play out.
  await start(page);
  await heard(page, 0);
  await page.keyboard.press('E');
  await heard(page, 1);
  await page.keyboard.press('E');
  await heard(page, 2);
  const third = (await played(page)).filter((p) => p.kind === 'cw')[2];
  await expect.poll(() => page.evaluate(() => (window as unknown as { __bars: number[] }).__bars.length), { timeout: 15_000 }).toBe(1);
  const [at] = await page.evaluate(() => (window as unknown as { __bars: number[] }).__bars);
  // It starts when the third has played, not before.
  expect(at).toBeGreaterThan(third.at + third.dur * 1000 - 400);
});

test('Sound surfing: stopped early, it does not raise the overall speed', async ({ page }) => {
  await instrument(page);
  // The last lesson before the prosigns, so every character is one key.
  await settings(page, { ...BASE, ...KOCH, level: { koch: 'koch-39', licw: 'licw-bc1-REA' }, charWpm: 25, effectiveWpm: 12, autoTaper: true });
  await page.goto('./#/practice/ifr');
  await start(page);
  const text = await heard(page, 0);
  // Type along with the first 6 seconds, all of it right.
  for (const c of buildSchedule(text, { charWpm: 25 }).chars.filter((c) => c.start < 5.5)) await page.keyboard.press(c.token === ' ' ? 'Space' : c.token);
  await page.waitForTimeout(5500);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Copied', { exact: true })).toBeVisible();
  await expect(page.locator('.readout, dl').first()).toContainText(/(8[5-9]|9\d|100)%/);
  await expect(page.getByText(/Overall speed went up/)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('beepbeep.settings.v1')!).effectiveWpm)).toBe(12);
});

test('Spot the new character: Space held down is one tap', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH, charWpm: 30, effectiveWpm: 30 });
  await page.goto('./#/practice/familiarity');
  await start(page);
  await expect(page.getByText('Tap whenever you hear it.')).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => {
    for (let k = 0; k < 12; k++) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', repeat: k > 0, bubbles: true, cancelable: true }));
  });
  const result = page.getByText(/^You caught \d of/);
  await expect(result).toBeVisible({ timeout: 60_000 });
  expect(await result.innerText()).not.toMatch(/with ([2-9]|\d\d) extra/);
});

test('Head copy plays at the speeds it shows', async ({ page }) => {
  await settings(page, { ...BASE, ...LAST, charWpm: 20, effectiveWpm: 10 });
  await page.goto('./#/practice/head-copy');
  await expect(page.locator('.eyebrow')).toHaveText('20 wpm, 10 overall');
});

test('Send drill draws the rhythm of the first word with a mistake', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page);
  await settings(page, { ...BASE, ...LAST, sendWpm: 20, overTimeout: 10 });
  await page.goto('./#/practice/send');
  await page.getByRole('radio', { name: 'Phrases' }).click();
  await start(page);
  const want = (await page.locator('.display .text').first().innerText()).replace(/\s+/g, ' ').trim();
  const first = want.split(' ')[0];
  // The first word wrong, the rest as asked.
  await keySpace(page, [first === 'EE' ? 'TT' : 'EE', ...want.split(' ').slice(1)].join(' '), 20);
  await page.keyboard.press('Enter');
  await expect(page.getByText(/characters matched/)).toBeVisible({ timeout: 15_000 });
  const drawn = (await page.locator('.rhythm .over').last().innerText()).replace(/\s+/g, '');
  expect(drawn).toBe(first);
});

test('QSO: practice details start a contact without a callsign, and Settings keeps its own', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...LAST, you: { call: '', name: '', qth: '', state: '', skcc: '' } });
  await page.goto('./#/qso');
  await page.getByRole('button', { name: 'Use practice details' }).click();
  await expect(page.getByText('You are using practice details')).toBeVisible();
  await page.getByRole('button', { name: /^Start/ }).last().click();
  await heard(page, 0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('beepbeep.settings.v1')!).you.call)).toBe('');
});

test('Strict mode in BC: Settings offers no paddles', async ({ page }) => {
  await settings(page, { ...BASE, ...STRICT_BC });
  await page.goto('./#/settings');
  const input = page.locator('#set-input');
  await expect(input).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Straight key' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Paddles/ })).toHaveCount(0);
});

test('Character reference: Hear any text plays what you type', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...LAST });
  await page.goto('./#/reference');
  await page.getByLabel('Hear any text').fill('cq de 9v1ne');
  await page.keyboard.press('Enter');
  expect(await heard(page, 0)).toBe('CQ DE 9V1NE');
});

test('Pocket: the speeds can be changed before a round', async ({ page }) => {
  await settings(page, { ...BASE, ...LAST });
  await page.goto('./#/pocket');
  await page.getByRole('button', { name: 'Change speeds' }).click();
  await expect(page.locator('#pocket-speeds')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close speeds' })).toHaveAttribute('aria-expanded', 'true');
});

test('Listen only waits as long as you chose before the name', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH, voice: 'off' });
  await page.goto('./#/pocket/listen');
  await page.getByRole('radio', { name: '3 seconds' }).click();
  await start(page);
  await heard(page, 0);
  await page.waitForTimeout(2300);
  await expect(page.getByText('It was', { exact: true })).toHaveCount(0);
  await expect(page.getByText('It was', { exact: true })).toBeVisible({ timeout: 3000 });
});

test('A phone 360 px wide: every answer key of the longest lesson is at least 44 px each way', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, baseURL: test.info().project.use.baseURL });
  const page = await ctx.newPage();
  await instrument(page);
  await settings(page, { ...BASE, ...LAST });
  await page.goto('./#/practice/copy/groups');
  await start(page);
  await heard(page, 0);
  const small = async () =>
    page.locator('.kb button').evaluateAll((bs) => bs.map((b) => ({ t: b.textContent!.trim(), r: b.getBoundingClientRect() })).filter((b) => b.r.width < 44 || b.r.height < 44 || b.r.right > 360).map((b) => `${b.t} ${Math.round(b.r.width)}x${Math.round(b.r.height)}`));
  expect(await page.locator('.kb button').count()).toBeGreaterThan(20);
  expect(await small()).toEqual([]);
  await page.getByRole('button', { name: '123' }).click();
  expect(await small()).toEqual([]);
  await ctx.close();
});

test('QSO on a wide screen: the line the station just sent shows once', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...LAST, qsoWpm: 30, you: { call: '9V1NE', name: 'AMY', qth: 'SINGAPORE', state: '', skcc: '' } });
  await page.goto('./#/qso');
  await page.getByRole('button', { name: 'Start QSO' }).click();
  await expect(page.getByText('Your turn', { exact: true })).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('.line:visible')).toHaveCount(1);
});
