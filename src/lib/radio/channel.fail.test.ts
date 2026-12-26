// The channel decoder (channel.ts) when a search fails, is never answered, or
// is still running while the over moves on: one signal's trouble must not stop
// the others, and words shown must not leave the screen while they are read.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChannelDecoder, SEARCH_WAIT_MS, type ChannelRead } from './channel';
import { keySend, type Station } from './band';
import { feed, type Mark } from './perturb';
import { Decoder, type DecoderOutput } from '../decoder/decoder';

afterEach(() => {
  vi.useRealTimers();
});

interface Part {
  text: string;
  wpm: number;
  pause?: number;
}

function keyed(parts: Part[], t0 = 0.6): Mark[] {
  const out: Mark[] = [];
  let t = t0;
  parts.forEach((p, k) => {
    const s: Station = { name: 'X', pitch: 700, wpm: p.wpm, sends: [] };
    if (out.length) t = out[out.length - 1].end + (p.pause ?? 2);
    for (const m of keySend(s, p.text, k)) out.push({ start: m.start + t, end: m.end + t });
  });
  return out;
}

const search: ChannelRead = (model, marks, until, keep, full, prefer) => Decoder.redecode(model, structuredClone(marks), until, keep, full, prefer);
const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
};
const words = (s: string) => s.split(/\s+/).filter(Boolean).join(' ');

/** Keys the marks in, as the app does: a tick every 50 ms, the worker's answers let in between. `each` sees every step. */
async function play(dec: ChannelDecoder, marks: Mark[], each?: () => void | Promise<void>, tail = 10) {
  const events = marks.flatMap((m) => [
    { t: m.start, down: true },
    { t: m.end, down: false },
  ]);
  let k = 0;
  for (let t = Math.max(0, marks[0].start - 0.5); t < marks[marks.length - 1].end + tail; t += 0.05) {
    while (k < events.length && events[k].t <= t) {
      const e = events[k++];
      if (e.down) dec.keyDown(e.t);
      else dec.keyUp(e.t);
      await each?.();
    }
    dec.tick(t);
    await each?.();
    await flush();
  }
}

async function settle(...decs: ChannelDecoder[]) {
  for (let i = 0; i < 2000 && !decs.every((d) => d.idle); i++) await flush();
}

describe('channel decoder: a search that fails or is lost', () => {
  it('an over whose last search fails keeps the words it showed, and the next over is read', async () => {
    let failed = 0;
    const read: ChannelRead = (model, marks, until, keep, full, prefer) => {
      // The search of the first over's end fails.
      if (until === undefined && !failed++) return Promise.reject(new Error('search failed'));
      return Promise.resolve(search(model, marks, until, keep, full, prefer));
    };
    const dec = new ChannelDecoder({ read });
    const first = keyed([{ text: 'CQ CQ DE 9V1NE 9V1NE PSE K', wpm: 20 }]);
    let shown = '';
    await play(dec, first, () => {
      if (dec.text + dec.pending) shown = dec.text + dec.pending;
    });
    await settle(dec);
    expect(failed).toBeGreaterThan(0);
    expect(words(shown)).toBe('CQ CQ DE 9V1NE 9V1NE PSE K');
    expect(dec.text).toBe('CQ CQ DE 9V1NE 9V1NE PSE K');
    await play(dec, keyed([{ text: 'JA1QRT DE 9V1NE', wpm: 20 }], first[first.length - 1].end + 4));
    await settle(dec);
    expect(dec.text).toBe('CQ CQ DE 9V1NE 9V1NE PSE K\nJA1QRT DE 9V1NE');
  }, 120_000);

  it('a search that is never answered holds the other signals for no longer than the wait, and its over keeps its words', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // Channel A's over end is never answered (its answer is lost).
    const lostRead: ChannelRead = (model, marks, until, keep, full, prefer) =>
      until === undefined ? new Promise<DecoderOutput[]>(() => undefined) : Promise.resolve(search(model, marks, until, keep, full, prefer));
    const a = new ChannelDecoder({ read: lostRead });
    const b = new ChannelDecoder({ read: (...args) => Promise.resolve(search(...args)) });
    const first = keyed([{ text: 'CQ CQ DE 9V1NE K', wpm: 20 }]);
    await play(a, first);
    expect(a.idle).toBe(false);
    expect(words(a.text + a.pending)).toBe('CQ CQ DE 9V1NE K');
    // Another signal while A's search is lost: it waits its turn.
    await play(b, keyed([{ text: 'QRZ DE JA1QRT K', wpm: 20 }], 30));
    expect(b.text).toBe('');
    await vi.advanceTimersByTimeAsync(SEARCH_WAIT_MS);
    await settle(a, b);
    expect(b.text).toBe('QRZ DE JA1QRT K');
    expect(a.text).toBe('CQ CQ DE 9V1NE K');
    expect(a.idle && b.idle).toBe(true);
  }, 120_000);

  it('in place, a search that throws stops neither this signal nor its next over', () => {
    let failed = 0;
    const read: ChannelRead = (model, marks, until, keep, full, prefer) => {
      if (until === undefined && !failed++) throw new Error('search failed');
      return search(model, marks, until, keep, full, prefer);
    };
    const dec = new ChannelDecoder({ read, inPlace: true });
    const marks = keyed([
      { text: 'CQ CQ DE 9V1NE 9V1NE PSE K', wpm: 20 },
      { text: 'JA1QRT DE 9V1NE', wpm: 20, pause: 4 },
    ]);
    expect(feed(dec, marks)).toBe('CQ CQ DE 9V1NE 9V1NE PSE K\nJA1QRT DE 9V1NE');
    expect(failed).toBe(2);
    expect(dec.idle).toBe(true);
  });
});

describe('channel decoder: words shown stay while a search runs', () => {
  /** A worker that has not answered yet: every request waits for `answer`. */
  function held() {
    const jobs: (() => void)[] = [];
    const read: ChannelRead = (model, marks, until, keep, full, prefer) =>
      new Promise((resolve) => jobs.push(() => resolve(search(model, marks, until, keep, full, prefer))));
    return { read, answer: () => jobs.splice(0).forEach((j) => j()) };
  }

  /** Plays the marks with no search answered, and lists every step at which shown words left the screen. */
  async function losses(marks: Mark[]): Promise<{ lost: string[]; dec: ChannelDecoder; answer: () => void }> {
    const w = held();
    const dec = new ChannelDecoder({ read: w.read });
    const lost: string[] = [];
    let before = '';
    await play(dec, marks, () => {
      const now = words(dec.text + dec.pending);
      if (!now.startsWith(before)) lost.push(`"${before}" then "${now}"`);
      before = now;
    });
    return { lost, dec, answer: w.answer };
  }

  it('keeps an ended over’s letters until its last words are written', async () => {
    const marks = keyed([
      { text: 'CQ CQ DE 9V1NE K', wpm: 20 },
      { text: 'G4ABC DE JA1QRT', wpm: 20, pause: 4 },
    ]);
    const { lost, dec, answer } = await losses(marks);
    expect(lost).toEqual([]);
    expect(words(dec.text + dec.pending)).toBe('CQ CQ DE 9V1NE K G4ABC DE JA1QRT');
    for (let i = 0; i < 200 && !dec.idle; i++) {
      answer();
      await flush();
    }
    expect(dec.text).toBe('CQ CQ DE 9V1NE K\nG4ABC DE JA1QRT');
  }, 120_000);

  it('keeps the letters of both stations when a QSO turns to the other at another speed', async () => {
    // The turn is found from the speed alone (the pause is about a word gap): the over is split ten marks after it.
    const marks = keyed([
      { text: 'UR RST 579 579 NAME KENJI', wpm: 18 },
      { text: 'R TNX KENJI UR 599 NAME WEI', wpm: 26, pause: 0.5 },
    ]);
    const { lost, dec, answer } = await losses(marks);
    expect(lost).toEqual([]);
    for (let i = 0; i < 200 && !dec.idle; i++) {
      answer();
      await flush();
    }
    expect(dec.text).toBe('UR RST 579 579 NAME KENJI\nR TNX KENJI UR 599 NAME WEI');
  }, 120_000);
});
