// The screens while you use them, not only as they open: typing, a miss, a
// result, sending. Each is photographed for design review and checked for
// contrast and other accessibility rules, page errors and sideways scrolling.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, keySpace, played, settings } from './probe';
import { seed } from './seed';

const cw = async (page: Page) => (await played(page)).filter((p) => p.kind === 'cw').map((p) => p.text);
async function heard(page: Page, n: number): Promise<string> {
  await expect.poll(async () => (await cw(page)).length, { timeout: 20_000 }).toBeGreaterThan(n);
  await page.waitForTimeout(400);
  return (await cw(page))[n];
}
const start = (page: Page) => page.getByRole('button', { name: 'Start', exact: true }).click();
const koch = (n: number) => ({ track: 'koch', level: { koch: `koch-${n}`, licw: 'licw-bc1-REA' } });
const KEYED = { ...koch(12), input: 'straight', sendWpm: 15 };

const STATES: { name: string; route: string; set?: Record<string, unknown>; go: (page: Page) => Promise<void> }[] = [
  {
    name: 'copy-typing',
    route: 'practice/copy/groups',
    go: async (page) => {
      await start(page);
      await heard(page, 0);
      await page.keyboard.type('KM');
      await expect(page.locator('.typed')).toHaveText('KM');
    },
  },
  {
    name: 'copy-missed',
    route: 'practice/copy/groups',
    go: async (page) => {
      await start(page);
      const sent = await heard(page, 0);
      await page.keyboard.type(`${sent.slice(0, -1)}Q`);
      await page.keyboard.press('Enter');
      await expect(page.getByText('Missed', { exact: true })).toBeVisible();
    },
  },
  {
    name: 'copy-result',
    route: 'practice/copy/chars',
    go: async (page) => {
      await start(page);
      for (let i = 0; i < 4; i++) {
        const sent = await heard(page, i);
        await page.keyboard.press(i === 2 ? 'Q' : sent);
        await expect(page.getByText(/^(Right|Missed)$/)).toBeVisible();
        if (i < 3) await page.getByRole('button', { name: 'Next' }).click();
      }
      await page.getByRole('button', { name: 'Finish now' }).click();
      await expect(page.getByText('3 of 4')).toBeVisible();
    },
  },
  {
    name: 'live-sending',
    route: 'practice/live',
    set: KEYED,
    go: async (page) => {
      await start(page);
      await expect(page.getByRole('button', { name: 'Done sending' })).toBeVisible();
      await keySpace(page, 'CQ CQ DE 9V1NE', 15);
      await expect(page.getByLabel('Decoded sending')).toContainText('9V1NE', { timeout: 8_000 });
    },
  },
  {
    name: 'send-prompt',
    route: 'practice/send',
    set: KEYED,
    go: async (page) => {
      await start(page);
      await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
      await keySpace(page, 'KM', 15);
      await expect(page.getByText('Read so far')).toBeVisible();
    },
  },
  {
    name: 'send-review',
    route: 'practice/send',
    set: KEYED,
    go: async (page) => {
      await page.getByRole('radio', { name: 'Callsigns' }).click();
      await start(page);
      const prompt = (await page.locator('.block').first().locator('p').first().innerText()).trim();
      await keySpace(page, prompt.slice(0, -1), 15);
      await page.getByRole('button', { name: 'Done' }).click();
      await expect(page.getByText('BeepBeep read', { exact: true }).first()).toBeVisible();
    },
  },
  {
    name: 'pair-missed',
    route: 'practice/pair/K/R',
    go: async (page) => {
      await start(page);
      const sent = await heard(page, 0);
      await page.keyboard.press(sent === 'K' ? 'R' : 'K');
      await expect(page.getByText(/^It was/)).toBeVisible();
    },
  },
  {
    name: 'hear-send-listen',
    route: 'practice/hear-send',
    set: KEYED,
    go: async (page) => {
      await start(page);
      await expect(page.getByText('Listen', { exact: true }).first()).toBeVisible();
    },
  },
  {
    name: 'ttr-running',
    route: 'practice/ttr',
    go: async (page) => {
      await start(page);
      await expect(page.getByText('Listen', { exact: true }).first()).toBeVisible();
    },
  },
  {
    name: 'surfing',
    route: 'practice/ifr',
    go: async (page) => {
      await start(page);
      await page.waitForTimeout(500);
      await page.keyboard.type('KMRSU');
    },
  },
  {
    name: 'sprint-missed',
    route: 'practice/sprint',
    set: koch(43),
    go: async (page) => {
      await start(page);
      await heard(page, 0);
      await page.waitForTimeout(3000);
      await page.keyboard.type('K1A');
      await page.keyboard.press('Enter');
      await expect(page.locator('.display .under').first()).toBeVisible();
    },
  },
  {
    name: 'pocket-asking',
    route: 'pocket/round/characters',
    go: async (page) => {
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      await heard(page, 0);
    },
  },
  {
    name: 'pocket-missed',
    route: 'pocket/round/characters',
    go: async (page) => {
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      const kb = page.getByRole('group', { name: 'Answer keyboard' });
      await expect(kb).not.toHaveClass(/disabled/, { timeout: 20_000 });
      await page.waitForTimeout(500);
      await page.keyboard.press('Q');
      await expect(page.locator('.display .under').first()).toBeVisible();
    },
  },
  {
    name: 'qso-running',
    route: 'qso',
    set: { ...KEYED, you: { call: '9V1NE', name: 'AMY', qth: 'SINGAPORE', state: '', skcc: '' } },
    go: async (page) => {
      await page.getByRole('button', { name: 'Start QSO' }).click();
      await expect(page.getByText('Your turn', { exact: true })).toBeVisible({ timeout: 40_000 });
      await keySpace(page, 'DE 9V1NE', 20);
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'practice-under-way',
    route: 'practice',
    go: async (page) => {
      await seed(page);
      await page.reload();
      await page.getByRole('checkbox').first().click();
      await expect(page.getByRole('link', { name: 'Continue', exact: true })).toBeVisible();
    },
  },
];

for (const theme of ['dark', 'light'] as const)
  for (const s of STATES)
    test(`${theme} ${s.name}`, async ({ page }, info) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await instrument(page);
      await settings(page, { ...BASE, ...koch(12), guideSeen: true, ...s.set, theme });
      await page.goto(`./#/${s.route}`);
      await s.go(page);
      await page.screenshot({ path: `test-results/screens/${info.project.name}-${theme}-state-${s.name}.png`, fullPage: true });
      const wide = (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width;
      expect(wide, 'no sideways scrolling').toBeLessThanOrEqual(0);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
      expect(errors).toEqual([]);
    });
