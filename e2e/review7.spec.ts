// Practising a mistake straight away, pausing timed drills, a first contact
// without typing details, and notes that match the settings.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { BASE, instrument, played, sessions, settings } from './probe';
import { seed } from './seed';

const narrow = (page: Page) => page.viewportSize()!.width <= 760;
const TEN = { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } };
const LAST = { ...BASE, level: { koch: 'koch-44', licw: 'licw-bc1-REA' } };
const STATION = { call: '9V1NE', name: 'SAM', qth: 'SINGAPORE', state: '', skcc: '' };
const cw = async (page: Page) => (await played(page)).filter((p) => p.kind === 'cw');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('Progress: each mixed-up pair is a sentence on one or two lines, with a button to practise it', async ({ page }) => {
  await settings(page, LAST);
  await page.goto('./#/progress');
  await seed(page);
  await page.reload();
  const row = page.locator('.pairs li').first();
  await expect(row).toContainText('You typed 5 instead of H 4 times');
  expect((await row.locator('.said').boundingBox())!.height).toBeLessThan(60);
  await expect(row.getByRole('link', { name: 'Practise H and 5' })).toHaveAttribute('href', /practice\/pair\/H\/5$/);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('Progress: the copying chart leaves out sprints, listening and comfort rounds', async ({ page }) => {
  await settings(page, LAST);
  await page.goto('./#/progress');
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res) => { const r = indexedDB.open('beepbeep', 1); r.onsuccess = () => res(r.result); });
    const tx = db.transaction('sessions', 'readwrite');
    const at = Date.now() - 1000;
    const row = { at, seconds: 60, sending: false, items: 20, accuracy: 0.9 };
    for (const x of [{ mode: 'copy', wpm: 12, effectiveWpm: 8 }, { mode: 'pocket-listen', wpm: 30 }, { mode: 'sprint', wpm: 24 }, { mode: 'copy', comfort: true, wpm: 40 }, { mode: 'class:bc1/vet', wpm: 15 }]) tx.objectStore('sessions').add({ ...row, ...x });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  });
  await page.reload();
  const chart = page.getByRole('slider', { name: /^Copy drill speed/ });
  await expect(chart).toHaveAttribute('aria-valuetext', /^12 wpm/);
  await expect(page.getByText(/you copied 90% at 12 wpm characters, 8 wpm overall/)).toBeVisible();
});

test('Progress: the links at the top go to each part, and the log is saved as a file', async ({ page }) => {
  await settings(page, LAST);
  await page.goto('./#/progress');
  await seed(page);
  await page.reload();
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('button', { name: 'QSO log' }).click();
  await expect(page.getByRole('heading', { name: 'QSO log' })).toBeInViewport();
  const wait = page.waitForEvent('download');
  await button(page, 'Save log (.csv)').click();
  const file = await wait;
  expect(file.suggestedFilename()).toMatch(/^beepbeep-qso-log-\d{4}-\d\d-\d\d\.csv$/);
  expect(readFileSync((await file.path())!, 'utf8')).toContain('"W4XYZ","BOB","RALEIGH","NC"');
});

test('Progress: a character that is hard to send opens Send drill with it in every group', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...LAST, input: 'straight' });
  await page.goto('./#/progress');
  await seed(page);
  await page.reload();
  await page.getByRole('radiogroup', { name: 'Accuracy of' }).getByText('Sending').click();
  await page.locator('.heat button', { hasText: 'K' }).first().click();
  await page.getByRole('link', { name: 'Practise sending K' }).click();
  await expect(page).toHaveURL(/practice\/send\/only\/K$/);
  await button(page, 'Start').click();
  await expect(page.locator('.display, .face').first()).toContainText('K');
});

test('QSO with no callsign saved starts with practice details and saves nothing', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...LAST, input: 'straight', you: { ...STATION, call: '', name: '', qth: '' } });
  await page.goto('./#/qso');
  await expect(button(page, 'Start QSO')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Learn to answer a call' })).toHaveAttribute('href', /qso\/learn\/answer-cq$/);
  await button(page, 'Start with practice details').click();
  await expect(page.getByText(/Station sending|Your turn/).first()).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('beepbeep.settings.v1')!).you.call)).toBe('');
});

test('QSO on a phone shows the chosen format, with the others behind a button', async ({ page }) => {
  test.skip(!narrow(page));
  await settings(page, { ...LAST, you: STATION });
  await page.goto('./#/qso');
  await expect(page.locator('.formats label:visible')).toHaveCount(1);
  await button(page, 'Change format').click();
  await expect(page.locator('.formats label:visible')).toHaveCount(8);
  await page.locator('.formats label', { hasText: 'POTA' }).click();
  await expect(page.locator('.formats label:visible')).toHaveCount(1);
  await expect(page.locator('.formats label:visible')).toContainText('POTA');
});

test('Learn QSOs: your station takes one line, and the lessons start near the top', async ({ page }) => {
  await settings(page, { ...LAST, you: STATION });
  await page.goto('./#/qso/learn');
  const you = page.locator('.you');
  await expect(you).toContainText('9V1NE · SAM · SINGAPORE');
  expect((await you.boundingBox())!.height).toBeLessThan(80);
  await expect(page.locator('.lessons a').first()).toBeInViewport();
  await button(page, 'Change').click();
  await expect(page.getByLabel('Callsign')).toHaveValue('9V1NE');
});

test('Learn QSOs shows no paddles in BC1 strict mode', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...LAST, track: 'licw', licwAsked: true, licwStrict: true, licwClass: 'bc1', input: 'iambicA', qsoInput: 'key', you: STATION });
  await page.goto('./#/qso/learn/send-over');
  await button(page, 'Start').click();
  const inputs = page.getByRole('radiogroup', { name: 'Key with' });
  await expect(inputs).toBeVisible();
  await expect(inputs).toContainText('Straight key');
  await expect(inputs).not.toContainText('Paddles');
});

test('Time to recognise: Pause stops the round, and Resume plays the same place again', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...TEN, ttrDelay: 3 });
  await page.goto('./#/practice/ttr');
  await button(page, /^Start/).click();
  await expect.poll(async () => (await cw(page)).length).toBeGreaterThan(0);
  await button(page, 'Pause').click();
  await page.waitForTimeout(300);
  const before = await cw(page);
  await page.waitForTimeout(3500);
  expect((await cw(page)).length).toBe(before.length);
  await button(page, 'Resume').click();
  await expect.poll(async () => (await cw(page)).length).toBeGreaterThan(before.length);
  expect((await cw(page))[before.length].text).toBe(before.at(-1)!.text);
});

test('Time to recognise: Find the keys plays nothing and records nothing', async ({ page }) => {
  test.skip(!narrow(page));
  await instrument(page);
  await settings(page, TEN);
  await page.goto('./#/practice/ttr');
  await button(page, 'Find the keys first').click();
  const n = (await cw(page)).length;
  for (let i = 0; i < 5; i++) {
    const t = await page.getByText(/^Press .+ on the keys below\.$/).textContent();
    await page.getByRole('group', { name: 'Answer keyboard' }).getByRole('button', { name: t!.slice(6, -19), exact: true }).click();
  }
  await expect(button(page, /^Start/)).toBeVisible();
  expect((await cw(page)).length).toBe(n);
  expect(await sessions(page)).toEqual([]);
});

test('Spot the new character: a try with 5 sounds is not saved', async ({ page }) => {
  test.setTimeout(60_000);
  await instrument(page);
  await settings(page, { ...LAST, charWpm: 30, effectiveWpm: 30, level: { koch: 'koch-01', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/familiarity');
  await button(page, 'Try 5 sounds first').click();
  await expect(page.getByText(/^You caught \d of 2/)).toBeVisible({ timeout: 40_000 });
  expect(await sessions(page)).toEqual([]);
  await expect(button(page, 'Start the round')).toBeVisible();
});

test('Copy drill: Alt+R replays while you type and types nothing', async ({ page }) => {
  test.skip(narrow(page));
  await instrument(page);
  await settings(page, LAST);
  await page.goto('./#/practice/copy/words');
  await button(page, 'Start').click();
  await expect.poll(async () => (await cw(page)).length).toBe(1);
  await page.waitForTimeout((await cw(page))[0].dur * 1000 + 300);
  await page.keyboard.press('Alt+r');
  await expect.poll(async () => (await cw(page)).length).toBe(2);
  const [a, b] = await cw(page);
  expect(b.text).toBe(a.text);
  await expect(page.getByText(/^(Right|Missed)$/)).toHaveCount(0);
});

test('an LICW exercise with spoken answers off never mentions a voice', async ({ page }) => {
  await settings(page, { ...LAST, track: 'licw', licwAsked: true, licwClass: 'bc1', voice: 'off' });
  await page.goto('./#/practice/class/bc1/recognition');
  await expect(page.getByText('Spoken answers are off.')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/the voice|voice names/i);
  await page.goto('./#/practice');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/the voice|a voice/i);
});

test('All lessons: Find a character goes to the lesson that adds it and does not choose it', async ({ page }) => {
  await settings(page, LAST);
  await page.goto('./#/practice/lessons');
  await page.getByLabel('Find a character').fill('v');
  await button(page, 'Find').click();
  const at = page.locator('.lessons button[data-lesson]:focus');
  await expect(at).toContainText('V');
  await expect(at).toBeInViewport();
  await expect(page.getByText(/^Lesson \d+ adds V\.$/)).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('beepbeep.settings.v1')!).level.koch)).toBe('koch-44');
  await page.getByLabel('Find a character').fill('sk');
  await button(page, 'Find').click();
  await expect(page.getByText(/adds SK\.$/)).toBeVisible();
});

test('the choices of a drill keep Start on screen on a phone', async ({ page }) => {
  test.skip(!narrow(page));
  await settings(page, TEN);
  for (const p of ['practice/copy', 'practice/send', 'practice/ttr', 'practice/hear-send']) {
    await page.goto(`./#/${p}`);
    const start = button(page, /^Start/).first();
    await expect(start).toBeInViewport({ ratio: 1 });
    const b = (await start.boundingBox())!;
    const hit = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.btn'), [b.x + b.width / 2, b.y + b.height / 2]);
    expect(hit, p).toBe(true);
  }
});

test('the keyboard shortcuts list has every key in 3 groups', async ({ page }) => {
  test.skip(narrow(page));
  await settings(page, LAST);
  await page.goto('./#/guide');
  await button(page, 'Show keyboard shortcuts').click();
  const list = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(list.getByRole('heading', { level: 3 })).toHaveText(['Drills', 'Sending from the keyboard', 'Everywhere']);
  for (const k of ['Alt + R', 'Left and right Ctrl', '← and →']) await expect(list.getByText(k, { exact: true })).toBeVisible();
});

test('after a round with one miss, the panel offers the practice once', async ({ page }) => {
  await settings(page, { ...BASE, level: { koch: 'koch-12', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy/chars');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(1500);
  await page.keyboard.press('Q'); // not in the lesson, so always a miss
  await page.getByRole('button', { name: 'Finish now' }).click();
  await expect(page.getByText(/^You missed \S+ once\.$/)).toBeVisible();
  await expect(page.getByRole('link', { name: /^Practise / }).or(page.getByRole('button', { name: /^Practise / })).and(page.locator('main *'))).toHaveCount(1);
});

test('Lessons: Find is beside its box', async ({ page }) => {
  await settings(page, { ...BASE });
  await page.goto('./#/practice/lessons');
  const box = (await page.getByLabel('Find a character').boundingBox())!;
  const find = (await page.getByRole('button', { name: 'Find', exact: true }).boundingBox())!;
  expect(find.x - (box.x + box.width)).toBeLessThan(24);
});

test('Lessons at Lesson 1 opens at the top, with its title on one line', async ({ page }) => {
  await settings(page, { ...BASE, level: { koch: 'koch-1', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/lessons');
  const title = page.getByRole('heading', { name: 'Choose a lesson' });
  await expect(title).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  const h = await title.evaluate((e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).fontSize));
  expect(h).toBeLessThan(2);
  await expect(page.locator('.lessons [aria-current="true"]')).toBeInViewport({ ratio: 0.3 });
});
