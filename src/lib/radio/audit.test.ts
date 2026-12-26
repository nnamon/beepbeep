// Audit of the Radio detector (detector.ts) on real-input conditions the
// generated scenarios don't cover. Each test states what the screen should
// do; they fail on the code as audited (0.4.0).
import { describe, expect, it } from 'vitest';
import { renderBand, type Band } from './band';
import { scoreBand } from './score';
import { SCENARIOS } from './scenarios';
import { RadioDetector } from './detector';
import { RadioRunner } from './batch';
import { SignalJoin } from './join';
import { BLOCK, listenPlain, reseeded } from './listen';

const FS = 48000;
const SSB: [number, number] = [300, 2700];

/** A detector whose broadband record covers the whole buffered audio a new channel hears again (7 s instead of 0.5 s). */
function longBroadband(d: RadioDetector): RadioDetector {
  const n = Math.ceil(7 / 0.004);
  (d as unknown as { bT: Float64Array }).bT = new Float64Array(n).fill(-Infinity);
  (d as unknown as { bPow: Float64Array }).bPow = new Float64Array(n).fill(1);
  return d;
}

/** The app's pipeline (listenApp in listen.ts) with the detector given. */
function app(samples: Float32Array, patch: (d: RadioDetector) => void = () => undefined) {
  const runner = new RadioRunner(FS);
  patch(runner.detector);
  let at = 0;
  const join = new SignalJoin({ onDit: (ch, dit) => runner.command({ type: 'dit', ch, dit }), clock: () => at, channel: { inPlace: true } });
  for (let i = 0; i < samples.length; i += BLOCK) {
    const b = runner.process(samples.subarray(i, Math.min(samples.length, i + BLOCK)));
    if (!b) continue;
    at = b.time * 1000;
    join.feed(b.events, b.time, b.lag, at);
  }
  join.stop();
  return join.list();
}

describe('audit: static in the audio a new channel hears again', () => {
  // A station starts calling after 5 seconds of static crashes (the heavy QRN
  // scenario's static, 2 a second). Its channel opens about a second in and
  // hears the last 6 seconds again, but the broadband measure that tells a
  // crash from a mark (bT/bPow) keeps only 0.5 s: in the replayed audio
  // `broadband()` finds no frames and returns 0, so the crashes come out as
  // marks ahead of the station's first, in the burst passed on with the
  // channel's first 'signal'.
  const bands = Array.from({ length: 10 }, (_, i): Band => ({
    stations: [{ name: 'A', pitch: 660, wpm: 18, sends: [{ text: 'CQ CQ DE VU2PTK K', at: 5 }] }],
    noise: { snrDb: 15 },
    qrn: { ratePerSec: 2, db: 12 },
    passband: SSB,
    seed: i + 1,
  }));

  it('passes on no static crash as a mark before the station sends, and reads its call', () => {
    let early = 0;
    let errors = 0;
    let length = 0;
    let earlyLong = 0;
    let errorsLong = 0;
    for (const band of bands) {
      const b = renderBand(band, FS);
      const first = b.truth[0].marks[0].start;
      for (const long of [false, true]) {
        const heard = listenPlain(b.samples, FS, long ? longBroadband(new RadioDetector(FS)) : new RadioDetector(FS));
        const c = heard.channels.find((x) => Math.abs(x.hz - 660) < 30);
        const pre = c ? c.marks.filter((m) => m.end < first - 0.02).length : 0;
        const s = scoreBand(b.truth, heard.channels.map((x) => ({ pitch: x.hz, text: x.settled })));
        if (long) {
          earlyLong += pre;
          errorsLong += s.errors;
        } else {
          early += pre;
          errors += s.errors;
          length += s.length;
        }
      }
    }
    console.log(`Static before the first mark, 10 seeds: ${early} marks passed on before the station's first (${errors} edits in ${length}); with the broadband record covering the replay: ${earlyLong} (${errorsLong} edits)`);
    // As audited: 99 marks before the first, 192 edits in 170 (113%); with 7 s of broadband record: 3 and 24.
    expect(early).toBeLessThanOrEqual(5);
    expect(errors / length).toBeLessThan(0.2);
  }, 300_000);

  it('the app pipeline reads the heavy QRN scenario on held-out seed 1 as well as with the broadband record covering the replay', () => {
    const sc = SCENARIOS.find((s) => s.name === 'heavy QRN')!;
    const b = renderBand(reseeded(sc.band, 1), FS);
    const cer = (signals: ReturnType<typeof app>) => scoreBand(b.truth, signals.map((s) => ({ pitch: s.pitch, text: s.text + s.pending }))).stations[0].cer;
    const now = cer(app(b.samples));
    const long = cer(app(b.samples, longBroadband));
    console.log(`heavy QRN, RADIO_SEED=1, app pipeline: CER ${(now * 100).toFixed(1)}% as audited, ${(long * 100).toFixed(1)}% with the broadband record covering the replay`);
    expect(now).toBeLessThanOrEqual(long + 0.02);
  }, 300_000);
});

describe('audit: talking in the audio a new channel hears again', () => {
  // The voice nearby scenario's voice (3 dB) for 15 seconds, then a station at 700 Hz. A new channel hears
  // buffered audio again, and 0.5.0 passed the talking at its pitch on as marks ahead of the call (T T E, ...).
  // Measured in 0.5.0: 32 such marks over these 12 clips, and 97% of clip 23's characters wrong.
  // The average error over many clips does not show this (0.5.0 passes a check on it), so it is not used.
  const AT = 15;
  const listenTo = (seed: number) => {
    const band: Band = { stations: [{ name: 'A', pitch: 700, wpm: 20, sends: [{ text: 'EI7HDK DE CT1EHK = R TNX SEAN K', at: AT }] }], seconds: AT + 22, noise: { snrDb: 18 }, voice: { db: 3 }, passband: SSB, seed };
    const b = renderBand(band, FS);
    const heard = listenPlain(b.samples, FS);
    const early = heard.channels.filter((c) => Math.abs(c.hz - 700) < 30).flatMap((c) => c.marks).filter((m) => m.start < AT - 0.05).length;
    return { early, cer: scoreBand(b.truth, heard.channels.map((x) => ({ pitch: x.hz, text: x.settled }))).stations[0].cer };
  };

  it('talking before a station starts is hardly ever passed on as its marks', () => {
    const clips = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].map(listenTo);
    const early = clips.reduce((n, c) => n + c.early, 0);
    console.log(`talking passed on as marks: ${early} over ${clips.length} clips; clip 23 ${(clips[10].cer * 100).toFixed(1)}% wrong`);
    expect(early).toBeLessThanOrEqual(clips.length);
    expect(clips[10].cer).toBeLessThan(0.5);
  }, 120_000);
});

describe('audit: one station, one signal', () => {
  const station = (levelDb = 0): Band => ({
    stations: [{ name: 'A', pitch: 600, wpm: 20, levelDb, sends: [{ text: 'CQ CQ DE 9V1NE 9V1NE K', at: 1 }, { text: 'TEST DE 9V1NE K', at: 18 }] }],
    noise: { snrDb: 35 },
    passband: SSB,
    seed: 3,
  });

  it('a strong station with a second harmonic 30 dB down (a phone near a small speaker) is one signal', () => {
    // y = x + a x^2: a second harmonic 30 dB under the tone. The leak check only
    // looks within 300 Hz (leakTuning.hz), so the harmonic at 1200 Hz, keyed with
    // the station mark for mark, is passed on as a station of its own.
    const b = renderBand(station(10), FS);
    const A = 0.03 * Math.pow(10, 10 / 20);
    const a = (2 * Math.pow(10, -30 / 20)) / A;
    const heard = listenPlain(b.samples.map((x) => x + a * x * x), FS);
    const read = heard.channels.map((c) => `${c.hz.toFixed(0)} Hz: ${c.settled}`);
    console.log(`second harmonic -30 dB: ${read.join(' | ')}`);
    expect(read).toHaveLength(1);
  });

  it('a clipped input (radio audio into a line input, volume too high) is one signal', () => {
    // Clipped 100 times over: the third harmonic at 1800 Hz becomes a signal with the same text.
    const b = renderBand(station(), FS);
    const heard = listenPlain(b.samples.map((x) => Math.max(-1, Math.min(1, 100 * x))), FS);
    const read = heard.channels.map((c) => `${c.hz.toFixed(0)} Hz: ${c.settled}`);
    console.log(`clipped: ${read.join(' | ')}`);
    expect(read).toHaveLength(1);
  });
});

describe('audit: steady tones and the new-channel slots', () => {
  it('eight weak steady tones (birdies) do not hold a new station back', () => {
    // Each tone sits about 10 dB over the noise in its bin, where it stands out
    // in some frames and not others, so it collects onsets and gets a channel
    // that is dropped unheard 8 s later, 4 s cooldown, again. With 6 or more,
    // they fill lifeTuning.maxTentative and a real station waits.
    const band: Band = { stations: [{ name: 'A', pitch: 1500, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 30 }] }], seconds: 42, noise: { snrDb: 15 }, passband: SSB, seed: 4 };
    const b = renderBand(band, FS);
    const s = b.samples.slice();
    const pitches = [450, 620, 830, 1040, 1270, 1730, 2050, 2380];
    for (let i = 0; i < s.length; i++) for (const p of pitches) s[i] += 0.003 * Math.sin((2 * Math.PI * p * i) / FS + p);
    let opened = 0;
    const heard = listenPlain(s, FS, new RadioDetector(FS, { onChannel: (c) => c.what === 'open' && opened++ }));
    const c = heard.channels.find((x) => Math.abs(x.hz - 1500) < 30)!;
    const after = heard.liveAt.get(c.ch)! - b.truth[0].marks[0].start;
    console.log(`8 birdies: ${opened} channels opened; the station passed on ${after.toFixed(2)} s after its first mark (1.31 s without the tones); read "${c.settled}"`);
    expect(after).toBeLessThan(2);
    expect(c.settled).toBe('CQ CQ DE 9V1NE K');
  }, 120_000);
});
