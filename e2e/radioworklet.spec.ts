// Audit: the Radio's AudioWorklet (radio.worklet.ts) as built, run directly in
// each browser engine, with a keyed tone in place of the microphone. Runs in
// the phone project (WebKit, as Safari) and the mic project (Chromium).
import { test, expect } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { BASE, settings } from './probe';

test('the radio worklet loads, runs and finds a keyed tone', async ({ page, browserName }) => {
  test.setTimeout(90_000);
  const file = readdirSync('dist/assets').find((f) => /^radio\.worklet-.*\.js$/.test(f));
  expect(file, 'the built radio worklet in dist/assets').toBeTruthy();
  await settings(page, BASE);
  await page.goto('./#/progress');
  await page.evaluate((url) => {
    const w = window as unknown as { __run: () => Promise<void>; __out: Record<string, unknown> };
    const out: Record<string, unknown> = { batches: 0, signals: [] as number[], keys: 0, lastTime: 0, error: '', state: '', rate: 0, stats: null };
    w.__out = out;
    // Started from a tap, as the app does.
    w.__run = async () => {
      try {
        const ctx = new AudioContext({ latencyHint: 'interactive' });
        await ctx.resume().catch(() => undefined);
        out.rate = ctx.sampleRate;
        await ctx.audioWorklet.addModule(url);
        const fs = ctx.sampleRate;
        // PARIS at 20 wpm, 650 Hz, with a little noise, over and over.
        const dit = 0.06;
        const marks: [number, number][] = [];
        let t = 0.5;
        for (const ch of ['.--.', '.-', '.-.', '..', '...']) {
          for (const s of ch) {
            const d = s === '.' ? dit : 3 * dit;
            marks.push([t, t + d]);
            t += d + dit;
          }
          t += 2 * dit;
        }
        const len = Math.ceil((t + 1) * fs);
        const buf = ctx.createBuffer(1, len, fs);
        const x = buf.getChannelData(0);
        let seed = 1;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
        for (let i = 0; i < len; i++) x[i] = 0.003 * rnd();
        for (const [a, b] of marks)
          for (let i = Math.floor(a * fs); i < b * fs; i++) {
            const e = Math.min(1, (i / fs - a) / 0.005, (b - i / fs) / 0.005);
            x[i] += 0.2 * e * Math.sin((2 * Math.PI * 650 * i) / fs);
          }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const node = new AudioWorkletNode(ctx, 'beepbeep-radio', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
        node.port.onmessage = (e: MessageEvent) => {
          const m = e.data;
          if (m.type === 'stats') out.stats = m;
          if (m.type !== 'events') return;
          out.batches = (out.batches as number) + 1;
          out.lastTime = m.time;
          for (const ev of m.events) {
            if (ev.type === 'signal') (out.signals as number[]).push(Math.round(ev.hz));
            if (ev.type === 'key') out.keys = (out.keys as number) + 1;
          }
        };
        src.connect(node);
        src.start();
        (w as unknown as { __node: AudioWorkletNode }).__node = node;
        out.state = ctx.state;
      } catch (e) {
        out.error = String(e);
      }
    };
    const b = document.createElement('button');
    b.id = 'audit-run';
    b.textContent = 'run';
    b.style.cssText = 'position:fixed;top:0;left:0;z-index:99999;width:80px;height:80px';
    b.onclick = () => void w.__run();
    document.body.append(b);
  }, `/assets/${file}`);
  await page.locator('#audit-run').click();
  await page.waitForTimeout(15_000);
  await page.evaluate(() => (window as unknown as { __node?: AudioWorkletNode }).__node?.port.postMessage({ type: 'stats' }));
  await page.waitForTimeout(500);
  const out = await page.evaluate(() => (window as unknown as { __out: Record<string, unknown> }).__out);
  console.log(`${browserName}: ${JSON.stringify(out)}`);
  expect(out.error).toBe('');
  expect(out.batches as number).toBeGreaterThan(100);
  expect((out.signals as number[]).some((hz) => Math.abs(hz - 650) < 15)).toBe(true);
  expect(out.keys as number).toBeGreaterThan(20);
});
