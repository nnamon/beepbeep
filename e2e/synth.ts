// Audit helper: a microphone made in the page. getUserMedia returns the audio
// of stations keyed by Web Audio on a schedule (pitch, speed, text, when they
// start and stop), mixed with a little noise, so a test can say exactly which
// station sends when. More stations can be added while it runs. Works in
// Chromium and WebKit (no fake-device flags needed).
import type { Page } from '@playwright/test';
import { patternOf } from '../src/lib/morse/code';

export interface Station {
  pitch: number;
  wpm: number;
  text: string;
  /** Seconds after the microphone first opens (or after `addStations`). */
  from: number;
  until: number;
  /** Seconds of silence between repeats of the text. */
  gap?: number;
  amp?: number;
}

export async function synthMic(page: Page, stations: Station[], noise = 0.008) {
  const code: Record<string, string> = {};
  for (const t of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/?'.split('')) code[t] = patternOf(t)!;
  await page.addInitScript(
    ({ code, stations, noise }) => {
      type St = { pitch: number; wpm: number; text: string; from: number; until: number; gap?: number; amp?: number };
      const w = window as unknown as Record<string, unknown>;
      let ctx: AudioContext | null = null;
      let master: GainNode | null = null;
      const schedule = (st: St, base: number) => {
        const c = ctx!;
        const osc = c.createOscillator();
        osc.frequency.value = st.pitch;
        const g = c.createGain();
        g.gain.value = 0;
        osc.connect(g).connect(master!);
        osc.start();
        const dit = 1.2 / st.wpm;
        const amp = st.amp ?? 0.15;
        // Raised-cosine edges of 5 ms, as a transmitter shapes its keying.
        const ramp = 0.005;
        const up = new Float32Array(32).map((_, i) => (amp * (1 - Math.cos((Math.PI * i) / 31))) / 2);
        const down = up.slice().reverse();
        let t = base + st.from;
        const end = base + st.until;
        while (t < end) {
          for (const ch of st.text) {
            if (t >= end) break;
            if (ch === ' ') {
              t += dit * 4;
              continue;
            }
            const p = code[ch];
            if (!p) continue;
            for (const el of p) {
              const len = el === '.' ? dit : 3 * dit;
              g.gain.setValueCurveAtTime(up, t, ramp);
              g.gain.setValueCurveAtTime(down, t + len - ramp, ramp);
              t += len + dit;
            }
            t += 2 * dit;
          }
          t += st.gap ?? 1;
        }
      };
      w.__synthAdd = (list: St[]) => {
        if (ctx) for (const st of list) schedule(st, ctx.currentTime);
      };
      // Made in the first tap or key press, so WebKit lets it play (getUserMedia comes after several awaits).
      const make = () => {
        if (ctx) return;
        ctx = new AudioContext({ sampleRate: 48000 });
        w.__synthCtx = ctx;
        ctx.resume().catch(() => undefined);
      };
      for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(type, make, true);
      const gum = async () => {
        if (!master) {
          make();
          const c = ctx!;
          w.__synthCtx = c;
          master = c.createGain();
          const buf = c.createBuffer(1, 48000 * 3, 48000);
          const d = buf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * noise;
          const src = c.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          src.connect(master);
          src.start();
          if (c.state !== 'running') await c.resume().catch(() => undefined);
          for (const st of stations) schedule(st, c.currentTime);
        }
        const dest = ctx!.createMediaStreamDestination();
        master!.connect(dest);
        ((w.__streams as MediaStream[] | undefined) ?? (w.__streams = [] as MediaStream[]) as MediaStream[]).push(dest.stream);
        w.__gumCalls = ((w.__gumCalls as number) ?? 0) + 1;
        return dest.stream;
      };
      // On the prototype too: in WebKit an assignment on the instance did not always hold.
      if (typeof MediaDevices !== 'undefined') {
        Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { configurable: true, writable: true, value: gum });
      }
      if (navigator.mediaDevices) {
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, writable: true, value: gum });
      } else {
        Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: gum, enumerateDevices: async () => [] } });
      }
    },
    { code, stations, noise },
  );
}

/** Adds stations to the running synthetic microphone, timed from now. */
export const addStations = (page: Page, list: Station[]) => page.evaluate((list) => (window as unknown as { __synthAdd: (l: unknown) => void }).__synthAdd(list), list);
