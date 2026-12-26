// Working through Today from one step to the next, choosing a lesson, the
// Tell two apart drill, and ending a round early.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, played, sessions, settings } from './probe';
import { seed } from './seed';

const koch = (n: number, more: Record<string, unknown> = {}) => ({ ...BASE, track: 'koch', guideSeen: true, level: { koch: `koch-${n}`, licw: 'licw-bc1-REA' }, ...more });
const cw = async (page: Page) => (await played(page)).filter((p) => p.kind === 'cw').map((p) => p.text);

/** The next thing played after the first `n`. */
async function heard(page: Page, n: number): Promise<string> {
  await expect.poll(async () => (await cw(page)).length, { timeout: 15_000 }).toBeGreaterThan(n);
  return (await cw(page))[n];
}

/** The filled buttons on screen: at most one, the thing to press next. */
const filled = (page: Page) =>
  page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = 'var(--signal)';
    const amber = getComputedStyle(probe).color;
    probe.remove();
    return [...document.querySelectorAll<HTMLElement>('button, a')].filter((b) => b.checkVisibility() && getComputedStyle(b).backgroundColor === amber).map((b) => b.innerText.replace(/\s+Enter$/, '').trim());
  });

async function noViolations(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test('Today: Start opens the first step, a finished step offers the next, and Practice carries on from there', async ({ page }) => {
  test.setTimeout(120_000);
  await instrument(page);
  await settings(page, koch(5, { sessionMinutes: 10, charWpm: 40, effectiveWpm: 40 }));
  await page.goto('./#/practice');
  const bar = page.locator('.today-bar');
  await expect(bar).toHaveCount(0);
  await page.locator('.today').getByRole('link', { name: 'Start', exact: true }).click();
  await expect(page).toHaveURL(/#\/practice\/familiarity$/);
  await expect(bar).toContainText('Today, step 1 of 4');
  await expect(bar.getByRole('link')).toHaveCount(0);
  // Another step, straight from the list.
  await page.goto('./#/practice');
  await page.locator('.steps').getByRole('link', { name: /Copy drill/ }).click();
  await expect(bar).toContainText('Today, step 2 of 4');
  await page.getByRole('button', { name: 'Start' }).click();
  await heard(page, 0);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Q');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Finish now' }).click();
  await expect(page.getByText('You answered 1 of 20 prompts.', { exact: false })).toBeVisible();
  // A round ended early is not the step done.
  await expect(bar).toContainText('Today, step 2 of 4');
  await page.getByRole('button', { name: 'Another round' }).click();
  for (let k = 0; k < 20; k++) {
    await heard(page, 1 + k);
    await page.waitForTimeout(100);
    await page.keyboard.press('Q');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Missed', { exact: true })).toBeVisible();
    await page.keyboard.press('Enter');
  }
  // Done as soon as the session is saved, without leaving the drill. The first step is still to do, so it is next.
  await expect(bar).toContainText('Step 2 of 4 is done.');
  await expect.poll(() => filled(page)).toEqual(['Next: Spot the new character: A']);
  // Going again instead: the drill's own next button is the filled one while it runs.
  await page.getByRole('button', { name: 'Another round' }).click();
  await heard(page, 21);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Q');
  await page.keyboard.press('Enter');
  await expect.poll(() => filled(page)).toEqual(['Next']);
  await page.getByRole('button', { name: 'Finish now' }).click();
  await bar.getByRole('link', { name: 'Next: Spot the new character: A' }).click();
  await expect(page).toHaveURL(/#\/practice\/familiarity$/);
  await page.goto('./#/practice');
  await expect(page.locator('.today').getByRole('link', { name: 'Continue', exact: true })).toBeVisible();
  await expect(bar).toHaveCount(0);
  // Opened from the list of all drills, a drill is not part of the session.
  await page.locator('.modes').getByRole('link', { name: /^Copy drill/ }).click();
  await expect(page.getByRole('heading', { name: 'Copy drill' })).toBeVisible();
  await expect(bar).toHaveCount(0);
});

test('Copy drill: a round finished early is saved but opens no lesson', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(5));
  await page.goto('./#/practice/copy/chars');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Finish now' })).toHaveCount(0);
  const item = await heard(page, 0);
  await page.keyboard.press(item);
  await expect(page.getByText(/^(Right|Missed)$/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Characters right', { exact: true }).locator('..')).toContainText('100%');
  await expect(page.getByRole('button', { name: 'Next lesson' })).toHaveCount(0);
  await expect.poll(async () => (await sessions(page)).map((s) => [s.mode, s.items])).toEqual([['copy', 1]]);
  // Nothing plays on after the end.
  const n = (await cw(page)).length;
  await page.waitForTimeout(1500);
  expect((await cw(page)).length).toBe(n);
});

test('Pocket: Finish now ends the round and keeps the answers', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(5));
  await page.goto('./#/pocket/round/words');
  await page.getByRole('button', { name: 'Start the round' }).click();
  await heard(page, 0);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Q');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Finish now' }).click();
  await expect(page.getByText('0 of 1')).toBeVisible();
  await expect.poll(async () => (await sessions(page)).map((s) => s.items)).toEqual([1]);
});

test('Tell two apart: a miss shows and plays both, a right answer moves on, Stop saves', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(43));
  // ? and / must survive the address.
  await page.goto('./#/practice/pair/%3F/%2F');
  await expect(page.getByRole('radio', { name: '? and /' })).toBeChecked();
  await page.getByRole('button', { name: 'Start' }).click();
  const pads = page.getByRole('group', { name: 'Answers' });
  const first = await heard(page, 0);
  expect(['?', '/']).toContain(first);
  await page.waitForTimeout(300);
  const other = first === '?' ? '/' : '?';
  await pads.getByRole('button', { name: other, exact: true }).click();
  await expect(page.getByText(`It was ${first}. You pressed ${other}.`)).toBeVisible();
  // Both play, the right one first.
  await expect.poll(() => cw(page), { timeout: 10_000 }).toEqual([first, first, other]);
  await noViolations(page);
  await page.getByRole('button', { name: 'Next' }).click();
  const second = await heard(page, 3);
  await page.waitForTimeout(300);
  await page.keyboard.press(second);
  await heard(page, 4);
  await expect(page.locator('.count')).toHaveText('3 / 20');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText('Right', { exact: true }).locator('..')).toContainText('1 of 2');
  await expect.poll(async () => (await sessions(page)).map((s) => [s.mode, s.items, s.accuracy])).toEqual([['pair', 2, 0.5]]);
});

test('Tell two apart in LICW strict mode: no rhythm, and no answer until the end', async ({ page }) => {
  await instrument(page);
  await settings(page, koch(5, { track: 'licw', licwAsked: true, licwStrict: true }));
  await page.goto('./#/practice/pair/R/A');
  await expect(page.locator('.rhythm')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start' }).click();
  const first = await heard(page, 0);
  await page.waitForTimeout(300);
  await page.keyboard.press(first === 'R' ? 'A' : 'R');
  await heard(page, 1);
  await expect(page.getByText(/^It was/)).toHaveCount(0);
  await expect(page.locator('.it')).toHaveCount(0);
});

test('choosing a lesson makes it the one the drills use', async ({ page }) => {
  await settings(page, koch(1));
  await page.goto('./#/practice');
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.getByRole('button', { name: /^Lesson 1, your lesson/ })).toBeVisible();
  await noViolations(page);
  await page.getByRole('button', { name: /^Lesson 12\b/ }).click();
  await expect(page).toHaveURL(/#\/practice$/);
  await expect(page.locator('.stepper')).toContainText('Lesson 12');
  await page.goto('./#/practice/copy');
  await expect(page.locator('.eyebrow')).toContainText('Lesson 12');
});

test('a lesson chosen on the LICW track leaves a later stage for the carousel', async ({ page }) => {
  await settings(page, koch(1, { track: 'licw', licwAsked: true, licwClass: 'int1' }));
  await page.goto('./#/practice/lessons');
  await page.getByRole('button', { name: /^BC2 · QXV/ }).click();
  await expect(page.locator('.stepper')).toContainText('BC2 · QXV');
});

test('Start here: how you will send is kept, and Dismiss takes it away for good', async ({ page }) => {
  await page.goto('./#/practice');
  const start = page.locator('section', { has: page.getByRole('heading', { name: 'Start here' }) });
  // A phone says what it will use, with a link to Setup to change it; a wide screen offers the choice here.
  if (page.viewportSize()!.width <= 700) await expect(start.getByRole('link', { name: 'Change' })).toHaveAttribute('href', '#/setup');
  else {
    await start.getByRole('radio', { name: 'Touch key' }).click();
    await expect(start.getByText(/A touch pad appears at the bottom/)).toBeVisible();
  }
  await noViolations(page);
  await start.getByRole('button', { name: 'Dismiss' }).click();
  await expect(start).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.today')).toBeVisible();
  await expect(start).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('beepbeep.settings.v1')!).input)).toBe('touch');
});

for (const theme of ['dark', 'light', 'paper']) {
  test(`Progress, ${theme}: what to work on opens its drill, and every colour step is readable`, async ({ page }) => {
    await settings(page, koch(40, { theme }));
    await page.goto('./#/progress');
    await page.waitForTimeout(400);
    await seed(page);
    // One character on each step of the scale.
    await page.evaluate(async () => {
      const db: IDBDatabase = await new Promise((res) => (indexedDB.open('beepbeep', 1).onsuccess = (e) => res((e.target as IDBOpenDBRequest).result)));
      const tx = db.transaction('items', 'readwrite');
      ['K', 'M', 'R', 'S', 'U'].forEach((c, i) => {
        const right = [3, 6, 7, 8, 10][i];
        tx.objectStore('items').put({ key: `rx:${c}`, heat: 1, seen: 10, correct: right, avgMs: 900, recent: [], lastSeen: Date.now(), log: Array.from({ length: 10 }, (_, k) => [Date.now(), k < right ? 1 : 0, 800]) });
      });
      await new Promise((r) => (tx.oncomplete = r));
      db.close();
    });
    await page.reload();
    for (const s of ['s1', 's2', 's3', 's4', 's5']) await expect(page.locator(`.heat li.${s}`).first()).toBeVisible();
    await noViolations(page);
    await page.getByRole('link', { name: 'Practise the pair' }).click();
    await expect(page.getByRole('radio', { name: 'H and 5' })).toBeChecked();
  });
}

test('Today: the line above a drill is still there after a reload', async ({ page }) => {
  await settings(page, koch(5));
  await page.goto('./#/practice');
  await page.locator('.today').getByRole('link', { name: 'Start', exact: true }).click();
  const bar = page.locator('.today-bar');
  await expect(bar).toContainText('Today, step 1 of 4');
  await page.reload();
  await expect(bar).toContainText('Today, step 1 of 4');
});

test('Today: a drill opened from Progress is not part of it', async ({ page }) => {
  await settings(page, koch(5));
  await page.goto('./#/practice');
  await page.locator('.today').getByRole('link', { name: 'Start', exact: true }).click();
  await expect(page.locator('.today-bar')).toHaveCount(1);
  // Setup and back, to change the input, keeps the line.
  await page.goto('./#/setup');
  await page.goto('./#/practice/familiarity');
  await expect(page.locator('.today-bar')).toHaveCount(1);
  await page.goto('./#/progress');
  await expect(page.getByRole('heading', { name: 'Progress', level: 1 })).toBeVisible();
  await page.goto('./#/practice/familiarity');
  await expect(page.getByRole('heading', { name: 'Spot the new character' })).toBeVisible();
  await expect(page.locator('.today-bar')).toHaveCount(0);
});

test('Practice has one filled button, also while it asks about LICW strict mode', async ({ page }) => {
  await settings(page, koch(1, { track: 'licw', licwAsked: false }));
  await page.goto('./#/practice');
  await expect(page.getByRole('heading', { name: 'LICW strict mode' })).toBeVisible();
  await expect.poll(() => filled(page)).toEqual(['Turn on']);
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect.poll(() => filled(page)).toEqual(['Start']);
});

test('a display has no empty strip under it when there is no tape to show', async ({ page }) => {
  await settings(page, koch(5, { input: 'straight' }));
  await page.goto('./#/practice/live');
  await expect(page.locator('.display')).toHaveCount(1);
  await expect(page.locator('.display .foot')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.display .foot')).toHaveCount(1);
});

test('LICW strict mode shows no tape in Send drill, and no empty strip in its place', async ({ page }) => {
  await settings(page, koch(1, { track: 'licw', licwAsked: true, licwStrict: true, input: 'straight' }));
  await page.goto('./#/practice/send');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
  await expect(page.locator('.display .foot')).toHaveCount(0);
});

test('the lesson panel shows the whole course on a phone too', async ({ page }) => {
  await settings(page, koch(5));
  await page.goto('./#/practice');
  await expect(page.locator('.course-strip .cells')).toBeVisible();
});

test('Start here is only for someone who has not practised yet', async ({ page }) => {
  await settings(page, koch(5, { guideSeen: false }));
  await page.goto('./#/practice');
  const start = page.getByRole('heading', { name: 'Start here' });
  await expect(start).toBeVisible();
  await seed(page);
  await page.reload();
  // The figures from the seeded sessions are read, so what was practised is known.
  await expect(page.locator('.modes').getByText(/days ago|yesterday|today/).first()).toBeVisible();
  await expect(start).toHaveCount(0);
});

test('All lessons on the LICW track lists the later stages too, and choosing one opens it', async ({ page }) => {
  await settings(page, koch(1, { track: 'licw', licwAsked: true }));
  await page.goto('./#/practice/lessons');
  for (const name of ['BC3', 'INT 1', 'INT 2', 'INT 3', 'ADV 1', 'ADV 2', 'ADV 3', 'TTR+', 'OverLearn'])
    await expect(page.getByRole('button', { name: new RegExp(`^${name.replace('+', '\\+')}`) })).toBeVisible();
  await noViolations(page);
  await page.getByRole('button', { name: /^INT 2/ }).click();
  await expect(page.locator('.lesson')).toContainText('Stage INT 2');
  // From a later stage the list is still one press away, and marks where you are.
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.getByRole('button', { name: /^INT 2, your stage/ })).toBeVisible();
});

test('Progress shows your lesson and your comfort and stretch speeds', async ({ page }) => {
  await settings(page, koch(5, { comfortWpm: 14, stretchWpm: 21 }));
  await page.goto('./#/progress');
  const figure = (name: string) => page.getByText(name, { exact: true }).locator('..');
  await expect(figure('Lesson')).toHaveText(/^Lesson\s*5\s*$/);
  await expect(figure('Comfort speed')).toContainText('14');
  await expect(figure('Stretch speed')).toContainText('21');
});
