// Rounds, answers and feedback: what a round says and records while it runs,
// and data that must not be lost or changed without a yes.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, keySpace, played, sessions, settings } from './probe';
import { seed } from './seed';

test.skip(({ browserName }) => browserName !== 'chromium');

const KOCH = { track: 'koch', level: { koch: 'koch-3', licw: 'licw-bc1-REA' }, input: 'straight' };
const LAST = { ...KOCH, level: { koch: 'koch-44', licw: 'licw-bc1-REA' } };

async function heard(page: Page, n: number): Promise<string> {
  await expect.poll(async () => (await played(page)).filter((p) => p.kind === 'cw').length, { timeout: 10_000 }).toBeGreaterThan(n);
  return (await played(page)).filter((x) => x.kind === 'cw')[n].text;
}

// Before: the space key did nothing, and the phrase typed right was marked wrong.
test('Copy drill, Short phrases: typed right with its space, a phrase is right; without it, it is missed', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...LAST });
  await page.goto('./#/practice/copy/context');
  await page.getByRole('button', { name: /^Start/ }).click();
  const one = await heard(page, 0);
  expect(one).toContain(' ');
  await page.waitForTimeout(300);
  for (const c of one) await page.keyboard.press(c === ' ' ? 'Space' : c);
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^(Right|Missed)$/)).toHaveText('Right', { timeout: 15_000 });
  await page.keyboard.press('Enter');
  const two = await heard(page, 1);
  await page.waitForTimeout(300);
  for (const c of two.replaceAll(' ', '')) await page.keyboard.press(c);
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^(Right|Missed)$/)).toHaveText('Missed', { timeout: 15_000 });
});

// Before: the count moved on to 2 while the first answer was still showing, and
// the screen said to type while the group was still playing.
test('Copy drill: says Receiving until the last tone, and the first result is number 1', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...LAST, effectiveWpm: 8 });
  await page.goto('./#/practice/copy/groups');
  await page.getByRole('button', { name: /^Start/ }).click();
  await heard(page, 0);
  const label = page.locator('.answer .label').first();
  await page.waitForTimeout(700);
  await expect(label).toHaveText('Receiving');
  await expect(label).toHaveText('Type what you heard', { timeout: 20_000 });
  await page.keyboard.press('E');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^(Right|Missed)$/)).toBeVisible();
  await expect(page.locator('.count')).toHaveText('1 / 20');
  await expect(page.getByRole('status').filter({ hasText: '1 of 20. Missed.' })).toHaveCount(1);
});

// Before: the time from opening the page counted, and a second round counted the first one again.
test('Copy drill: the time recorded is the practice, not the time the page was open', async ({ page }) => {
  await page.clock.install();
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH });
  await page.goto('./#/practice/copy/chars');
  await page.waitForTimeout(500);
  await page.clock.fastForward('10:00');
  await page.getByRole('button', { name: /^Start/ }).click();
  await heard(page, 0);
  await page.waitForTimeout(1500);
  await page.keyboard.press('K');
  await expect(page.getByText(/^(Right|Missed)$/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Characters right', { exact: true })).toBeVisible();
  const [s] = await sessions(page);
  expect(s.seconds as number).toBeLessThan(60);
});

test('Today: a round stopped early does not tick the step', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH });
  await page.goto('./#/practice');
  const step = page.locator('ol.steps li').filter({ hasText: 'Copy drill' });
  await step.locator('a').click();
  await page.getByRole('button', { name: /^Start/ }).click();
  await heard(page, 0);
  await page.waitForTimeout(1500);
  for (const c of 'KMKMK') await page.keyboard.press(c);
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^(Right|Missed)$/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Characters right', { exact: true })).toBeVisible();
  await page.locator('a.back').click();
  await expect(step.getByRole('checkbox')).toHaveAttribute('aria-checked', 'false');
});

for (const [cue, strictMode, changes] of [['steady', false, 1], ['flash', false, 4], ['flash', true, 1]] as const) {
  test(`The light while Morse plays: ${cue}${strictMode ? ' in strict mode' : ''} ${changes === 1 ? 'does not show the rhythm' : 'follows each dit'}`, async ({ page }) => {
    await instrument(page);
    await settings(page, { ...BASE, track: strictMode ? 'licw' : 'koch', licwStrict: strictMode, level: { koch: 'koch-44', licw: 'licw-bc1-REA' }, visualCue: cue, pitch: 600 });
    await page.goto('./#/settings');
    await page.evaluate(() => {
      const w = window as unknown as { __lit: number };
      w.__lit = 0;
      new MutationObserver(() => {
        if (document.querySelector('.cue')!.classList.contains('on')) w.__lit++;
      }).observe(document.querySelector('.cue')!, { attributes: true, attributeFilter: ['class'] });
    });
    // VVV: 12 sounds.
    await page.getByRole('button', { name: 'Play a test tone' }).click();
    await page.waitForTimeout(3500);
    const lit = await page.evaluate(() => (window as unknown as { __lit: number }).__lit);
    if (changes === 1) expect(lit).toBe(1);
    else expect(lit).toBeGreaterThan(4);
  });
}

test('Listen only in strict mode with spoken answers off: says why it cannot start, and turns them on', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, track: 'licw', licwStrict: true, voice: 'off' });
  await page.goto('./#/pocket/listen');
  await expect(page.getByRole('button', { name: /^Start/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Turn on spoken answers' }).click();
  await expect(page.getByRole('button', { name: /^Start/ })).toBeEnabled();
});

// Before: listening stopped 8 seconds after it began, in the middle of a slow word, and a miss was shown for 2.6 seconds.
test('Hear it, send it: a slow sender is not cut off, and a miss waits for Next', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page);
  await settings(page, { ...BASE, ...LAST, sendWpm: 5, comfortWpm: 20 });
  await page.goto('./#/practice/hear-send');
  await page.getByRole('button', { name: /^Start/ }).click();
  await expect(page.getByText('Send it back', { exact: true })).toBeVisible({ timeout: 10_000 });
  // About 12 seconds of keying at 5 wpm.
  await keySpace(page, 'QQQQ', 5);
  await expect(page.getByRole('button', { name: /^Next/ })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.stage')).toContainText('Decoded Q Q Q Q');
  await page.waitForTimeout(4000);
  await expect(page.getByRole('button', { name: /^Send it again/ })).toBeVisible();
  await page.getByRole('button', { name: /^Next/ }).click();
  await expect(page.getByText('Listen', { exact: true })).toBeVisible();
});

test('Import says what is in the file and what it replaces, and Cancel changes nothing', async ({ page }) => {
  await settings(page, { ...BASE, ...KOCH });
  await page.goto('./#/progress');
  await seed(page);
  await page.goto('./#/settings');
  const file = { app: 'beepbeep', version: 1, sessions: [{ at: Date.now(), mode: 'copy', seconds: 60, sending: false, items: 20, accuracy: 0.9, wpm: 12 }], kv: [{ key: 'texts', value: [{ id: 'a', name: 'Mine', text: 'CQ CQ', at: 1 }] }], settings: { theme: 'light' } };
  const load = () => page.locator('input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await load();
  const ask = page.getByRole('group', { name: 'Replace the data on this device?' });
  await expect(ask).toContainText('backup.json has 1 session, 0 QSOs and 1 saved text. This device has 48 sessions, 1 QSO and 0 saved texts.');
  await expect(ask).toContainText('replaces your progress, saved texts and Pocket custom set, and your settings.');
  await expect(ask).toContainText('Your recorded voice clips stay on this device.');
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(ask).toHaveCount(0);
  expect((await sessions(page)).length).toBe(48);
  await load();
  const download = page.waitForEvent('download');
  await ask.getByRole('button', { name: 'Export current data' }).click();
  expect((await download).suggestedFilename()).toMatch(/^beepbeep-.*\.json$/);
  await ask.getByRole('button', { name: 'Replace data' }).click();
  await expect(page.getByText('Imported 1 session, 0 QSOs and 1 saved text.')).toBeVisible();
  expect((await sessions(page)).length).toBe(1);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

// Before: Use practice details wrote N0CALL, SAM and SINGAPORE into Settings.
test('Learn QSOs: practice details are for the lesson and leave Settings as they were', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH, qsoInput: 'type', you: { call: '', name: 'MEI', qth: '', state: '', skcc: '' } });
  await page.goto('./#/qso/learn/answer-cq');
  await page.getByRole('button', { name: 'Start with practice details' }).click();
  await expect(page.getByText(/Step 1 of/)).toBeVisible();
  // A reload keeps the lesson, with the same details.
  await page.reload();
  await expect(page.getByText(/Step 1 of/)).toBeVisible();
  const you = await page.evaluate(() => JSON.parse(localStorage.getItem('beepbeep.settings.v1')!).you);
  expect(you).toEqual({ call: '', name: 'MEI', qth: '', state: '', skcc: '' });
  await page.goto('./#/qso/learn');
  await expect(page.getByText('Practice details: N0CALL · SAM')).toBeVisible();
  await page.getByRole('button', { name: 'Use my own details' }).click();
  await page.getByRole('button', { name: 'Enter my details' }).click();
  await expect(page.getByLabel('Name')).toHaveValue('MEI');
});

test('Setup: the input can be tried before calibrating', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH, sendWpm: 15 });
  await page.goto('./#/setup');
  await expect(page.getByText('Hold Space on the keyboard to test it.')).toBeVisible();
  // Opened by its address, so the browser keeps sound off until a press.
  await page.keyboard.press('Space');
  await page.waitForTimeout(3000);
  await keySpace(page, 'CQ', 15);
  await expect(page.locator('.test')).toContainText('CQ', { timeout: 6000 });
  // Calibrating has the key to itself: the test makes way for it.
  await page.getByRole('button', { name: 'Calibrate' }).click();
  await expect(page.locator('.test')).toHaveCount(0);
});

test('Lessons: hearing a lesson does not choose it', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH });
  await page.goto('./#/practice/lessons');
  await page.getByRole('button', { name: 'Hear A', exact: true }).click();
  expect(await heard(page, 0)).toBe('A');
  await expect(page).toHaveURL(/lessons$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('beepbeep.settings.v1')!).level.koch)).toBe('koch-3');
});

test('Character reference: two characters can be heard one after the other', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH });
  await page.goto('./#/reference');
  await page.getByRole('button', { name: 'Play K', exact: true }).click();
  await page.getByRole('button', { name: 'Play M', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Tell them apart' })).toBeVisible();
  const n = (await played(page)).filter((p) => p.kind === 'cw').length;
  await page.getByRole('button', { name: 'Hear both' }).click();
  expect(await heard(page, n)).toBe('K');
  expect(await heard(page, n + 1)).toBe('M');
});

test('Your text: a file with nothing to play is refused, and a good one shows what plays first', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ...KOCH });
  await page.goto('./#/practice/copy');
  await page.getByRole('radio', { name: 'Your text' }).click();
  const file = (text: string) => page.locator('input[type="file"]').setInputFiles({ name: 'words.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await file('\n  \n');
  await expect(page.getByText('That file has no playable Morse characters. Nothing was saved.')).toBeVisible();
  await file('TNX FER CALL');
  await expect(page.locator('.preview')).toHaveText('TNX');
  await expect(page.getByText('BeepBeep will play 3 words, one at a time')).toBeVisible();
});
