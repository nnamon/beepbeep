// Independent audit of the Radio screen (October 2026). Each test states the
// behaviour the screen should have; a failure is a finding. Runs in the mic
// project: the fake microphone plays PARIS at 20 wpm, 650 Hz, and the tests
// that need several stations make their own microphone (synth.ts).
import { test, expect, type Page } from '@playwright/test';
import { BASE, instrument, liveTracks, settings, wake } from './probe';
import { addStations, synthMic, type Station } from './synth';

const box = (page: Page) => page.getByRole('region', { name: /^Text from the signal at \d+ Hz$/ });
const rows = (page: Page) => page.locator('.side ul li button');
const following = (page: Page) => page.locator('.following');
const hzOf = (s: string) => Number(s.match(/(\d+) Hz/)?.[1] ?? NaN);
const shot = (name: string) => `test-results/screens/audit-${name}.png`;
/** What a test saw, in the report and printed. */
function observe(description: string) {
  test.info().annotations.push({ type: 'observed', description });
  console.log(`[${test.info().title}] ${description}`);
}

async function listenParis(page: Page, extra: Record<string, unknown> = {}) {
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic', ...extra });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(box(page)).toContainText('PARIS PARIS', { timeout: 30_000 });
}

test('before Start, the signal bar on Radio shows no pitch from the detector for your own key', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/setup');
  await page.getByRole('button', { name: 'Start mic' }).click();
  const bar = page.getByRole('link', { name: /Open input setup/ }).first();
  await expect(bar).toContainText(/\d+ Hz/, { timeout: 20_000 });
  await page.getByRole('link', { name: 'Radio' }).first().click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await expect(page.getByText("Connect your radio's audio to the microphone")).toBeVisible();
  await page.waitForTimeout(15_000);
  const tracks = await liveTracks(page);
  const barText = await bar.innerText();
  observe(`Radio not listening, 15 s after arriving: ${tracks} live microphone track(s); signal bar reads "${barText.replace(/\s+/g, ' ')}"`);
  await page.screenshot({ path: shot('bar-before-start') });
  // The screen asks you to press Start; the bar must not show a pitch the Radio is not reading.
  await expect(bar).not.toContainText(/Hz/);
});

test('leaving Radio while the browser still asks for the microphone lets the microphone go', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page, { gumDelayMs: 12_000 });
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('link', { name: 'Progress' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
  // The permission answer comes 12 seconds after Start; the app's 10-second release has passed by then.
  await page.waitForTimeout(16_000);
  const at16 = await liveTracks(page);
  await page.waitForTimeout(14_000);
  const at30 = await liveTracks(page);
  observe(`live microphone tracks on Progress: ${at16} at 16 s, ${at30} at 30 s`);
  expect(at30, 'microphone still on 30 s after leaving Radio').toBe(0);
});

test('the device chosen on Radio before Start is the one it listens on, also when the microphone is already on', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/setup');
  await page.getByRole('button', { name: 'Start mic' }).click();
  await expect.poll(() => liveTracks(page)).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Radio' }).first().click();
  const select = page.getByLabel('Device');
  await expect(select).toBeVisible();
  const options = await select.locator('option').allInnerTexts();
  observe(`Device options on Radio: ${JSON.stringify(options)}`);
  const before = await page.evaluate(() => (window as unknown as { __streams: MediaStream[] }).__streams.at(-1)!.getAudioTracks()[0].label);
  const other = options.find((o) => o !== 'Default' && o !== before && !o.startsWith('Default'))!;
  expect(other, 'a second device to choose').toBeTruthy();
  await select.selectOption({ label: other });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible({ timeout: 15_000 });
  const live = await page.evaluate(() =>
    (window as unknown as { __streams: MediaStream[] }).__streams.flatMap((s) => s.getAudioTracks()).filter((t) => t.readyState === 'live').map((t) => t.label),
  );
  observe(`before: "${before}", chosen: "${other}", listening on: ${JSON.stringify(live)}`);
  expect(live).toEqual([other]);
});

test('screen readers are told each new word of the followed signal, also a word that repeats', async ({ page }) => {
  test.setTimeout(90_000);
  await listenParis(page);
  await page.evaluate(() => {
    const w = window as unknown as { __live: string[] };
    w.__live = [];
    const el = document.querySelector('section.radio > p[aria-live]')!;
    new MutationObserver(() => w.__live.push(el.textContent ?? '')).observe(el, { childList: true, characterData: true, subtree: true });
  });
  const count = async () => ((await box(page).innerText()).match(/PARIS/g) ?? []).length;
  const before = await count();
  await page.waitForTimeout(30_000);
  const after = await count();
  const live = await page.evaluate(() => (window as unknown as { __live: string[] }).__live);
  observe(`PARIS shown ${before} -> ${after} times; live region changed ${live.length} times: ${JSON.stringify(live)}`);
  expect(after - before, 'new words in 30 s').toBeGreaterThanOrEqual(6);
  // Each batch of new words should be announced; allow two words a batch.
  expect(live.length).toBeGreaterThanOrEqual(Math.floor((after - before) / 2));
});

test('when a microphone track ends (a cable pulled out), Radio says so and stops', async ({ page }) => {
  await listenParis(page);
  await page.evaluate(() => {
    for (const s of (window as unknown as { __streams: MediaStream[] }).__streams)
      for (const t of s.getTracks()) {
        t.stop();
        t.dispatchEvent(new Event('ended'));
      }
  });
  await page.waitForTimeout(4000);
  const stop = await page.getByRole('button', { name: 'Stop' }).isVisible();
  const status = await page.locator('p.status').innerText();
  observe(`4 s after the track ended: Stop button visible ${stop}; status "${status}"`);
  await page.screenshot({ path: shot('track-ended') });
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test('audio paused by the system (as iOS does for a call): listening stops, with a sentence, the microphone and screen lock let go', async ({ page }) => {
  await page.addInitScript(() => {
    const O = AudioContext;
    const w = window as unknown as { __ctxs: AudioContext[] };
    w.__ctxs = [];
    window.AudioContext = class extends O {
      constructor(o?: AudioContextOptions) {
        super(o);
        w.__ctxs.push(this);
      }
    } as typeof AudioContext;
  });
  await listenParis(page);
  await page.evaluate(() => (window as unknown as { __ctxs: AudioContext[] }).__ctxs[0].suspend());
  await expect(page.getByRole('status').filter({ hasText: 'Listening stopped because the computer paused its audio, for example for a call. Press Start to listen again.' })).toBeVisible({
    timeout: 5000,
  });
  await expect.poll(() => liveTracks(page), { timeout: 3000 }).toBe(0);
  expect((await wake(page)).at(-1)).toMatch(/^release@/);
  await expect(box(page)).toContainText('PARIS');
});

// Station A sends first and is followed; B starts later and is listed. A stops, and B is followed for you.
const AB: Station[] = [
  { pitch: 600, wpm: 20, text: 'CQ CQ DE 9V1NE 9V1NE K', from: 0.5, until: 34, gap: 1 },
  { pitch: 850, wpm: 18, text: 'CQ CQ DE G4ABC G4ABC K', from: 8, until: 200, gap: 1 },
];

test('keyboard focus on a listed signal is not lost when that signal is followed for you', async ({ page }) => {
  test.setTimeout(150_000);
  await instrument(page);
  await synthMic(page, AB);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(rows(page)).toHaveCount(1, { timeout: 60_000 });
  expect(Math.abs(hzOf(await following(page).innerText()) - 600), 'A followed first').toBeLessThan(20);
  expect(Math.abs(hzOf(await rows(page).first().innerText()) - 850), 'B listed').toBeLessThan(20);
  // Reading back: the text box scrolled to its top.
  await page.addStyleTag({ content: 'main .box { height: 120px !important; }' });
  await expect.poll(() => box(page).evaluate((b) => b.scrollHeight > b.clientHeight + 30), { timeout: 30_000 }).toBe(true);
  await box(page).evaluate((b) => b.scrollTo(0, 0));
  await expect(page.getByRole('button', { name: 'Show newest' })).toBeVisible();
  // The keyboard user moves to B's row in the list.
  await rows(page).first().focus();
  await expect(rows(page).first()).toBeFocused();
  // A stops at 34 s; about 5 s later B is followed for you.
  await expect.poll(async () => Math.abs(hzOf(await following(page).innerText()) - 850), { timeout: 60_000, intervals: [250] }).toBeLessThan(20);
  const after = await page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    const b = document.querySelector('main .box')!;
    return {
      active: a === document.body ? 'body' : `${a?.tagName}.${a?.className} "${(a?.innerText ?? '').slice(0, 40)}"`,
      fromEnd: Math.round(b.scrollHeight - b.scrollTop - b.clientHeight),
      newest: !!document.querySelector('.newest'),
    };
  });
  observe(`after the switch: focus on ${after.active}; the box (scrolled to the top to read A) now shows B, ${after.fromEnd} px from its end, Show newest ${after.newest ? 'shown' : 'gone'}`);
  await page.screenshot({ path: shot('after-auto-switch') });
  expect(after.active, 'focus went to the page body').not.toBe('body');
});

test('automatic following: how often the followed signal changes with three stations taking turns and overlapping', async ({ page }) => {
  test.setTimeout(180_000);
  await instrument(page);
  await synthMic(page, [
    { pitch: 500, wpm: 18, text: 'CQ CQ CQ DE JA1XYZ JA1XYZ K', from: 0.5, until: 300, gap: 4 },
    { pitch: 620, wpm: 22, text: 'VK2BHF DE G4ABC UR 599 599 K', from: 3, until: 300, gap: 6 },
    { pitch: 780, wpm: 25, text: 'CQ TEST DE 9V1NE 9V1NE TEST', from: 6, until: 300, gap: 8 },
  ]);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(rows(page)).toHaveCount(2, { timeout: 90_000 });
  const seen: number[] = [];
  for (let i = 0; i < 240; i++) {
    seen.push(hzOf(await following(page).innerText()));
    await page.waitForTimeout(250);
  }
  const runs: { hz: number; n: number }[] = [];
  for (const hz of seen) {
    const last = runs.at(-1);
    if (last && Math.abs(last.hz - hz) < 15) last.n++;
    else runs.push({ hz, n: 1 });
  }
  const desc = runs.map((r) => `${r.hz} Hz ${(r.n / 4).toFixed(1)} s`).join(', ');
  observe(`followed over 60 s: ${runs.length - 1} changes: ${desc}`);
  // Not a hard rule in AGENTS.md: a change more often than every 6 seconds on average moves the big text too much to read.
  expect(runs.length - 1).toBeLessThanOrEqual(10);
});

test('24 signals: the list, Clear asks first, and the page at 360 px', async ({ page }) => {
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 360, height: 740 });
  const calls = [
    ['9V1NE', 'G4ABC', 'JA1XYZ', 'VK2BHF', 'ZL1RTE', 'PY2WQS', 'DL1ABC', 'K1ABC'],
    ['9V1AA', 'G3XYZ', 'JA2BB', 'VK3CC', 'ZL2DD', 'PY1EE', 'DL2FF', 'VE3GG'],
    ['9V1HH', 'G0JJ', 'JA3KK', 'VK4LL', 'ZL3MM', 'LU1NN', 'F5PP', 'EA4QQ'],
  ];
  // Eight stations 100 Hz apart, each band 33 Hz from the last, sending for 30 seconds.
  const band = (k: number): Station[] =>
    calls[k].map((c, i) => ({ pitch: 400 + 33 * k + 100 * i, wpm: 16 + i, text: `CQ DE ${c} ${c} K`, from: 0.5 + i * 0.7, until: 30, gap: 1.5, amp: 0.07 }));
  await instrument(page);
  await synthMic(page, band(0));
  await settings(page, { ...BASE, input: 'mic' });
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  await page.goto('./#/radio');
  const signals = async () => (await rows(page).count()) + ((await following(page).count()) ? 1 : 0);
  for (let k = 0; k < 3; k++) {
    if (k) await addStations(page, band(k));
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect.poll(signals, { timeout: 30_000, intervals: [1000] }).toBeGreaterThanOrEqual(8 * (k + 1)).catch(() => undefined);
    const found = await signals();
    const listed = (await rows(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    observe(`band ${k + 1}: ${found} signals after ${((Date.now() - t0) / 1000).toFixed(0)} s; rows: ${JSON.stringify(listed)}`);
    // The band has stopped sending before the next one starts.
    await page.waitForTimeout(Math.max(0, 33_000 - (Date.now() - t0)));
    await page.getByRole('button', { name: 'Stop' }).click();
    await page.waitForTimeout(4000);
  }
  const n = await signals();
  observe(`${n} signals listed after three bands of 8`);
  const m = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    rows: [...document.querySelectorAll('.side ul li button')].map((b) => b.getBoundingClientRect().height),
    page: document.documentElement.scrollHeight,
  }));
  await page.screenshot({ path: shot('24-signals-360-full'), fullPage: true });
  await page.getByRole('button', { name: 'Clear' }).click();
  observe(`Clear asked: ${JSON.stringify(dialogs)}; page height ${m.page} px`);
  expect(n).toBeGreaterThanOrEqual(20);
  expect(m.scroll).toBeLessThanOrEqual(360);
  for (const h of m.rows) expect(h).toBeGreaterThanOrEqual(44);
  expect(dialogs).toHaveLength(1);
  expect(dialogs[0]).toMatch(/^Clear the text of all \d+ signals\? [\d,]+ characters will be gone\. To keep them, press Cancel and then Save\.$/);
  // Cancel kept the text.
  expect(await signals()).toBe(n);
});

test('a busy band: two new stations after eight have stopped are listed as soon as on a quiet band', async ({ page }) => {
  test.setTimeout(240_000);
  const calls = ['9V1NE', 'G4ABC', 'JA1XYZ', 'VK2BHF', 'ZL1RTE', 'PY2WQS', 'DL1ABC', 'K1ABC'];
  await instrument(page);
  await synthMic(
    page,
    calls.map((c, i) => ({ pitch: 450 + 100 * i, wpm: 16 + i, text: `CQ DE ${c} ${c} K`, from: 0.5 + i * 0.7, until: 30, gap: 1.5, amp: 0.07 })),
  );
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Start' }).click();
  const pitches = async () => [...(await rows(page).allInnerTexts()), ...(await following(page).allInnerTexts())].map(hzOf);
  await expect.poll(async () => (await pitches()).length, { timeout: 30_000 }).toBeGreaterThanOrEqual(6).catch(() => undefined);
  observe(`first band: ${(await pitches()).length} signals after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await page.waitForTimeout(Math.max(0, 31_000 - (Date.now() - t0)));
  // Two new stations, well clear of the eight in pitch.
  await addStations(page, [
    { pitch: 1300, wpm: 20, text: 'CQ DE EA4QQ EA4QQ K', from: 0.2, until: 200, gap: 1 },
    { pitch: 1450, wpm: 22, text: 'CQ DE LU1NN LU1NN K', from: 0.6, until: 200, gap: 1 },
  ]);
  const t1 = Date.now();
  await expect
    .poll(async () => (await pitches()).filter((hz) => Math.abs(hz - 1300) < 20 || Math.abs(hz - 1450) < 20).length, { timeout: 120_000, intervals: [1000] })
    .toBe(2);
  const delay = (Date.now() - t1) / 1000;
  observe(`the two new stations were listed ${delay.toFixed(0)} s after they started`);
  expect(delay).toBeLessThanOrEqual(20);
});

test('Change device while listening: listening goes on, on the new device, and the text is kept', async ({ page }) => {
  test.setTimeout(90_000);
  await listenParis(page);
  await page.getByRole('button', { name: 'Change device' }).click();
  const select = page.getByLabel('Device');
  const options = await select.locator('option').allInnerTexts();
  observe(`Device options while listening: ${JSON.stringify(options)}`);
  await select.selectOption({ label: 'Fake Audio Input 1' });
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible({ timeout: 15_000 });
  await expect(box(page)).toContainText('PARIS');
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { __streams: MediaStream[] }).__streams.flatMap((s) => s.getAudioTracks()).filter((t) => t.readyState === 'live').map((t) => t.label),
      ),
    )
    .toEqual(['Fake Audio Input 1']);
  // The screen is kept on again for the new start.
  expect((await wake(page)).at(-1)).toMatch(/^request@/);
});

for (const size of [
  { name: 'iphone13-side', width: 844, height: 390, inset: 47 },
  { name: 'iphonese-side', width: 667, height: 375, inset: 0 },
]) {
  test(`phone on its side (${size.name}, side insets ${size.inset} px): the text box, the newest line and the buttons`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    await listenParis(page);
    if (size.inset) await page.addStyleTag({ content: `:root { --safe-left: ${size.inset}px !important; --safe-right: ${size.inset}px !important; --safe-bottom: 21px !important; }` });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return { vh: innerHeight, vw: innerWidth, scroll: document.documentElement.scrollWidth, boxTop: r('main .box').top, boxBottom: r('main .box').bottom, boxLeft: r('main .box').left, tools: r('main .tools').bottom, h1: r('main h1').left };
    });
    observe(JSON.stringify(m));
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.screenshot({ path: shot(`${size.name}-${theme}`) });
    }
    expect(m.scroll).toBeLessThanOrEqual(m.vw);
    expect(m.boxLeft, 'clear of the notch').toBeGreaterThanOrEqual(size.inset);
    expect(m.boxBottom, 'the newest line is in view without scrolling').toBeLessThanOrEqual(m.vh);
  });
}

test('screenshots: Show newest over the text, phone, both themes', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await listenParis(page);
  await page.addStyleTag({ content: 'main .box { height: 130px !important; }' });
  await expect.poll(() => box(page).evaluate((b) => b.scrollHeight > b.clientHeight + 40), { timeout: 60_000 }).toBe(true);
  await box(page).evaluate((b) => b.scrollTo(0, 0));
  await expect(page.getByRole('button', { name: 'Show newest' })).toBeVisible();
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await page.screenshot({ path: shot(`show-newest-${theme}`) });
  }
});

// Focus must not fall to the page when the control that had it goes away.
test('focus after Clear and after Follow automatically stays on the screen', async ({ page }) => {
  test.setTimeout(150_000);
  await instrument(page);
  await synthMic(page, [
    { pitch: 600, wpm: 20, text: 'CQ CQ DE 9V1NE 9V1NE K', from: 0.5, until: 300, gap: 1 },
    { pitch: 850, wpm: 18, text: 'CQ CQ DE G4ABC G4ABC K', from: 4, until: 300, gap: 1 },
  ]);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(rows(page)).toHaveCount(1, { timeout: 60_000 });
  const active = () =>
    page.evaluate(() => (document.activeElement === document.body ? 'body' : `${document.activeElement?.tagName} "${(document.activeElement as HTMLElement).innerText?.slice(0, 30)}"`));
  // Follow a listed signal, then go back with the keyboard.
  await rows(page).first().focus();
  await page.keyboard.press('Enter');
  const auto = page.getByRole('button', { name: 'Follow automatically' });
  await auto.focus();
  await page.keyboard.press('Enter');
  await expect(auto).toBeHidden();
  const afterAuto = await active();
  // Clear with the keyboard.
  await page.getByRole('button', { name: 'Clear' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'The text of every signal is cleared.' })).toBeVisible();
  const afterClear = await active();
  observe(`focus after Follow automatically: ${afterAuto}; after Clear: ${afterClear}`);
  expect.soft(afterAuto, 'after Follow automatically').not.toBe('body');
  expect(afterClear, 'after Clear').not.toBe('body');
});

// Phones on their side: the header's links, the signal bar, Guide and the gear must not overlap.
for (const v of [
  { name: 'iPhone SE on its side', width: 667, height: 375, inset: 0 },
  { name: 'Android 640 on its side', width: 640, height: 360, inset: 0 },
  { name: 'iPhone 13 mini on its side', width: 812, height: 375, inset: 47 },
  { name: 'Android 720 on its side', width: 720, height: 360, inset: 0 },
  { name: 'Android 740 on its side', width: 740, height: 360, inset: 0 },
]) {
  test(`header while Radio listens, ${v.name} (${v.width} x ${v.height}, side insets ${v.inset} px): nothing overlaps`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: v.width, height: v.height });
    await instrument(page);
    await settings(page, { ...BASE, input: 'mic' });
    await page.goto('./#/radio');
    if (v.inset) await page.addStyleTag({ content: `:root { --safe-left: ${v.inset}px !important; --safe-right: ${v.inset}px !important; }` });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('link', { name: /Listening\. Open input setup/ }).first()).toBeVisible({ timeout: 20_000 });
    const items = await page.evaluate(() => {
      const els = [...document.querySelectorAll('header.head > *, header.head .nav a')].filter((e) => !e.classList.contains('nav') && !e.classList.contains('cue-slot'));
      return els
        .map((e) => ({
          name: (e as HTMLElement).innerText.replace(/\s+/g, ' ').trim() || e.getAttribute('aria-label') || e.className,
          r: e.getBoundingClientRect(),
          shown: getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden',
        }))
        .filter((x) => x.shown && x.r.width > 0 && x.r.height > 0)
        .map((x) => ({ name: x.name, l: Math.round(x.r.left), r: Math.round(x.r.right), t: Math.round(x.r.top), b: Math.round(x.r.bottom) }));
    });
    const overlaps: string[] = [];
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const x = Math.min(a.r, b.r) - Math.max(a.l, b.l);
        const y = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (x > 1 && y > 1) overlaps.push(`"${a.name}" and "${b.name}" by ${x} px`);
      }
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    observe(`header items: ${JSON.stringify(items.map((i) => `${i.name} ${i.l}-${i.r}`))}; overlaps: ${JSON.stringify(overlaps)}; page width ${width}`);
    await page.screenshot({ path: shot(`header-${v.width}x${v.height}-inset${v.inset}`) });
    expect(overlaps).toEqual([]);
  });
}
