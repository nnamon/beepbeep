// Audit probes (exploratory; AUDIT_PROBES=1 runs them): real-input conditions the generated scenarios
// don't cover. Prints what happened; the confirmed findings are asserted in
// audit.test.ts.
import { describe, it } from 'vitest';
import { renderBand, type Band } from './band';
import { scoreBand } from './score';
import { RadioDetector, type RadioEvent } from './detector';
import { listenApp, listenPlain } from './listen';
import { gaussian, mulberry32 } from '../util/random';

const FS = 48000;
const SSB: [number, number] = [300, 2700];

function summary(name: string, band: ReturnType<typeof renderBand>, samples = band.samples, fs = FS, det?: RadioDetector) {
  const opened: { ch: number; hz: number; t: number; what: string }[] = [];
  const d = det ?? new RadioDetector(fs, { onChannel: (c) => opened.push(c) });
  const heard = listenPlain(samples, fs, d);
  const score = scoreBand(band.truth, heard.channels.map((c) => ({ pitch: c.hz, text: c.settled })));
  const lags = [...heard.lags].sort((a, b) => a - b);
  console.log(
    `${name}: ${heard.channels.length} signals; ` +
      heard.channels.map((c) => `@${c.hz.toFixed(0)} "${c.settled}"`).join(' | ') +
      `\n  cer ${score.stations.map((s) => `${s.name} ${(s.cer * 100).toFixed(1)}%`).join(', ')}; false chars ${score.falseChars}; ` +
      `opened ${opened.filter((o) => o.what === 'open').length}, unheard ${opened.filter((o) => o.what === 'unheard').length}; ` +
      `max lag ${lags.length ? lags[lags.length - 1].toFixed(3) : 'none'} (det.lag ${d.lag.toFixed(3)})`,
  );
  return { heard, score, opened };
}

describe.skipIf(!process.env.AUDIT_PROBES)('audit probes', () => {
  it('harmonic distortion: second harmonic at -20/-30 dB', () => {
    for (const h of [-20, -30, -40]) {
      const band: Band = { stations: [{ name: 'A', pitch: 600, wpm: 20, levelDb: 10, sends: [{ text: 'CQ CQ DE 9V1NE 9V1NE K', at: 1 }, { text: 'TEST DE 9V1NE K', at: 18 }] }], noise: { snrDb: 35 }, passband: SSB, seed: 3 };
      const b = renderBand(band, FS);
      // y = x + a x^2 makes a second harmonic of relative amplitude a*A/2.
      const A = 0.03 * Math.pow(10, 10 / 20);
      const a = (2 * Math.pow(10, h / 20)) / A;
      const s = b.samples.map((x) => x + a * x * x);
      summary(`2nd harmonic ${h} dB`, b, s);
    }
  });

  it('hard clipping', () => {
    for (const gain of [1, 30, 100]) {
      const band: Band = { stations: [{ name: 'A', pitch: 600, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE 9V1NE K', at: 1 }, { text: 'TEST DE 9V1NE K', at: 18 }] }], noise: { snrDb: 30 }, passband: SSB, seed: 3 };
      const b = renderBand(band, FS);
      const s = b.samples.map((x) => Math.max(-1, Math.min(1, x * gain)));
      summary(`clip x${gain}`, b, s);
    }
  });

  it('borderline steady carriers', () => {
    for (const amp of [0.0004, 0.0007, 0.001, 0.0015, 0.002, 0.003]) {
      const band: Band = { stations: [{ name: 'A', pitch: 1500, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 30 }] }], seconds: 40, noise: { snrDb: 15 }, passband: SSB, seed: 4 };
      const b = renderBand(band, FS);
      const s = b.samples.slice();
      const pitches = [450, 620, 830, 1040, 1270, 1730, 2050, 2380];
      for (let i = 0; i < s.length; i++) for (const p of pitches) s[i] += amp * Math.sin((2 * Math.PI * p * i) / FS + p);
      const r = summary(`8 carriers amp ${amp}`, b, s);
      const opens = r.opened.filter((o) => o.what === 'open');
      console.log(`  opens at ${[...new Set(opens.map((o) => Math.round(o.hz)))].join(',')}; station live at ${r.heard.liveAt.get(r.heard.channels.find((c) => Math.abs(c.hz - 1500) < 30)?.ch ?? -1)}`);
    }
  });

  it('mains buzz: 50 Hz and its harmonics', () => {
    for (const amp of [0.0005, 0.001, 0.002, 0.005]) {
      const band: Band = { stations: [{ name: 'A', pitch: 725, wpm: 18, sends: [{ text: 'CQ CQ DE JA1QRT K', at: 20 }] }], seconds: 36, noise: { snrDb: 15 }, passband: SSB, seed: 5 };
      const b = renderBand(band, FS);
      const s = b.samples.slice();
      const rng = mulberry32(9);
      const ph = Array.from({ length: 60 }, () => 2 * Math.PI * rng());
      for (let i = 0; i < s.length; i++) {
        let v = 0;
        for (let k = 1; k <= 60; k++) v += Math.sin((2 * Math.PI * 50 * k * i) / FS + ph[k - 1]) / Math.sqrt(k);
        s[i] += amp * v;
      }
      summary(`buzz ${amp}`, b, s);
    }
  });

  it('DC offset', () => {
    const band: Band = { stations: [{ name: 'A', pitch: 600, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 1 }] }], noise: { snrDb: 15 }, passband: SSB, seed: 3 };
    const b = renderBand(band, FS);
    for (const dc of [0.05, 0.3]) summary(`dc ${dc}`, b, b.samples.map((x) => x + dc));
  });

  it('AGC pumping: noise rises between overs', () => {
    const band: Band = {
      stations: [{ name: 'A', pitch: 650, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 1 }, { text: 'R TNX UR 599 K', at: 13 }, { text: 'NAME AMON K', at: 23.5 }, { text: 'TU 73 SK', at: 31 }] }],
      noise: { snrDb: 35 },
      passband: SSB,
      seed: 7,
    };
    const b = renderBand(band, FS);
    summary('no agc', b);
    for (const riseDb of [10, 20]) {
      // Extra noise: up `riseDb` once the station has been silent 0.5 s (rising over 1 s), down at once on its next mark.
      const marks = b.truth[0].marks;
      const s = b.samples.slice();
      const rng = mulberry32(11);
      const sigma = (0.03 / Math.SQRT2) * Math.pow(10, -35 / 20) * Math.sqrt(FS / 1000) * Math.pow(10, riseDb / 20);
      let j = 0;
      for (let i = 0; i < s.length; i++) {
        const t = i / FS;
        while (j < marks.length && marks[j].end < t) j++;
        const lastEnd = j > 0 ? marks[j - 1].end : -10;
        const inMark = j < marks.length && marks[j].start <= t;
        const quiet = inMark ? 0 : t - lastEnd;
        const g = Math.min(1, Math.max(0, (quiet - 0.5) / 1));
        s[i] += g * sigma * gaussian(rng);
      }
      summary(`agc +${riseDb} dB`, b, s);
    }
  });

  it('slow stations: lag', () => {
    for (const wpm of [5, 6, 8]) {
      const band: Band = { stations: [{ name: 'A', pitch: 600, wpm, keying: 'straight', sends: [{ text: 'CQ CQ DE G4ABC K', at: 1 }] }], noise: { snrDb: 12 }, passband: SSB, seed: 3 };
      const b = renderBand(band, FS);
      summary(`straight ${wpm} wpm`, b);
      const app = listenApp(b.samples, FS);
      const sc = scoreBand(b.truth, app.signals.map((x) => ({ pitch: x.pitch, text: x.text + x.pending })));
      console.log(`  app: late ${app.counts.late}, withdrawn ${app.counts.withdrawn}, cer ${(sc.stations[0].cer * 100).toFixed(1)}% "${app.signals.map((x) => x.text + x.pending).join(' | ')}"`);
    }
  });

  it('sample rates', () => {
    const band: Band = {
      stations: [
        { name: 'A', pitch: 640, wpm: 22, sends: [{ text: 'CQ CQ DE ZL1RTE K', at: 0.5 }] },
        { name: 'B', pitch: 820, wpm: 18, levelDb: -6, sends: [{ text: 'TNX FER CALL 73', at: 1 }] },
        { name: 'C', pitch: 2850, wpm: 20, levelDb: -3, sends: [{ text: 'VK2BHF DE PY2WQS', at: 1.5 }] },
      ],
      noise: { snrDb: 12 },
      seed: 8,
    };
    for (const fs of [8000, 11025, 16000, 22050, 24000, 32000, 44100, 48000, 88200, 96000]) {
      const b = renderBand(band, fs);
      summary(`fs ${fs}`, b, b.samples, fs);
    }
  });

  it('input lost mid-mark, then back', () => {
    const band: Band = { stations: [{ name: 'A', pitch: 650, wpm: 20, sends: [{ text: 'TTTTT', at: 1 }, { text: 'CQ CQ DE 9V1NE K', at: 12 }] }], noise: { snrDb: 20 }, passband: SSB, seed: 12 };
    const b = renderBand(band, FS);
    const m = b.truth[0].marks[3];
    const cut = (m.start + m.end) / 2;
    const s = b.samples.slice();
    for (let i = Math.round(cut * FS); i < (cut + 5) * FS; i++) s[i] = 0;
    const r = summary('zeros mid-dah', b, s);
    console.log(`  events: ${r.heard.events.filter((e) => e.type !== 'key').map((e) => `${e.type}@${e.t.toFixed(2)}`).join(' ')}`);
  });

  it('long-running: an hour of a station every minute', () => {
    const band: Band = { stations: [{ name: 'A', pitch: 650, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 1 }] }], seconds: 60, noise: { snrDb: 15 }, passband: SSB, seed: 12 };
    const b = renderBand(band, FS);
    const det = new RadioDetector(FS);
    const events: RadioEvent[] = [];
    let maxChannels = 0;
    for (let rep = 0; rep < 60; rep++) {
      for (let i = 0; i < b.samples.length; i += 128) events.push(...det.process(b.samples.subarray(i, i + 128)));
      maxChannels = Math.max(maxChannels, (det as unknown as { channels: unknown[] }).channels.length);
    }
    const sig = events.filter((e) => e.type === 'signal');
    const gone = events.filter((e) => e.type === 'gone');
    const ids = new Set(events.map((e) => e.ch));
    const goneAt = new Map<number, number>();
    let after = 0;
    events.forEach((e, i) => {
      if (goneAt.has(e.ch)) after++;
      if (e.type === 'gone') goneAt.set(e.ch, i);
    });
    console.log(`hour: events after their channel's gone: ${after}`);
    console.log(`hour: ${events.length} events, channel ids ${[...ids].join(',')}, signals ${sig.length}, gone ${gone.length}, most channels ${maxChannels}, time ${det.time}`);
  }, 600_000);
});

describe.skipIf(!process.env.AUDIT_PROBES)('audit probes 3', () => {
  it('carriers sweep', () => {
    for (const n of [1, 3, 8]) {
      for (const amp of [0.0025, 0.003, 0.004, 0.005, 0.007]) {
        const band: Band = { stations: [{ name: 'A', pitch: 1500, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 30 }] }], seconds: 42, noise: { snrDb: 15 }, passband: SSB, seed: 4 };
        const b = renderBand(band, FS);
        const s = b.samples.slice();
        const pitches = [450, 620, 830, 1040, 1270, 1730, 2050, 2380].slice(0, n);
        for (let i = 0; i < s.length; i++) for (const p of pitches) s[i] += amp * Math.sin((2 * Math.PI * p * i) / FS + p);
        const r = summary(`${n} carriers amp ${amp}`, b, s);
        const c = r.heard.channels.find((x) => Math.abs(x.hz - 1500) < 30);
        console.log(`  station live ${c ? (r.heard.liveAt.get(c.ch)! - b.truth[0].marks[0].start).toFixed(2) : 'never'} s after its first mark`);
      }
    }
  }, 300_000);

  it('step rule after a long burst, weaker station', () => {
    for (const disable of [false, true]) {
      for (const burst of [0.8, 2, 4]) {
        const band: Band = { stations: [{ name: 'A', pitch: 700, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 1 }, { text: 'PARIS PARIS PARIS', at: 16 }] }], noise: { snrDb: 8 }, passband: SSB, seed: 21 };
        const b = renderBand(band, FS);
        const s = b.samples.slice();
        const rng = mulberry32(5);
        const t0 = b.truth[0].sends[1].start - 0.3 - burst;
        const sigma = (0.03 / Math.SQRT2) * Math.pow(10, -8 / 20) * Math.sqrt(FS / 1000) * 10;
        for (let i = Math.round(t0 * FS); i < (t0 + burst) * FS; i++) s[i] += sigma * gaussian(rng);
        const d = new RadioDetector(FS);
        if (disable) (d as unknown as { levelStep: () => void }).levelStep = () => undefined;
        summary(`${disable ? 'no step' : 'step   '} burst ${burst} s`, b, s, FS, d);
      }
    }
  });
});

describe.skipIf(!process.env.AUDIT_PROBES)('audit probes 2', () => {
  it('replayed audio has no broadband measure: static before the first mark', () => {
    const rows: string[] = [];
    const early = [0, 0];
    const errs = [0, 0];
    let len = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const band: Band = { stations: [{ name: 'A', pitch: 660, wpm: 18, sends: [{ text: 'CQ CQ DE VU2PTK K', at: 5 }] }], noise: { snrDb: 15 }, qrn: { ratePerSec: 2, db: 12 }, passband: SSB, seed };
      const b = renderBand(band, FS);
      const first = b.truth[0].marks[0].start;
      const out: string[] = [];
      [false, true].forEach((longer, v) => {
        const d = new RadioDetector(FS);
        if (longer) {
          const n = Math.ceil(7 / 0.004);
          (d as unknown as { bT: Float64Array }).bT = new Float64Array(n).fill(-Infinity);
          (d as unknown as { bPow: Float64Array }).bPow = new Float64Array(n).fill(1);
        }
        const heard = listenPlain(b.samples, FS, d);
        const c = heard.channels.find((x) => Math.abs(x.hz - 660) < 30);
        const pre = c ? c.marks.filter((m) => m.end < first - 0.02).length : 0;
        const sc = scoreBand(b.truth, heard.channels.map((x) => ({ pitch: x.hz, text: x.settled })));
        early[v] += pre;
        errs[v] += sc.errors;
        if (!v) len += sc.length;
        out.push(`${longer ? 'long' : 'app '}: ${pre} marks before the first, ${sc.errors} edits "${c?.settled ?? ''}"`);
      });
      rows.push(`seed ${seed}: ${out.join(' || ')}`);
    }
    console.log(rows.join('\n') + `\nmarks before the station: app ${early[0]}, 7 s broadband ${early[1]}; edits ${errs[0]} vs ${errs[1]} of ${len}`);
  }, 300_000);

  it('a long broadband burst (SSB splatter, a QRM sweep) over 1 s: the level-step rule', () => {
    for (const burst of [0.8, 1.5, 3]) {
      const band: Band = { stations: [{ name: 'A', pitch: 700, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 1 }, { text: 'PARIS PARIS PARIS', at: 16 }] }], noise: { snrDb: 20 }, passband: SSB, seed: 21 };
      const b = renderBand(band, FS);
      const s = b.samples.slice();
      // A burst of noise 20 dB over the band noise, ending 0.3 s before the second send's start.
      const rng = mulberry32(5);
      const t0 = b.truth[0].sends[1].start - 0.3 - burst;
      const sigma = (0.03 / Math.SQRT2) * Math.pow(10, -20 / 20) * Math.sqrt(FS / 1000) * 10;
      for (let i = Math.round(t0 * FS); i < (t0 + burst) * FS; i++) s[i] += sigma * gaussian(rng);
      const steps: number[] = [];
      const d = new RadioDetector(FS);
      const orig = (d as unknown as { levelStep: (db: number, from: number) => void }).levelStep.bind(d);
      (d as unknown as { levelStep: (db: number, from: number) => void }).levelStep = (db, from) => {
        steps.push(db);
        orig(db, from);
      };
      summary(`burst ${burst} s before send 2`, b, s, FS, d);
      console.log(`  level steps: ${steps.map((x) => x.toFixed(1)).join(', ')}`);
    }
  });
});

describe.skipIf(!process.env.AUDIT_PROBES)('audit probes 5', () => {
  it('loud voice, no station', () => {
    for (const db of [3, 10, 20, 30]) {
      for (const seed of [26, 27, 28]) {
        const b = renderBand({ stations: [], seconds: 30, noise: { snrDb: 18 }, voice: { db }, passband: SSB, seed }, FS);
        const opened: string[] = [];
        const heard = listenPlain(b.samples, FS, new RadioDetector(FS, { onChannel: (c) => opened.push(c.what) }));
        console.log(`voice +${db} dB seed ${seed}: ${heard.channels.length} signals "${heard.channels.map((c) => `${c.hz.toFixed(0)}: ${c.settled}`).join(' | ')}"; opened ${opened.filter((x) => x === 'open').length}`);
      }
    }
  }, 300_000);

  it('voice fills the new-channel slots: a station that starts while someone talks', () => {
    for (const db of [-10, -3, 3, 10]) {
      for (const at of [0.6, 15]) {
        const band: Band = { stations: [{ name: 'A', pitch: 700, wpm: 20, sends: [{ text: 'EI7HDK DE CT1EHK = R TNX SEAN K', at }] }], seconds: at + 22, noise: { snrDb: 18 }, voice: { db }, passband: SSB, seed: 23 };
        const b = renderBand(band, FS);
        for (const long of [false, true]) {
          const opened: { what: string; t: number; hz: number }[] = [];
          const d = new RadioDetector(FS, { onChannel: (c) => opened.push(c) });
          if (long) {
            const n = Math.ceil(7 / 0.004);
            (d as unknown as { bT: Float64Array }).bT = new Float64Array(n).fill(-Infinity);
            (d as unknown as { bPow: Float64Array }).bPow = new Float64Array(n).fill(1);
          }
          const heard = listenPlain(b.samples, FS, d);
          const c = heard.channels.find((x) => Math.abs(x.hz - 700) < 30);
          const sc = scoreBand(b.truth, heard.channels.map((x) => ({ pitch: x.hz, text: x.settled })));
          const before = opened.filter((o) => o.what === 'open' && o.t < b.truth[0].marks[0].start).length;
          console.log(`VOICE ${db} dB, station at ${at}${long ? ', 7 s broadband' : ''}: tentative opened before it ${before}; live ${c ? (heard.liveAt.get(c.ch)! - b.truth[0].marks[0].start).toFixed(2) : 'never'} s after its first mark; cer ${(sc.stations[0].cer * 100).toFixed(1)}% "${c?.settled ?? ''}"`);
        }
      }
    }
  }, 300_000);

  it('voice: is it the replay? history 6 s vs 2 s', async () => {
    const { lifeTuning } = await import('./detector');
    for (const history of [6, 2]) {
      for (const at of [0.6, 15]) {
        const was = lifeTuning.history;
        lifeTuning.history = history;
        try {
          const band: Band = { stations: [{ name: 'A', pitch: 700, wpm: 20, sends: [{ text: 'EI7HDK DE CT1EHK = R TNX SEAN K', at }] }], seconds: at + 22, noise: { snrDb: 18 }, voice: { db: 3 }, passband: SSB, seed: 23 };
          const b = renderBand(band, FS);
          const heard = listenPlain(b.samples, FS);
          const sc = scoreBand(b.truth, heard.channels.map((x) => ({ pitch: x.hz, text: x.settled })));
          console.log(`HIST ${history} s, station at ${at}: cer ${(sc.stations[0].cer * 100).toFixed(1)}% "${heard.channels.map((c) => c.settled).join(' | ')}"`);
        } finally {
          lifeTuning.history = was;
        }
      }
    }
  }, 300_000);

  it('aliasing: hiss above 4 kHz (a fan in the room) folded into the band', async () => {
    const { HighPass } = await import('../dsp/biquad');
    for (const fs of [48000, 44100]) {
      for (const hissDb of [-100, 10, 20, 30]) {
        const band: Band = { stations: [{ name: 'A', pitch: 700, wpm: 20, sends: [{ text: 'EI7HDK DE CT1EHK = R TNX SEAN K', at: 1 }] }], noise: { snrDb: 8 }, passband: SSB, seed: 40 };
        const b = renderBand(band, fs);
        const s = b.samples.slice();
        const rng = mulberry32(3);
        const hp = [new HighPass(fs, 4400, 0.5412), new HighPass(fs, 4400, 1.3066), new HighPass(fs, 4400, 0.5412), new HighPass(fs, 4400, 1.3066)];
        // Band noise sigma (as band.ts sets it), and hiss `hissDb` over it per Hz.
        const sigma = Math.sqrt((((0.03 * 0.03) / 2 / Math.pow(10, 8 / 10)) * fs) / (2 * 500)) * Math.pow(10, hissDb / 20);
        for (let i = 0; i < s.length; i++) s[i] += hp[3].step(hp[2].step(hp[1].step(hp[0].step(sigma * gaussian(rng)))));
        const heard = listenPlain(s, fs);
        const sc = scoreBand(b.truth, heard.channels.map((x) => ({ pitch: x.hz, text: x.settled })));
        console.log(`ALIAS fs ${fs}, hiss above 4.4 kHz +${hissDb} dB: cer ${(sc.stations[0].cer * 100).toFixed(1)}%, false ${sc.falseChars} "${heard.channels.map((c) => c.settled).join(' | ')}"`);
      }
    }
  }, 300_000);

  it('two stations at the same pitch at once', () => {
    for (const df of [0, 5, 15]) {
      const band: Band = {
        stations: [
          { name: 'A', pitch: 700, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 1 }] },
          { name: 'B', pitch: 700 + df, wpm: 16, levelDb: -3, sends: [{ text: 'VK2BHF DE JA1QRT K', at: 2 }] },
        ],
        noise: { snrDb: 20 },
        passband: SSB,
        seed: 41,
      };
      const b = renderBand(band, FS);
      summary(`SAME pitch +${df} Hz`, b);
      const a = listenApp(b.samples, FS);
      console.log(`SAME app: late ${a.counts.late}, withdrawn ${a.counts.withdrawn}, marks ${a.counts.marks}`);
    }
  });

  it('ten stations at once (maxChannels 8)', () => {
    const pitches = [400, 520, 640, 760, 880, 1000, 1120, 1240, 1360, 1480];
    const band: Band = {
      stations: pitches.map((p, i) => ({ name: `S${i}`, pitch: p, wpm: 18 + i, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 0.5 + i * 0.3 }, { text: 'TEST TEST K', at: 20 + i * 0.2 }] })),
      noise: { snrDb: 20 },
      passband: SSB,
      seed: 31,
    };
    const b = renderBand(band, FS);
    summary('ten stations', b);
  }, 120_000);
});

describe.skipIf(!process.env.AUDIT_PROBES)('audit probes 6', () => {
  it('memory held by one detector after listening to three stations', () => {
    const band: Band = {
      stations: [
        { name: 'A', pitch: 600, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 1 }] },
        { name: 'B', pitch: 780, wpm: 24, sends: [{ text: 'VK2BHF DE G4ABC K', at: 1.8 }] },
        { name: 'C', pitch: 500, wpm: 18, sends: [{ text: 'CQ CQ DE JA1XYZ K', at: 2.6 }] },
      ],
      noise: { snrDb: 20 },
      passband: SSB,
      seed: 5,
    };
    const b = renderBand(band, FS);
    const gc = (globalThis as { gc?: () => void }).gc;
    gc?.();
    const before = process.memoryUsage();
    const keep: RadioDetector[] = [];
    for (let k = 0; k < 10; k++) {
      const d = new RadioDetector(FS);
      for (let i = 0; i < b.samples.length; i += 128) d.process(b.samples.subarray(i, i + 128));
      keep.push(d);
    }
    gc?.();
    const after = process.memoryUsage();
    const per = (x: number) => (x / 10 / 1024).toFixed(0);
    console.log(`MEM per detector: heap ${per(after.heapUsed - before.heapUsed)} KB, array buffers ${per(after.arrayBuffers - before.arrayBuffers)} KB (gc ${!!gc}); ${keep.length} kept`);
  });
});

describe.skipIf(!process.env.AUDIT_PROBES)('audit probes 4', () => {
  it('worst call time, cold and warm', () => {
    const band: Band = {
      stations: [
        { name: 'A', pitch: 600, wpm: 20, sends: [{ text: 'CQ CQ DE 9V1NE K', at: 1 }] },
        { name: 'B', pitch: 780, wpm: 24, sends: [{ text: 'VK2BHF DE G4ABC K', at: 1.8 }] },
        { name: 'C', pitch: 500, wpm: 18, sends: [{ text: 'CQ CQ DE JA1XYZ K', at: 2.6 }] },
      ],
      noise: { snrDb: 20 },
      passband: SSB,
      seed: 5,
    };
    const b = renderBand(band, FS);
    for (const run of ['cold', 'warm', 'warm2']) {
      const opened: number[] = [];
      const d = new RadioDetector(FS, { onChannel: (c) => c.what === 'open' && opened.push(c.t) });
      const calls: { t: number; ms: number }[] = [];
      for (let i = 0; i < b.samples.length; i += 128) {
        const t0 = performance.now();
        d.process(b.samples.subarray(i, i + 128));
        calls.push({ t: i / FS, ms: performance.now() - t0 });
      }
      const worst = [...calls].sort((x, y) => y.ms - x.ms).slice(0, 5);
      console.log(`${run}: opened at ${opened.map((x) => x.toFixed(2)).join(',')}; worst calls ${worst.map((c) => `${c.ms.toFixed(2)} ms @${c.t.toFixed(2)}s`).join(', ')}`);
    }
  });
});
