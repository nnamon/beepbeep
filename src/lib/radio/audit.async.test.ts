// Audit: the channel decoder and the join on the worker path (the app's path),
// with a fake worker that answers only when told to, so a search can be held
// in flight while the input goes on.

import { afterEach, describe, expect, it } from 'vitest';
import { ChannelDecoder, channelTuning, type ChannelRead } from './channel';
import { keySend, type Station } from './band';
import { feed, type Mark } from './perturb';
import { SignalJoin } from './join';
import type { RadioEvent } from './detector';
import { Decoder, type DecoderOutput } from '../decoder/decoder';

const SAVED = { ...channelTuning };
afterEach(() => Object.assign(channelTuning, SAVED));

interface Part {
  text: string;
  wpm: number;
  overallWpm?: number;
  pause?: number;
}

function keyed(parts: Part[], t0 = 0.6): Mark[] {
  const out: Mark[] = [];
  let t = t0;
  parts.forEach((p, k) => {
    const s: Station = { name: 'X', pitch: 700, wpm: p.wpm, overallWpm: p.overallWpm, sends: [] };
    if (out.length) t = out[out.length - 1].end + (p.pause ?? 2);
    for (const m of keySend(s, p.text, k)) out.push({ start: m.start + t, end: m.end + t });
  });
  return out;
}

/** A worker that answers only when told: `run` answers the oldest request. Requests are copied as postMessage would. */
class FakeWorker {
  jobs: { args: Parameters<ChannelRead>; resolve: (o: DecoderOutput[]) => void }[] = [];
  calls = 0;
  read: ChannelRead = (model, marks, until, keep, full, prefer) => {
    this.calls++;
    return new Promise((resolve) => {
      this.jobs.push({ args: [structuredClone(model), structuredClone(marks), until, structuredClone(keep), full, structuredClone(prefer)], resolve });
    });
  };
  run(): boolean {
    const j = this.jobs.shift();
    if (!j) return false;
    j.resolve(Decoder.redecode(...(j.args as [Parameters<ChannelRead>[0], Mark[], number | undefined, never, boolean, never])));
    return true;
  }
}

const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
};

async function drain(w: FakeWorker, ...decs: { idle: boolean }[]) {
  for (let i = 0; i < 10000; i++) {
    await flush();
    if (!w.run() && decs.every((d) => d.idle)) {
      await flush();
      if (!w.jobs.length) return;
    }
  }
  throw new Error('never idle');
}

const words = (s: string) => s.split(/\s+/).filter(Boolean);

describe('audit: the worker path', () => {
  it('does not take letters already shown off the screen while a search runs', async () => {
    const w = new FakeWorker();
    const dec = new ChannelDecoder({ read: w.read });
    const marks = keyed([{ text: 'CQ CQ DE 9V1NE 9V1NE PSE K', wpm: 20 }, { text: 'JA1QRT DE 9V1NE UR 599 BK', wpm: 20, pause: 3 }]);
    const events = marks.flatMap((m) => [
      { t: m.start, down: true },
      { t: m.end, down: false },
    ]);
    let k = 0;
    const lost: string[] = [];
    for (let t = 0; t < marks[marks.length - 1].end + 10; t += 0.05) {
      while (k < events.length && events[k].t <= t) {
        const e = events[k++];
        if (e.down) dec.keyDown(e.t);
        else dec.keyUp(e.t);
      }
      dec.tick(t);
      const before = dec.text + dec.pending;
      // The search is asked for now; the worker has not answered yet.
      await flush();
      const during = dec.text + dec.pending;
      const b = words(before);
      const d = words(during);
      if (d.join(' ').length < b.join(' ').length && b.join(' ').startsWith(d.join(' '))) lost.push(`t=${t.toFixed(2)} shown "${before.replaceAll('\n', '|')}" then "${during.replaceAll('\n', '|')}" while searching`);
      await drain(w, dec);
    }
    console.log(`${lost.length} times letters left the screen while a search ran:\n${lost.slice(0, 8).join('\n')}`);
    expect(dec.text).toBe('CQ CQ DE 9V1NE 9V1NE PSE K\nJA1QRT DE 9V1NE UR 599 BK');
    expect(lost).toEqual([]);
  }, 120_000);

  it('a search in flight when the text is cleared writes nothing of the old over', async () => {
    const w = new FakeWorker();
    const dec = new ChannelDecoder({ read: w.read });
    const first = keyed([{ text: 'CQ CQ DE 9V1NE 9V1NE K', wpm: 22 }]);
    const second = keyed([{ text: 'TEST DE JA1QRT', wpm: 22 }], first[first.length - 1].end + 4);
    // Feed the first over up to its end, leaving every search unanswered.
    for (const m of first) {
      dec.keyDown(m.start);
      dec.keyUp(m.end);
      dec.tick(m.end + 0.01);
      await flush();
    }
    for (let t = first[first.length - 1].end; t < first[first.length - 1].end + 3; t += 0.05) dec.tick(t);
    await flush();
    expect(w.jobs.length).toBeGreaterThan(0);
    dec.reset();
    await drain(w, dec);
    expect(dec.text).toBe('');
    expect(dec.pending).toBe('');
    feed(dec, second);
    await drain(w, dec);
    expect(dec.text + dec.pending).toBe('TEST DE JA1QRT');
  }, 120_000);

  it('a split at a turnover while a reading is in flight reads as the in-place decoder does', async () => {
    const marks = keyed([{ text: 'UR RST 579 579 NAME KENJI', wpm: 18 }, { text: 'R TNX KENJI UR 599 NAME WEI', wpm: 26, pause: 0.5 }]);
    const sync = feed(new ChannelDecoder({ inPlace: true }), marks);
    const w = new FakeWorker();
    const dec = new ChannelDecoder({ read: w.read });
    // Answer only every fourth tick: readings lag the keying.
    const events = marks.flatMap((m) => [
      { t: m.start, down: true },
      { t: m.end, down: false },
    ]);
    let k = 0;
    let n = 0;
    for (let t = 0; t < marks[marks.length - 1].end + 10; t += 0.05) {
      while (k < events.length && events[k].t <= t) {
        const e = events[k++];
        if (e.down) dec.keyDown(e.t);
        else dec.keyUp(e.t);
      }
      dec.tick(t);
      await flush();
      if (++n % 4 === 0) w.run();
    }
    await drain(w, dec);
    expect(dec.text).toBe(sync);
  }, 120_000);
});

/** Events as the detector gives them, each with the detector time it comes out. */
type Out = { e: RadioEvent; out: number };
function station(ch: number, hz: number, text: string, wpm: number, at: number, late = 0.3): Out[] {
  const marks = keySend({ name: 'X', pitch: hz, wpm, sends: [] }, text, 0).map((m) => ({ start: m.start + at, end: m.end + at }));
  let out = at + 0.2;
  const evs: Out[] = [{ e: { type: 'signal', ch, hz, snr: 30, t: out }, out }];
  for (const m of marks) {
    out = Math.max(out, m.start + 0.05);
    evs.push({ e: { type: 'key', ch, down: true, t: m.start }, out });
    out = Math.max(out, m.end + late);
    evs.push({ e: { type: 'key', ch, down: false, t: m.end }, out });
  }
  return evs;
}

async function run(join: SignalJoin, events: Out[], from: number, until: number, each?: () => void | Promise<void>) {
  const evs = [...events].sort((a, b) => a.out - b.out);
  let i = 0;
  while (i < evs.length && evs[i].out <= from) i++;
  for (let time = from + 0.05; time <= until + 1e-9; time += 0.05) {
    const batch: RadioEvent[] = [];
    while (i < evs.length && evs[i].out <= time) batch.push(evs[i++].e);
    join.feed(batch, time, 0.35, time * 1000);
    await flush();
    await each?.();
  }
}

describe('audit: the join on the worker path', () => {
  it('keeps the last words of a signal that ends while the worker is busy', async () => {
    const w = new FakeWorker();
    const join = new SignalJoin({ channel: { read: w.read } });
    const a = station(0, 700, 'CQ DE 9V1NE K', 20, 1);
    const end = Math.max(...a.map((x) => x.out));
    // Nothing answered until the channel is gone.
    await run(join, [...a, { e: { type: 'gone', ch: 0, t: end + 1 }, out: end + 1 }], 0, end + 1.5);
    await drain(w, join);
    expect(join.list().map((s) => s.text)).toEqual(['CQ DE 9V1NE K']);
  }, 120_000);

  it('Stop and Start while the worker is busy: the station at the same pitch goes on, on a new line', async () => {
    const w = new FakeWorker();
    const join = new SignalJoin({ channel: { read: w.read } });
    const a = station(0, 650, 'CQ CQ DE G4ABC G4ABC K', 20, 1);
    const end = Math.max(...a.map((x) => x.out));
    await run(join, a, 0, end + 0.2);
    join.stop();
    // Started again before any search was answered: a new detector, from time 0.
    await run(join, station(0, 655, 'R R TU', 20, 1), 0, 8);
    await drain(w, join);
    const list = join.list();
    expect(list).toHaveLength(1);
    expect(list[0].text + list[0].pending).toBe('CQ CQ DE G4ABC G4ABC K\nR R TU');
  }, 120_000);

  it('a signal that comes back near its pitch while its last over is still being read', async () => {
    const w = new FakeWorker();
    const join = new SignalJoin({ channel: { read: w.read } });
    const a = station(0, 700, 'CQ DE 9V1NE K', 20, 1);
    const end = Math.max(...a.map((x) => x.out));
    await run(join, [...a, { e: { type: 'gone', ch: 0, t: end + 1 }, out: end + 1 }], 0, end + 1.2);
    await run(join, station(3, 712, 'TEST K', 20, end + 2), end + 1.2, end + 12);
    await drain(w, join);
    expect(join.list().map((s) => s.text)).toEqual(['CQ DE 9V1NE K\nTEST K']);
  }, 120_000);

  it('a Clear while searches are in flight leaves no old text', async () => {
    const w = new FakeWorker();
    const join = new SignalJoin({ channel: { read: w.read } });
    const a = station(0, 600, 'CQ CQ DE 9V1NE 9V1NE K', 20, 1);
    const b = station(1, 900, 'QRZ DE JA1QRT K', 20, 1.5);
    const end = Math.max(...[...a, ...b].map((x) => x.out));
    await run(join, [...a, ...b], 0, end + 0.5);
    expect(w.jobs.length).toBeGreaterThan(0);
    join.clear();
    await drain(w, join);
    expect(join.list()).toEqual([]);
  }, 120_000);
});
