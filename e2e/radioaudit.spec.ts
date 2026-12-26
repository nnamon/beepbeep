// Audit of the Radio tab's worklet lifecycle in Chromium (the mic project:
// the fake microphone plays PARIS at 650 Hz, e2e/.fixtures/paris.wav).
import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { BASE, instrument, liveTracks, settings } from './probe';

const box = (page: Page) => page.getByRole('region', { name: /^Text from the signal at \d+ Hz$/ });

test.use({
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${fileURLToPath(new URL('./.fixtures/paris.wav', import.meta.url))}`,
      '--autoplay-policy=no-user-gesture-required',
      '--js-flags=--expose-gc',
    ],
  },
});

/**
 * Counts the audio worklet processors still alive, by name: a module added
 * before the app's own wraps registerProcessor so each processor made is
 * counted, and counted off again when it is garbage collected. Also an
 * 'audit-control' processor whose process() returns false, to show that a
 * processor that lets go is collected under the same conditions.
 */
async function countProcessors(page: Page) {
  await page.addInitScript(() => {
    const src = `
      const live = {};
      const reg = new FinalizationRegistry((name) => { live[name]--; });
      const register = globalThis.registerProcessor.bind(globalThis);
      const counted = (name, ctor) => class extends ctor {
        constructor(...a) { super(...a); live[name] = (live[name] || 0) + 1; reg.register(this, name); }
      };
      globalThis.registerProcessor = (name, ctor) => register(name, counted(name, ctor));
      register('audit-control', counted('audit-control', class extends AudioWorkletProcessor { process() { return false; } }));
      register('audit-control-true', counted('audit-control-true', class extends AudioWorkletProcessor { process() { return true; } }));
      register('audit-probe', class extends AudioWorkletProcessor {
        constructor() {
          super();
          this.port.onmessage = (e) => {
            if (e.data === 'gc') { if (globalThis.gc) globalThis.gc(); this.port.postMessage({ gc: !!globalThis.gc }); }
            else this.port.postMessage({ ...live });
          };
        }
        process() { return true; }
      });
    `;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const w = window as unknown as { __ctx?: BaseAudioContext };
    const add = AudioWorklet.prototype.addModule;
    const first = new WeakMap<AudioWorklet, Promise<void>>();
    AudioWorklet.prototype.addModule = function (this: AudioWorklet, u: string | URL, o?: WorkletOptions) {
      let p = first.get(this);
      if (!p) {
        p = add.call(this, url);
        first.set(this, p);
      }
      return p.then(() => add.call(this, u, o));
    };
    const Base = AudioWorkletNode;
    window.AudioWorkletNode = class extends Base {
      constructor(ctx: BaseAudioContext, name: string, opts?: AudioWorkletNodeOptions) {
        super(ctx, name, opts);
        w.__ctx = ctx;
      }
    } as typeof AudioWorkletNode;
  });
}

/** Collects garbage on the page and in the audio worklet a few times, then returns the processors alive by name. */
const processorsAlive = (page: Page) =>
  page.evaluate(async () => {
    const w = window as unknown as { __ctx: BaseAudioContext; gc?: () => void };
    const probe = new AudioWorkletNode(w.__ctx, 'audit-probe', { numberOfInputs: 0, numberOfOutputs: 1 });
    const ask = (m: string) =>
      new Promise<Record<string, number | boolean>>((r) => {
        probe.port.onmessage = (e) => r(e.data);
        probe.port.postMessage(m);
      });
    let workletGc = false;
    for (let i = 0; i < 8; i++) {
      w.gc?.();
      workletGc = (await ask('gc')).gc as boolean;
      await new Promise((r) => setTimeout(r, 250));
    }
    const live = await ask('count');
    probe.port.close();
    return { live, pageGc: !!w.gc, workletGc };
  });

test('Stop lets the radio worklet go: after 5 Start and Stop, no Radio detector is left running', async ({ page }) => {
  test.setTimeout(120_000);
  await countProcessors(page);
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
    if (i === 0) await expect(box(page)).toContainText('PARIS', { timeout: 20_000 });
    else await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Stop' }).click();
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  }
  // The control: three processors that return false, made and dropped.
  await page.evaluate(() => {
    const w = window as unknown as { __ctx: BaseAudioContext };
    for (let i = 0; i < 3; i++) new AudioWorkletNode(w.__ctx, 'audit-control', { numberOfInputs: 1, numberOfOutputs: 0 });
    // And three that return true, as the app's do: they stay.
    for (let i = 0; i < 3; i++) new AudioWorkletNode(w.__ctx, 'audit-control-true', { numberOfInputs: 1, numberOfOutputs: 0 });
  });
  await page.waitForTimeout(500);
  const r = await processorsAlive(page);
  console.log(`Processors alive after 5 Start and Stop on Radio: ${JSON.stringify(r.live)} (gc on the page ${r.pageGc}, in the worklet ${r.workletGc})`);
  expect(r.pageGc && r.workletGc, 'run with --js-flags=--expose-gc').toBe(true);
  // The control was collected, so a processor that lets go is seen to go.
  expect(r.live['audit-control'] ?? 0).toBe(0);
  expect(r.live['beepbeep-radio'] ?? 0, 'Radio detectors still alive after Stop').toBe(0);
});

test('a microphone that goes away while Radio listens (a USB sound card unplugged) stops listening and says so', async ({ page }) => {
  test.setTimeout(60_000);
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(box(page)).toContainText('PARIS', { timeout: 20_000 });
  // An unplugged device ends its track: the browser stops it and fires 'ended'.
  await page.evaluate(() => {
    for (const s of (window as unknown as { __streams: MediaStream[] }).__streams)
      for (const t of s.getTracks()) {
        t.stop();
        t.dispatchEvent(new Event('ended'));
      }
  });
  await page.waitForTimeout(5000);
  const shown = { button: await page.locator('main .top button').innerText(), status: await page.getByRole('status').first().innerText() };
  console.log(`5 s after the microphone ended: button ${JSON.stringify(shown.button)}, status ${JSON.stringify(shown.status)}`);
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible({ timeout: 1000 });
});

test("when the detector's worklet can't be loaded (a network error, no update), Start fails and the microphone is let go", async ({ page }) => {
  test.setTimeout(60_000);
  await instrument(page);
  await settings(page, { ...BASE, input: 'mic' });
  // The fetch of a worklet's module is not seen by page.route: its load fails as the network would fail it.
  await page.addInitScript(() => {
    const add = AudioWorklet.prototype.addModule;
    AudioWorklet.prototype.addModule = function (this: AudioWorklet, u: string | URL, o?: WorkletOptions) {
      if (/detector\.worklet/.test(String(u))) return Promise.reject(new DOMException('The user aborted a request.', 'AbortError'));
      return add.call(this, u, o);
    };
  });
  await page.goto('./#/radio');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('status').first()).toContainText(/didn't start/, { timeout: 15_000 });
  await page.waitForTimeout(3000);
  const tracks = await liveTracks(page);
  console.log(`after the failed Start: ${tracks} live microphone tracks; status ${JSON.stringify(await page.getByRole('status').first().innerText())}`);
  // Leaving Radio doesn't let it go either: the release timer checks signal.micOn, which is false.
  await page.getByRole('link', { name: 'Progress' }).first().click();
  await page.waitForTimeout(13_000);
  const later = await liveTracks(page);
  console.log(`13 s after leaving Radio: ${later} live microphone tracks`);
  expect(tracks + later).toBe(0);
});
