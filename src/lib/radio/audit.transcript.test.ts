// Audit: Save's file (transcript.ts) built from what a channel decoder shows, once its text is capped.

import { afterEach, describe, expect, it } from 'vitest';
import { ChannelDecoder, channelTuning } from './channel';
import { keySend } from './band';
import { feed, type Mark } from './perturb';
import { Transcript } from './transcript';
import type { RadioSignal } from './source';

const SAVED = { ...channelTuning };
afterEach(() => Object.assign(channelTuning, SAVED));

function overs(texts: string[], wpm: number, pause: number): Mark[] {
  const out: Mark[] = [];
  let t = 0.6;
  texts.forEach((text, k) => {
    if (out.length) t = out[out.length - 1].end + pause;
    for (const m of keySend({ name: 'X', pitch: 700, wpm, sends: [] }, text, k)) out.push({ start: m.start + t, end: m.end + t });
  });
  return out;
}

/** The decoder's signal as the screen's source sends it, every `every` ticks, into a transcript. */
function save(dec: ChannelDecoder, marks: Mark[], every: number): string {
  const t = new Transcript();
  const start = Date.UTC(2026, 9, 13, 6, 0, 0);
  // The decoder's times on the clock the source sends them on (the join's page clock; here the device's).
  const page = (s: number) => start + s * 1000;
  const sig = (): RadioSignal => {
    const p = dec.shown();
    return { id: 1, pitch: 700, wpm: dec.wpm, snr: 30, keying: false, lastHeard: 0, text: dec.text, dropped: dec.dropped, lineTimes: dec.lineTimes.map(page), pending: p.pending, pendingTimes: p.times.map(page) };
  };
  let n = 0;
  let clock = start;
  feed(dec, marks, {
    onTick: () => {
      clock += 50;
      if (++n % every === 0) t.update([sig()], clock, clock);
    },
  });
  t.update([sig()], clock, clock);
  return t.file(new Date(clock));
}

describe('audit: Save once the text is capped', () => {
  it('keeps every over of a station that sends the same short over again and again', () => {
    // A small cap stands in for 20,000 characters (hours of one signal).
    channelTuning.textCap = 60;
    const calls = Array.from({ length: 14 }, () => '9V1NE');
    const file = save(new ChannelDecoder({ inPlace: true }), overs(calls, 22, 3), 5);
    const lines = file.split('\n').filter((l) => /^\d\d:\d\d {2}/.test(l));
    expect(lines.map((l) => l.slice(7))).toEqual(calls);
  });

  it('keeps every over when the screen is told rarely (a hidden page), the same over each time', () => {
    channelTuning.textCap = 60;
    const calls = Array.from({ length: 14 }, () => 'QRZ DE 9V1NE K');
    // Told once every 4 seconds of input.
    const file = save(new ChannelDecoder({ inPlace: true }), overs(calls, 22, 2), 80);
    const lines = file.split('\n').filter((l) => /^\d\d:\d\d {2}/.test(l));
    expect(lines.length).toBe(calls.length);
  });
});
