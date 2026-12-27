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

/** Words shown in the followed signal's text box. */
const shownWords = async (page: Page) => ((await page.locator('main .box .line').allInnerTexts()).join(' ').match(/\S+/g) ?? []);

/**
 * Like listenParis, for tests that need text but not PARIS read right: waits for a few words from the
 * station. A busy test machine starves the fake microphone, and then PARIS can read as other letters.
 */
async function listenAny(page: Page, extra: Record<string, unknown> = {}) {
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic', ...extra });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect.poll(async () => (await shownWords(page)).length, { timeout: 30_000 }).toBeGreaterThanOrEqual(3);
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
  // Radio uses the microphone only while it listens: the one Setup left on is let go, and the bar says so.
  expect(tracks).toBe(0);
  await expect(bar).toContainText('Mic off');
});

test('leaving Radio while the browser still asks for the microphone lets the microphone go', async ({ page }) => {
  test.setTimeout(90_000);
  await instrument(page, { gumDelayMs: 16_000 });
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('link', { name: 'Progress' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
  // The permission answer comes 16 seconds after Start; the app's 10-second release has passed by then,
  // even on a busy machine where the move to Progress takes a few seconds.
  await page.waitForTimeout(20_000);
  const at20 = await liveTracks(page);
  await page.waitForTimeout(10_000);
  const at30 = await liveTracks(page);
  observe(`live microphone tracks on Progress: ${at20} at 20 s, ${at30} at 30 s`);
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
  const select = page.getByLabel('Listen with');
  await expect(select).toBeVisible();
  const options = await select.locator('option').allInnerTexts();
  observe(`Device options on Radio: ${JSON.stringify(options)}`);
  expect(options[0]).toBe('The usual microphone');
  const before = await page.evaluate(() => (window as unknown as { __streams: MediaStream[] }).__streams.at(-1)!.getAudioTracks()[0].label);
  const other = options.slice(1).find((o) => o !== before && !o.startsWith('Default'))!;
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

test('screen readers are told each new word of the followed signal, also a word that repeats, and the pitch only once', async ({ page }) => {
  test.setTimeout(90_000);
  await listenAny(page);
  // Each line added to the live region is one announcement.
  await page.evaluate(() => {
    const w = window as unknown as { __live: string[] };
    w.__live = [];
    const el = document.querySelector('section.radio > [aria-live]')!;
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) w.__live.push(n.textContent ?? '');
    }).observe(el, { childList: true, subtree: true });
  });
  const before = await shownWords(page);
  await page.waitForTimeout(30_000);
  const after = await shownWords(page);
  const live = await page.evaluate(() => (window as unknown as { __live: string[] }).__live);
  const said = live.flatMap((l) => l.replace(/^Following the signal at \d+ Hz: /, '').split(' ').filter(Boolean));
  const added = after.length - before.length;
  observe(`${added} new words shown (${after.slice(before.length).join(' ')}); ${live.length} announcements: ${JSON.stringify(live)}`);
  expect(added, 'new words in 30 s').toBeGreaterThanOrEqual(4);
  // Every word written is said, repeats too; the last two or three shown may still be being read.
  expect(said.length).toBeGreaterThanOrEqual(added - 3);
  // PARIS over and over: a word written again is said again.
  const fresh = after.slice(before.length, after.length - 3);
  if (new Set(fresh).size < fresh.length) expect(new Set(said).size, 'a word said more than once').toBeLessThan(said.length);
  // The pitch is said when the followed signal changes, not with every word.
  expect(live.filter((l) => /Hz/.test(l)).length).toBeLessThanOrEqual(1);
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
  await expect(
    page.getByRole('status').filter({
      hasText: 'Audio was interrupted (by a call, another app or screen lock), so listening stopped. Press Start to listen again.',
    }),
  ).toBeVisible({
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
  // The keyboard user moves to B's row in the list.
  await rows(page).first().focus();
  await expect(rows(page).first()).toBeFocused();
  // A stops at 34 s; about 5 s later B is followed for you.
  await expect.poll(async () => Math.abs(hzOf(await following(page).innerText()) - 850), { timeout: 60_000, intervals: [250] }).toBeLessThan(20);
  const active = async () =>
    page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      return a === document.body ? 'body' : `${a?.tagName}.${a?.className} "${(a?.innerText ?? '').slice(0, 40)}"`;
    });
  await expect.poll(active, { timeout: 2000 }).not.toBe('body');
  observe(`after the switch: focus on ${await active()}`);
  await page.screenshot({ path: shot('after-auto-switch') });
  // The row moved up into the large text, and focus went with it.
  await expect(box(page)).toBeFocused();
});

// Reading back: the text you scrolled up to read stays while another signal starts; Show newest goes to it.
test('scrolled up to read, the followed signal is not switched for you until you return to the newest', async ({ page }) => {
  test.setTimeout(150_000);
  await instrument(page);
  await synthMic(page, AB);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(rows(page)).toHaveCount(1, { timeout: 60_000 });
  expect(Math.abs(hzOf(await following(page).innerText()) - 600), 'A followed first').toBeLessThan(20);
  await page.addStyleTag({ content: 'main .box { height: 120px !important; }' });
  await expect.poll(() => box(page).evaluate((b) => b.scrollHeight > b.clientHeight + 30), { timeout: 30_000 }).toBe(true);
  await box(page).evaluate((b) => b.scrollTo(0, 0));
  const newest = page.getByRole('button', { name: 'Show newest' });
  await expect(newest).toBeVisible();
  // A stops at 34 s from the first sound, about 25 s from here; B would be followed about 5 s later.
  await page.waitForTimeout(45_000);
  const reading = await box(page).evaluate((b) => b.scrollTop);
  observe(`45 s scrolled up: following "${await following(page).innerText()}", the box ${reading} px from its top`);
  expect(Math.abs(hzOf(await following(page).innerText()) - 600), 'still A while you read').toBeLessThan(20);
  expect(reading).toBe(0);
  // Back to the newest: B, the signal sending now, is followed.
  await newest.click();
  await expect.poll(async () => Math.abs(hzOf(await following(page).innerText()) - 850), { timeout: 5000 }).toBeLessThan(20);
  await expect(newest).toBeHidden();
  expect(await box(page).evaluate((b) => b.scrollHeight - b.scrollTop - b.clientHeight)).toBeLessThan(24);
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
  const note = (await page.locator('.side p').allInnerTexts()).find((t) => /no longer listed/.test(t)) ?? '';
  await page.getByRole('button', { name: 'Clear' }).click();
  observe(`Clear asked: ${JSON.stringify(dialogs)}; on screen: "${note}"; page height ${m.page} px`);
  expect(n).toBeGreaterThanOrEqual(20);
  expect(m.scroll).toBeLessThanOrEqual(360);
  for (const h of m.rows) expect(h).toBeGreaterThanOrEqual(44);
  expect(dialogs).toHaveLength(1);
  // The question counts what Clear removes: the signals on screen, and those no longer listed whose text Save still has.
  const q = dialogs[0].match(
    /^Clear all (\d+) signals(?: \((\d+) on screen\)\? (\d+) earlier signals? (?:is|are) off-screen but still saved for export\.| and their text\?) [\d,]+ characters will be lost \(use Save all signals first if you want to keep them\)\.$/,
  );
  expect(q, dialogs[0]).not.toBeNull();
  const [, all, shown, older] = q!;
  if (shown) {
    expect(Number(shown)).toBe(n);
    expect(Number(all)).toBe(n + Number(older));
    expect(note).toBe(`${older} earlier signal${older === '1' ? ' is' : 's are'} no longer listed, but ${older === '1' ? 'its' : 'their'} text is included in Save all signals.`);
  } else {
    expect(Number(all)).toBe(n);
    expect(note).toBe('');
  }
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
  const select = page.getByLabel('Listen with');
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
  await expect(page.getByRole('status').filter({ hasText: 'All decoded text has been cleared.' })).toBeVisible();
  const afterClear = await active();
  observe(`focus after Follow automatically: ${afterAuto}; after Clear: ${afterClear}`);
  expect.soft(afterAuto, 'after Follow automatically').not.toBe('body');
  expect(afterClear, 'after Clear').not.toBe('body');
  // Where it went: the text box, which now shows the signal that is sending; after Clear, Start or Stop.
  expect.soft(afterAuto).toMatch(/^DIV /);
  expect(afterClear).toMatch(/^BUTTON "(Stop|Start)/);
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
    // What the signal bar says stays inside its border.
    const past = await page.getByRole('link', { name: /Listening\. Open input setup/ }).first().evaluate((bar) => {
      const edge = bar.getBoundingClientRect();
      return [...bar.querySelectorAll(':scope > *')].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 1 && (r.right > edge.right + 0.5 || r.left < edge.left - 0.5)).length;
    });
    expect(past, 'parts of the bar past its border').toBe(0);
  });
}

// Fixes from the audit's list of suspected problems, each shown here.

test('Save: the link to the file outlives a browser that asks first where to save it (Safari on an iPhone)', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    const w = window as unknown as { __files: string[]; __revoked: string[] };
    w.__files = [];
    w.__revoked = [];
    const make = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (o: Blob | MediaSource) => {
      const u = make(o);
      if (o instanceof Blob && o.type.startsWith('text/plain')) w.__files.push(u);
      return u;
    };
    URL.revokeObjectURL = (u: string) => {
      w.__revoked.push(u);
      revoke(u);
    };
  });
  await listenAny(page);
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save all signals' }).click()]);
  const url = await page.evaluate(() => (window as unknown as { __files: string[] }).__files.at(-1)!);
  // Safari on an iPhone first asks whether to download; the answer may come after a while.
  await page.waitForTimeout(12_000);
  const revoked = await page.evaluate(() => (window as unknown as { __revoked: string[] }).__revoked);
  expect(revoked).not.toContain(url);
  const text = await page.evaluate(async (u) => (await fetch(u)).text(), url);
  expect(text).toMatch(/^BeepBeep Radio\n/);
});

test('a phone turned upright or on its side shows the newest line at once, without waiting for new text', async ({ page }) => {
  test.setTimeout(150_000);
  // On its side first. Larger letters, so a few words fill the box sooner; the box itself works the same.
  await page.setViewportSize({ width: 844, height: 390 });
  await listenAny(page);
  await page.addStyleTag({ content: 'main .box { font-size: 64px !important; }' });
  await expect.poll(() => box(page).evaluate((b) => b.scrollHeight - b.clientHeight), { timeout: 100_000, intervals: [1000] }).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Stop' }).click();
  // The last words are written after Stop; then nothing more comes.
  let last = '';
  await expect
    .poll(
      async () => {
        const now = await box(page).innerText();
        const same = now === last;
        last = now;
        return same;
      },
      { timeout: 20_000, intervals: [1500] },
    )
    .toBe(true);
  const fromEnd = () => box(page).evaluate((b) => Math.round(b.scrollHeight - b.scrollTop - b.clientHeight));
  const size = () => box(page).evaluate((b) => `the box ${b.clientHeight} px high, its text ${b.scrollHeight} px`);
  expect(await fromEnd()).toBeLessThan(24);
  // Upright: the box is narrower, so the same text takes more lines, and its newest line must still show.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  observe(`upright: ${await size()}, ${await fromEnd()} px from the end`);
  expect(await fromEnd()).toBeLessThan(24);
  // And on its side again.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(500);
  observe(`on its side: ${await size()}, ${await fromEnd()} px from the end`);
  expect(await fromEnd()).toBeLessThan(24);
  await expect(page.getByRole('button', { name: 'Show newest' })).toHaveCount(0);
});

test('Show newest sits under the text box: it covers none of the text, and nothing under it moves', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 360, height: 640 });
  await listenAny(page);
  await expect.poll(() => box(page).evaluate((b) => b.scrollHeight > b.clientHeight + 60), { timeout: 100_000, intervals: [1000] }).toBe(true);
  const toolsBefore = await page.locator('main .tools').evaluate((t) => t.getBoundingClientRect().top);
  await box(page).evaluate((b) => b.scrollTo(0, 0));
  const newest = page.getByRole('button', { name: 'Show newest' });
  await expect(newest).toBeVisible();
  const b = (await box(page).boundingBox())!;
  const n = (await newest.boundingBox())!;
  const toolsAfter = await page.locator('main .tools').evaluate((t) => t.getBoundingClientRect().top);
  observe(`box ${Math.round(b.y)} to ${Math.round(b.y + b.height)} px, Show newest ${Math.round(n.y)} to ${Math.round(n.y + n.height)} px; tools at ${toolsBefore} then ${toolsAfter} px`);
  expect(n.y, 'Show newest under the box').toBeGreaterThanOrEqual(b.y + b.height);
  expect(n.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(toolsAfter - toolsBefore), 'the buttons under it stay put').toBeLessThanOrEqual(1);
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await page.screenshot({ path: shot(`show-newest-under-${theme}`) });
  }
});

test("Radio's own audio part fails to load: it says so in a sentence, and the microphone is not asked for", async ({ page }) => {
  await instrument(page);
  await page.addInitScript(() => {
    const add = AudioWorklet.prototype.addModule;
    AudioWorklet.prototype.addModule = function (this: AudioWorklet, url: string | URL, o?: WorkletOptions) {
      if (/radio/.test(String(url))) return Promise.reject(new DOMException('The module failed to load.', 'AbortError'));
      return add.call(this, url, o);
    };
  });
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('status').filter({ hasText: "Radio couldn't start listening. Reload the page and press Start again." })).toBeVisible();
  expect(await liveTracks(page)).toBe(0);
  await expect(page.getByRole('button', { name: 'Start' })).toBeEnabled();
});

test('one microphone that Chrome lists twice ("Default - …" and its own name) gives no choice of device', async ({ page }) => {
  await instrument(page);
  await page.addInitScript(() => {
    const mk = (deviceId: string, label: string) => ({ deviceId, groupId: 'g1', kind: 'audioinput', label, toJSON: () => ({}) }) as MediaDeviceInfo;
    navigator.mediaDevices.enumerateDevices = async () => [
      mk('default', 'Default - Built-in Microphone'),
      mk('communications', 'Communications - Built-in Microphone'),
      mk('b1f2', 'Built-in Microphone'),
    ];
  });
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1000);
  await expect(page.getByRole('button', { name: 'Change device' })).toHaveCount(0);
  await expect(page.getByLabel('Listen with')).toHaveCount(0);
});

test('while listening, the screen says what the numbers beside a signal mean', async ({ page }) => {
  test.setTimeout(90_000);
  await listenAny(page);
  const line = (await following(page).innerText()).replace(/\s*·\s*,?\s*/g, ' · ');
  observe(`following line: "${line}"`);
  expect(line).toMatch(/^Following \d+ Hz · (\d+ wpm|speed not known yet)( · strength: (strong|fair|weak))?( · quiet)?$/);
  await page.getByText('About Radio').click();
  for (const s of [
    'Strength (strong, fair or weak) tells you how far the signal rises above the background noise.',
    "Quiet means nothing has been heard for 30 seconds, and a dotted box marks a character BeepBeep couldn't read.",
  ])
    await expect(page.locator('main .side').getByText(s, { exact: false })).toBeVisible();
});

test('after Clear while stopped, an app update is no longer held off: the next main screen loads it', async ({ page }) => {
  test.setTimeout(120_000);
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.accept();
  });
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic' });
  // The service worker saves the app; the page opened again runs under it, as an installed app does.
  await page.goto('./#/radio');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 });
  await page.reload();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect.poll(async () => (await shownWords(page)).length, { timeout: 30_000 }).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: 'Stop' }).click();
  // A new version takes over.
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  const mark = () => page.evaluate(() => ((window as unknown as { __same: boolean }).__same = true));
  const same = () => page.evaluate(() => (window as unknown as { __same?: boolean }).__same === true).catch(() => false);
  await mark();
  // The text lives only in this page: another main screen keeps the page.
  await page.getByRole('link', { name: 'Progress' }).first().click();
  await expect(page).toHaveURL(/#\/progress$/);
  await page.waitForTimeout(1000);
  expect(await same(), 'the text held the update off').toBe(true);
  // Back on Radio, Clear: nothing is left to keep, so the next main screen loads the new version.
  await page.getByRole('link', { name: 'Radio' }).first().click();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'All decoded text has been cleared.' })).toBeVisible();
  const loaded = page.waitForEvent('load', { timeout: 15_000 });
  await page.getByRole('link', { name: 'Progress' }).first().click();
  await loaded;
  expect(await same()).toBe(false);
  observe(`Clear asked: ${JSON.stringify(dialogs)}`);
});

// Before: the word still being read was drawn as an empty dotted box, and on a phone Text size lay over the signal's strength.
test('the word still being read can be read, and nothing lies over the line above the text on a phone', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 360, height: 740 });
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  const pending = page.locator('main .box .pending');
  await expect(pending).toHaveText(/[A-Z0-9]{2,}/, { timeout: 30_000 });
  const look = await pending.evaluate((e) => ({ colour: getComputedStyle(e).color, width: e.getBoundingClientRect().width, size: parseFloat(getComputedStyle(e).fontSize) }));
  expect(look.colour).not.toBe('rgba(0, 0, 0, 0)');
  expect(look.width).toBeGreaterThan(look.size);
  await expect(page.locator('.following .facts')).toContainText('strength');
  const facts = (await page.locator('.following .facts').boundingBox())!;
  const size = (await page.getByRole('button', { name: 'Text size' }).boundingBox())!;
  expect(size.y >= facts.y + facts.height - 1 || size.x >= facts.x + facts.width).toBe(true);
  // The computer's own row of sizes stays away.
  await expect(page.getByRole('radiogroup', { name: 'Text size' })).toHaveCount(0);
});
