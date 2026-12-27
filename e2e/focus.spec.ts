// What a drill does with the screen, how it marks an answer, and what it offers after a round.
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, played, settings } from './probe';
import { seed } from './seed';

const phone = (page: Page) => page.viewportSize()!.width <= 760;
/** On an iPhone the bar that turns sound on comes before Start here. */
async function soundOn(page: Page) {
  const gate = page.getByRole('button', { name: 'Turn sound on' });
  await expect(page.locator('.today')).toBeVisible();
  if (await gate.isVisible()) await gate.click();
}
const kb = (page: Page) => page.getByRole('group', { name: 'Answer keyboard' });

/** The text of the last thing played, once it has played. */
async function lastPlayed(page: Page, after: number): Promise<string> {
  await expect.poll(async () => (await played(page)).filter((p) => p.kind === 'cw').length, { timeout: 15_000 }).toBeGreaterThan(after);
  return (await played(page)).filter((p) => p.kind === 'cw').at(-1)!.text.trim();
}

test('a drill gets the whole phone screen, and its own buttons lead out', async ({ page }) => {
  await settings(page, { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy/chars');
  const bar = page.locator('.tabbar');
  const head = page.locator('header.head');
  if (phone(page)) await expect(bar).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(kb(page)).toBeVisible();
  if (phone(page)) {
    await expect(bar).toBeHidden();
    await expect(head).toBeHidden();
    // Back, the display, Replay and the keys are all on screen without scrolling.
    for (const l of [page.getByRole('link', { name: 'Back', exact: true }), page.locator('.display'), page.getByRole('button', { name: 'Replay' }), kb(page)]) {
      const b = (await l.boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    }
  } else await expect(head).toBeVisible();
  await page.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(head).toBeVisible();
  if (phone(page)) await expect(bar).toBeVisible();
});

test('Copy drill: a missed letter is shown in its place, and the round offers what was missed', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, screenKeys: true, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy/chars');
  await page.getByRole('button', { name: 'Start' }).click();
  for (let n = 0; n < 3; n++) {
    const sent = await lastPlayed(page, n);
    // Always the wrong one of two characters of the lesson.
    const wrong = sent === 'K' ? 'M' : 'K';
    await kb(page).getByRole('button', { name: wrong, exact: true }).click();
    await expect(page.getByText(`You typed ${wrong} instead of ${sent}.`)).toBeVisible();
    if (n < 2) await page.getByRole('button', { name: /^Next/ }).click();
  }
  await page.getByRole('button', { name: 'Finish now' }).click();
  await expect(page.getByRole('link', { name: /^Tell .+ and .+ apart$/ })).toBeVisible();
  await page.getByRole('link', { name: /^Tell .+ and .+ apart$/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tell two apart' })).toBeVisible();
});

test('Copy drill plays your own text in order, and it opens no lesson', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy');
  await page.getByRole('radio', { name: 'Your text' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeDisabled();
  await page.getByRole('button', { name: 'Paste text' }).click();
  await page.getByLabel('Text', { exact: true }).fill('TEA ANT');
  await page.getByRole('button', { name: 'Save text' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  expect(await lastPlayed(page, 0)).toBe('TEA');
  await page.keyboard.type('TEA');
  await page.keyboard.press('Enter');
  await expect(page.locator('.display .label')).toHaveText('Right');
  await page.keyboard.press('Enter');
  expect(await lastPlayed(page, 1)).toBe('ANT');
});

test('Sprint: Replay plays the same callsign again, and Finish now shows the results', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, level: { koch: 'koch-40', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/sprint');
  await page.getByRole('button', { name: 'Start' }).click();
  const sent = await lastPlayed(page, 0);
  await page.getByRole('button', { name: 'Replay' }).click();
  expect(await lastPlayed(page, 1)).toBe(sent);
  await page.keyboard.type(sent.slice(0, -1));
  await page.keyboard.press('Enter');
  // The last character was left out: its place is empty, and it is named.
  await expect(page.getByText(/was missing\./)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Finish now' }).click();
  await expect(page.getByText('0 of 1')).toBeVisible();
});

test('Tell two apart: any two characters, and both play again after a miss', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/pair');
  await page.getByLabel('First character').selectOption('U');
  await page.getByLabel('Second character').selectOption('R');
  await page.getByRole('button', { name: 'Start' }).click();
  const sent = await lastPlayed(page, 0);
  expect(['U', 'R']).toContain(sent);
  const wrong = sent === 'U' ? 'R' : 'U';
  await page.waitForTimeout(500);
  await page.getByRole('group', { name: 'Answers' }).getByRole('button', { name: wrong }).click();
  await expect(page.getByText(`It was ${sent}. You pressed ${wrong}.`)).toBeVisible();
  await expect.poll(async () => (await played(page)).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
  await page.getByRole('button', { name: `Hear ${sent} again` }).click();
  expect(await lastPlayed(page, 3)).toBe(sent);
  await page.getByRole('button', { name: 'Play both' }).click();
  await expect.poll(async () => (await played(page)).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(6);
  await page.getByRole('button', { name: /^Next/ }).click();
  await expect(page.getByText('Choose the character you heard.')).toBeVisible();
});

test('Tell two apart: a pair chosen before your mix-ups have loaded stays chosen', async ({ page }) => {
  await settings(page, { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  // Storage that opens a second and a half late, as on a busy phone.
  await page.addInitScript(() => {
    const add = IDBOpenDBRequest.prototype.addEventListener;
    IDBOpenDBRequest.prototype.addEventListener = function (this: IDBOpenDBRequest, type: string, fn: EventListener, o?: boolean | AddEventListenerOptions) {
      add.call(this, type, type === 'success' ? (e: Event) => setTimeout(() => fn.call(this, e), 1500) : fn, o);
    } as typeof add;
  });
  await page.goto('./#/practice/pair');
  await page.getByLabel('First character').selectOption('U');
  await page.getByLabel('Second character').selectOption('R');
  await page.waitForTimeout(2500);
  await expect(page.getByLabel('First character')).toHaveValue('U');
  await expect(page.getByLabel('Second character')).toHaveValue('R');
});

test('a computer types answers on its own keyboard, and can show the keys', async ({ page }) => {
  test.skip(phone(page), 'phones always show the keys');
  await settings(page, { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy/groups');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(kb(page).getByRole('button', { name: 'K', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show on-screen keyboard' }).click();
  await expect(kb(page).getByRole('button', { name: 'K', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(kb(page).getByRole('button', { name: 'K', exact: true }), 'it is remembered').toBeVisible();
});

test('a new user sends with what the device has, and starts by listening', async ({ page }) => {
  await page.goto('./#/practice');
  await soundOn(page);
  await expect(page.getByText('You can start without a Morse key.')).toBeVisible();
  const input = await page.evaluate(() => JSON.parse(localStorage.getItem('beepbeep.settings.v1')!).input);
  expect(input).toBe(phone(page) ? 'touch' : 'straight');
});

test('Spot the new character: the pad is there from the start, and Stop leaves the round', async ({ page }) => {
  await settings(page, { ...BASE });
  await page.goto('./#/practice/familiarity');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const pad = page.locator('button.tap');
  await expect(pad).toBeVisible();
  await expect(pad).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
});

test('Pocket: a custom set needs 2, presets fill it, and Back leads out', async ({ page }) => {
  await settings(page, { ...BASE });
  await page.goto('./#/pocket/custom');
  const start = page.getByRole('button', { name: 'Start a round' });
  await expect(start).toBeDisabled();
  await page.getByRole('button', { name: 'Numbers' }).click();
  await expect(page.getByText('You chose 10 characters.')).toBeVisible();
  await expect(start).toBeEnabled();
  await page.getByRole('button', { name: 'Clear characters' }).click();
  await expect(start).toBeDisabled();
  await page.getByRole('link', { name: 'Back to Pocket' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pocket' })).toBeVisible();
});

test('Pocket, Listen only: characters play with nothing to press, and the time is saved', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/pocket/listen');
  await page.getByRole('button', { name: 'Start' }).click();
  const sent = await lastPlayed(page, 0);
  await expect(page.locator('.display .text')).toHaveText(sent);
  await lastPlayed(page, 1);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText(/^1 character/)).toBeVisible();
});

test('Learn QSOs: practice details stand in for an empty station', async ({ page }) => {
  await settings(page, { ...BASE, qsoInput: 'type' });
  await page.goto('./#/qso/learn/answer-cq');
  await page.getByRole('button', { name: 'Start with practice details' }).click();
  await expect(page.getByText(/Step 1 of/)).toBeVisible();
  await page.goto('./#/qso/learn');
  await expect(page.getByText('Practice details: N0CALL · SAM')).toBeVisible();
});

test('Progress: a tile shows what is known about its character', async ({ page }) => {
  await settings(page, { ...BASE, level: { koch: 'koch-20', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice');
  await seed(page);
  await page.goto('./#/progress');
  const tile = page.locator('.heat button').first();
  await tile.click();
  await expect(tile).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#char-detail')).toContainText(/You copied \d+ of \d+ right/);
  await expect(page.locator('#char-detail').getByRole('button', { name: 'Hear it' })).toBeVisible();
  // Nothing on the screen scrolls sideways on a phone.
  if (phone(page)) expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('a new user on a phone sees Start without scrolling', async ({ page }) => {
  test.skip(!phone(page), 'phones only');
  await page.goto('./#/practice');
  await soundOn(page);
  await expect(page.getByText('You can start without a Morse key.')).toBeVisible();
  const start = (await page.locator('.today').getByRole('button', { name: /^Start/ }).or(page.locator('.today').getByRole('link', { name: /^Start/ })).first().boundingBox())!;
  const bar = (await page.locator('.tabbar').boundingBox())!;
  expect(start.y + start.height).toBeLessThanOrEqual(bar.y);
});

for (const drill of ['copy/groups', 'sprint']) {
  test(`after a miss in ${drill}, Next, Replay and Finish now are all in view, and R and Enter work`, async ({ page }) => {
    await instrument(page);
    await settings(page, { ...BASE, level: { koch: 'koch-40', licw: 'licw-bc1-REA' } });
    await page.goto(`./#/practice/${drill}`);
    await page.getByRole('button', { name: 'Start' }).click();
    await lastPlayed(page, 0);
    await page.keyboard.type('Q');
    await page.keyboard.press('Enter');
    const next = page.getByRole('button', { name: /^Next/ });
    // A long callsign takes more than 5 seconds to play.
    await expect(next).toBeVisible({ timeout: 15_000 });
    // The press that answered did not also move on.
    await page.waitForTimeout(300);
    await expect(next).toBeVisible();
    await expect(kb(page)).toHaveCount(0);
    const h = page.viewportSize()!.height;
    for (const name of [/^Next/, /^Replay/, /^Finish now/]) {
      const b = (await page.getByRole('button', { name }).boundingBox())!;
      expect(b.y + b.height, String(name)).toBeLessThanOrEqual(h);
      const hit = await page.getByRole('button', { name }).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
      expect(hit, `${name} is not covered`).toBe(true);
    }
    const n = (await played(page)).filter((p) => p.kind === 'cw').length;
    await page.keyboard.press('r');
    await lastPlayed(page, n);
    await page.keyboard.press('Enter');
    await expect(kb(page)).toBeVisible();
  });
}

test('early lessons show only their own characters as wide keys on a phone, and all keys are one tap away', async ({ page }) => {
  test.skip(!phone(page), 'touch screens only');
  await page.setViewportSize({ width: 360, height: 640 });
  for (const [lesson, keys] of [['koch-1', 2], ['koch-8', 9], ['koch-14', 15]] as const) {
    await page.goto('./#/practice/copy/chars');
    await page.evaluate((s) => localStorage.setItem('beepbeep.settings.v1', JSON.stringify(s)), { ...BASE, level: { koch: lesson, licw: 'licw-bc1-REA' } });
    await page.reload();
    await page.getByRole('button', { name: 'Start' }).click();
    const all = kb(page).locator('.lesson button');
    await expect(all).toHaveCount(keys);
    for (const b of await all.all()) {
      const r = (await b.boundingBox())!;
      expect(Math.min(r.width, r.height), lesson).toBeGreaterThanOrEqual(44);
    }
  }
  await kb(page).getByRole('button', { name: 'All keys' }).click();
  await expect(kb(page).getByRole('button', { name: 'Q', exact: true })).toBeVisible();
  await kb(page).getByRole('button', { name: 'Large keys' }).click();
  await expect(kb(page).getByRole('button', { name: 'Q', exact: true })).toHaveCount(0);
});

test('a link to a round of chosen characters plays only those', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, level: { koch: 'koch-40', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy/only/U/O');
  await expect(page.getByText('This round plays only U and O')).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  expect(await lastPlayed(page, 0)).toMatch(/^[UO]+$/);
});

test('rhythm bars keep their proportions: an E is a third of a T', async ({ page }) => {
  const width = async (lesson: string) => {
    await page.goto('./#/practice');
    await page.evaluate((s) => localStorage.setItem('beepbeep.settings.v1', JSON.stringify(s)), { ...BASE, level: { koch: lesson, licw: 'licw-bc1-REA' } });
    await page.reload();
    return page.locator('.chars rect').first().evaluate((r) => r.getBoundingClientRect().width);
  };
  const t = await width('koch-7');
  const e = await width('koch-15');
  expect(e / t).toBeGreaterThan(0.3);
  expect(e / t).toBeLessThan(0.37);
});

test('Time to recognise: once the character has played, the time before the voice runs down', async ({ page }) => {
  await instrument(page);
  await settings(page, { ...BASE, ttrDelay: 3, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/ttr');
  await page.getByRole('button', { name: 'Start' }).click();
  const bar = page.locator('.scale span');
  await expect(bar).toHaveClass(/counting/, { timeout: 10_000 });
  const w = () => bar.evaluate((b) => b.getBoundingClientRect().width);
  const before = await w();
  await page.waitForTimeout(700);
  expect(await w()).toBeLessThan(before - 5);
});

test('speeds change where the drill starts', async ({ page }) => {
  await settings(page, { ...BASE, charWpm: 20, effectiveWpm: 12, noise: 1, level: { koch: 'koch-10', licw: 'licw-bc1-REA' } });
  await page.goto('./#/practice/copy');
  await page.getByRole('button', { name: 'Faster overall' }).click();
  await page.getByRole('button', { name: 'Slower characters' }).click();
  expect(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('beepbeep.settings.v1')!); return [s.charWpm, s.effectiveWpm]; })).toEqual([19, 13]);
  await expect(page.getByText('Band conditions are on: noise.')).toBeVisible();
});
