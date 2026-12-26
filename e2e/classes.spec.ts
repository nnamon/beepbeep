// LICW class exercises: the class list on Practice, the exercise player with
// lesson material and with your own text.
import { test, expect, type Page } from '@playwright/test';

async function open(page: Page, route: string, extra: Record<string, unknown> = {}) {
  await page.addInitScript(
    (x) => localStorage.setItem('beepbeep.settings.v1', JSON.stringify({ track: 'licw', licwAsked: true, guideSeen: true, voice: 'builtin', ...x })),
    extra,
  );
  await page.goto(`./#/${route}`);
}

/** The Today steps ticked by hand, as saved. */
const storedTicks = (page: Page) =>
  page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('beepbeep');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction(['kv'], 'readonly');
    const got: { value?: { ids?: string[] } } | undefined = await new Promise((res) => {
      const r = tx.objectStore('kv').get('today');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(undefined);
    });
    db.close();
    return got?.value?.ids ?? [];
  });

const shot = (page: Page, name: string, project: string) => page.screenshot({ path: `test-results/screens/${project}-classes-${name}.png`, fullPage: true });

test('in a class, Practice lists the class exercises for your carousel group', async ({ page }, info) => {
  await open(page, 'practice', { licwEnrolled: true, level: { koch: 'koch-1', licw: 'licw-bc1-PSG' }, carousel: { bc1: 'TIN', bc2: 'KMY' } });
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'LICW exercises' }) });
  await expect(section.getByLabel('Stage')).toHaveValue('bc1');
  await expect(section.getByLabel('Lesson you joined at')).toHaveValue('TIN');
  await expect(section.getByRole('link', { name: /Familiarity/ })).toBeVisible();
  await expect(section.getByRole('link', { name: /^VET/ })).toBeVisible();
  // Joined at TIN, on PSG: TIN and PSG known.
  await expect(page.locator('.stepper')).toContainText('BC1 · PSG');
  await shot(page, 'list', info.project.name);
  // Picking BC2 moves you onto its carousel.
  await section.getByLabel('Stage').selectOption('bc2');
  await expect(page.locator('.stepper')).toContainText('BC2 · KMY');
  await expect(section.getByLabel('Lesson you joined at')).toHaveValue('KMY');
  await section.getByLabel('Stage').selectOption('int2');
  await expect(section.getByRole('link', { name: /Speed Racing, words/ })).toBeVisible();
  // Past the carousel the header shows the stage and its speed, not a BC lesson.
  await expect(page.getByText('Stage INT 2')).toBeVisible();
  await expect(page.getByText('New in this lesson')).toHaveCount(0);
  await expect(page.locator('.lesson')).not.toContainText('BC2 ·');
  await expect(page.locator('.lesson').getByText('Character speed', { exact: true }).locator('..')).toContainText('16');
  await expect(page.getByText('Characters introduced', { exact: true }).locator('..')).toContainText('43');
});

test('Familiarity: the voice first, then the card, with pause and resume', async ({ page }, info) => {
  await open(page, 'practice/class/bc1/familiarity', { level: { koch: 'koch-1', licw: 'licw-bc1-TIN' } });
  await expect(page.getByRole('heading', { name: 'Familiarity' })).toBeVisible();
  await expect(page.getByText('Each time it plays, say it out loud along with the Morse.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: /Start/ }).click();
  // The new group's characters, shown as the voice says them.
  await expect(page.locator('.stage .text')).toHaveText(/^[TIN]$/, { timeout: 10_000 });
  await expect(page.getByText(/^\d+ \/ 12$/)).toBeVisible();
  await shot(page, 'familiarity', info.project.name);
  await page.getByRole('button', { name: /Pause/ }).click();
  await expect(page.getByText('Paused')).toBeVisible();
  await page.getByRole('button', { name: /Resume/ }).click();
  await expect(page.getByRole('button', { name: /Pause/ })).toBeVisible();
  await page.getByRole('button', { name: /Stop/ }).click();
  await expect(page.getByRole('button', { name: /Start/ })).toBeVisible();
});

test('your own text, with Morse Browser markup, plays one card per line', async ({ page }, info) => {
  await open(page, 'practice/class/adv1/stories');
  await expect(page.getByText('No texts yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Paste text' }).click();
  await page.getByLabel('Name').fill('My story');
  await page.getByLabel('Text', { exact: true }).fill('{CQ|} cq\nTHE RIG IS ON\n{|that is all}');
  await page.getByRole('button', { name: 'Save text' }).click();
  await expect(page.getByText('BeepBeep will play 2 lines, one at a time')).toBeVisible();
  await page.getByText('Show the text after each sound').click();
  await page.getByRole('radio', { name: '30 wpm' }).click();
  await page.getByRole('button', { name: /Start/ }).click();
  await expect(page.getByText('ADV 1 · 30 wpm')).toBeVisible();
  await expect(page.locator('.played li').first()).toHaveText('CQ CQ', { timeout: 15_000 });
  await shot(page, 'text', info.project.name);
  // Saved for next time.
  await page.reload();
  await expect(page.getByLabel('Text', { exact: true })).toHaveValue(/.+/);
  await expect(page.getByText('BeepBeep will play 2 lines, one at a time')).toBeVisible();
});

test('VET runs 2 minutes of groups with the spacing stepping up', async ({ page }, info) => {
  await open(page, 'practice/class/bc1/vet', { level: { koch: 'koch-1', licw: 'licw-bc1-REA' } });
  await expect(page.getByText('Copy groups of 3. The gaps between characters start wide and shrink every 30 seconds.')).toBeVisible();
  await page.getByRole('button', { name: /Start/ }).click();
  await expect(page.getByText(/^[12]:\d\d left$/)).toBeVisible();
  await expect(page.getByText('BC1 · REA · 12 wpm, 8 overall')).toBeVisible();
  // Nothing shows while it plays: the groups are read back at the end.
  await page.waitForTimeout(3000);
  await expect(page.locator('.stage .text')).toHaveCount(0);
  await shot(page, 'vet', info.project.name);
});

test('an exercise with too little material says so and waits', async ({ page }) => {
  await open(page, 'practice/class/bc1/phrases', { level: { koch: 'koch-1', licw: 'licw-bc1-REA' } });
  await expect(page.getByText(/Your lesson doesn't have enough characters for this exercise yet/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Start/ })).toBeDisabled();
});

test('a BC2 exercise opened from the Koch track uses your BC2 group', async ({ page }) => {
  await open(page, 'practice/class/bc2/vst', { track: 'koch', level: { koch: 'koch-3', licw: 'licw-bc1-TIN' } });
  await expect(page.getByText('BC2 · KMY · 24 wpm, 10 overall')).toBeVisible();
});

test('not in a class: stages, no carousel start, no class wording', async ({ page }) => {
  // A starting group saved earlier is ignored until you say you are in a class.
  await open(page, 'practice', { level: { koch: 'koch-1', licw: 'licw-bc1-REA' }, carousel: { bc1: 'TIN', bc2: 'KMY' } });
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'LICW exercises' }) });
  await expect(section.getByLabel('Stage')).toHaveValue('bc1');
  await expect(section.getByLabel('Lesson you joined at')).toHaveCount(0);
  await expect(section.getByText(/your class/)).toHaveCount(0);
  await expect(page.locator('.stepper')).toContainText('BC1 · REA');
  await page.getByRole('button', { name: 'Next lesson' }).click();
  await expect(page.locator('.stepper')).toContainText('BC1 · TIN');
  await expect(page.getByText('Characters introduced so far').locator('..')).toContainText('6');
  // Turning it on in Settings brings the class controls back.
  await page.goto('./#/settings');
  await page.getByText('In an LICW class').click();
  await page.goto('./#/practice');
  await expect(page.getByRole('heading', { name: 'LICW exercises' })).toBeVisible();
  await expect(page.getByLabel('Lesson you joined at')).toHaveValue('TIN');
});

test("Today: the session's steps in order, ticked by hand or by doing them", async ({ page }, info) => {
  await open(page, 'practice', { level: { koch: 'koch-1', licw: 'licw-bc1-TIN' }, sessionMinutes: 15 });
  const today = page.locator('section', { has: page.getByRole('heading', { name: 'Today' }) });
  const names = today.locator('.steps .name');
  await expect(names.first()).toHaveText('Familiarity on T, I and N');
  await expect(names).toContainText(['Familiarity on T, I and N', 'Spot the new characters', 'Recognition', 'TTR']);
  await expect(today.getByText(/^0 of \d+ done · about 1[4-8] min left$/)).toBeVisible();
  // By hand.
  await today.getByRole('checkbox', { name: 'Done: Recognition' }).click();
  await expect(today.getByText(/^1 of \d+ done/)).toBeVisible();
  // The tick is saved a moment after it shows; a reload sooner than that loses the save.
  await expect.poll(() => storedTicks(page)).toContain('recognition');
  await page.reload();
  await expect(today.getByRole('checkbox', { name: 'Done: Recognition' })).toBeChecked();
  // By doing it: a Copy drill session recorded today ticks the Copy drill step.
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('beepbeep', 1);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction(['sessions'], 'readwrite');
    tx.objectStore('sessions').add({ at: Date.now(), mode: 'copy', seconds: 200, sending: false, items: 20, accuracy: 0.85, wpm: 12 });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  });
  await page.reload();
  await expect(today.getByRole('checkbox', { name: 'Done: Copy drill' })).toBeChecked();
  await expect(today.getByText(/^2 of \d+ done/)).toBeVisible();
  // A step done by a session stays done.
  await today.getByRole('checkbox', { name: 'Done: Copy drill' }).click();
  await expect(today.getByRole('checkbox', { name: 'Done: Copy drill' })).toBeChecked();
  await shot(page, 'today', info.project.name);
  // Its link opens the exercise.
  await today.getByRole('link', { name: /Familiarity on T, I and N/ }).click();
  await expect(page).toHaveURL(/#\/practice\/class\/bc1\/familiarity$/);
});

test('Today on the Koch track starts with the new characters', async ({ page }) => {
  await open(page, 'practice', { track: 'koch', level: { koch: 'koch-1', licw: 'licw-bc1-REA' } });
  const today = page.locator('section', { has: page.getByRole('heading', { name: 'Today' }) });
  await expect(today.locator('.steps .name').first()).toHaveText('Spot the new characters: K and M');
  await expect(today.getByText('If you have time')).toBeVisible();
});
