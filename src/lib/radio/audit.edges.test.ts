// Audit: edge inputs into one channel decoder (in place), and what the screen shows.

import { afterEach, describe, expect, it } from 'vitest';
import { ChannelDecoder, channelTuning } from './channel';

const SAVED = { ...channelTuning };
afterEach(() => Object.assign(channelTuning, SAVED));
import { keySend, type Station } from './band';
import { feed, type Mark } from './perturb';
import { Decoder } from '../decoder/decoder';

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

const read = (marks: Mark[], step?: number) => feed(new ChannelDecoder({ inPlace: true }), marks, { step });

describe('audit: edge inputs', () => {
  // Read differently today, and left as they are (not counted as findings):
  //  - an over of one mark (E or T alone) shows nothing: channelTuning.minMarks is 2, by design, against static;
  //  - 18 wpm characters at 5 overall reads 'C\nQ CQ DE 9V1NE K' (docs/HANDOFF.md: very slow spacing splits overs);
  //  - E E after a QSO reads EE (the decoder's known short-text weakness, docs/HANDOFF.md).
  const cases: [string, Part[], string][] = [
    ['dits only', [{ text: 'EE II SS HH 55', wpm: 20 }], 'EE II SS HH 55'],
    ['dahs only', [{ text: 'TT MM OO 00', wpm: 20 }], 'TT MM OO 00'],
    ['45 wpm', [{ text: 'CQ TEST DE 9V1NE 9V1NE TEST', wpm: 45 }], 'CQ TEST DE 9V1NE 9V1NE TEST'],
    ['5 wpm', [{ text: 'CQ CQ DE 9V1NE K', wpm: 5 }], 'CQ CQ DE 9V1NE K'],
    ['12 wpm characters, 5 overall', [{ text: 'CQ CQ DE 9V1NE K', wpm: 12, overallWpm: 5 }], 'CQ CQ DE 9V1NE K'],
    ['prosigns', [{ text: 'QST <BT> NET TONIGHT <AR> 9V1NE <SK>', wpm: 20 }], 'QST <BT> NET TONIGHT <AR> 9V1NE <SK>'],
  ];
  for (const [name, parts, want] of cases) {
    it(name, () => {
      expect(read(keyed(parts))).toBe(want);
    });
  }

  it('a held key (a tuning carrier) before an over', () => {
    const code = keyed([{ text: 'CQ CQ DE 9V1NE K', wpm: 20 }], 5);
    const marks = [{ start: 0.5, end: 4.0 }, ...code];
    expect(read(marks)).toBe('CQ CQ DE 9V1NE K');
  });

  it('a held key in the middle of an over', () => {
    const a = keyed([{ text: 'CQ CQ DE 9V1NE', wpm: 20 }]);
    const end = a[a.length - 1].end;
    const b = keyed([{ text: 'PSE K', wpm: 20 }], end + 0.5 + 3 + 0.5);
    expect(read([...a, { start: end + 0.5, end: end + 3.5 }, ...b])).toBe('CQ CQ DE 9V1NE\nPSE K');
  });

  it('key events exactly on tick times read as the same text', () => {
    // Every edge moved onto the 50 ms grid.
    const marks = keyed([{ text: 'CQ CQ DE 9V1NE K', wpm: 12 }]).map((m) => ({ start: Math.round(m.start * 20) / 20, end: Math.round(m.end * 20) / 20 }));
    expect(read(marks)).toBe('CQ CQ DE 9V1NE K');
  });
});

describe('audit: static after an over', () => {
  it('does not take the last words of an over away when static clicks follow it', () => {
    const code = keyed([{ text: 'CQ CQ DE 9V1NE 9V1NE K', wpm: 20 }]);
    const end = code[code.length - 1].end;
    // Static: a click of 30 to 50 ms every 0.5 to 0.9 seconds for 40 seconds, starting 0.6 s after the K.
    const clicks: Mark[] = [];
    let s = 1;
    for (let t = end + 0.6; t < end + 40; t += 0.5 + 0.4 * ((s = (s * 16807) % 2147483647) / 2147483647)) clicks.push({ start: t, end: t + 0.03 + 0.02 * (s % 100) / 100 });
    const shown = read([...code, ...clicks]);
    expect(shown.startsWith('CQ CQ DE 9V1NE 9V1NE K')).toBe(true);
  });
});

describe('audit: an over ended for its length', () => {
  it('starts a new line after a word that hands over, as for any other over', async () => {
    const marks = keyed([{ text: 'TEST DE 9V1NE K JA1QRT DE 9V1NE', wpm: 20 }]);
    expect(read(marks)).toBe('TEST DE 9V1NE K\nJA1QRT DE 9V1NE');
    // The worker is slow: no word is written while the first 30 marks (TEST DE 9V1NE K)
    // are keyed, so the over ends for its length at the word gap after K (as at 150
    // marks in the app when the worker falls behind).
    channelTuning.maxUnwritten = 29;
    const held: (() => void)[] = [];
    const dec = new ChannelDecoder({
      read: (model, mk, until, keep, full, prefer) => new Promise((resolve) => held.push(() => resolve(Decoder.redecode(model, structuredClone(mk), until, keep, full, prefer)))),
    });
    feed(dec, marks);
    for (let i = 0; i < 1000 && !dec.idle; i++) {
      held.shift()?.();
      await new Promise((r) => setImmediate(r));
    }
    expect(dec.text).toBe('TEST DE 9V1NE K\nJA1QRT DE 9V1NE');
  });
});
