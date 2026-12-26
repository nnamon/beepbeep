import { describe, expect, it } from 'vitest';
import { advice, timingNote, type AdviceInput } from './advice';
import { byDay, minutesByDay } from './daily';
import { mixedPairs, pairChoices } from './pairs';
import { localDay } from '../util/day';
import { KOCH_LEVELS, licwLevels } from './courses';

const NOW = new Date(2026, 5, 15, 12).getTime();
const DAY = 864e5;
const fist = { chars: 20, wpm: 15, unit: 0.08, dahRatio: 3, elemGap: 1, charGap: 3, wordGap: 7, weighting: 1, drift: 0, ditSpread: 0.1, clean: 1 };
const none: AdviceInput = { chars: [], mixed: [], fist: null, week: { seconds: 0, sending: 0 } };

describe('pairs you mix up', () => {
  const known = ['H', '5', 'S', 'B', '6'];
  it('counts H for 5 and 5 for H as one pair, the more frequent way round first', () => {
    const rows = [
      { want: '5', got: 'H', count: 2, last: NOW },
      { want: 'B', got: '6', count: 4, last: NOW },
      { want: 'H', got: '5', count: 3, last: NOW },
    ];
    expect(mixedPairs(rows, known, NOW)).toEqual([
      { want: 'H', got: '5', count: 5, dated: false, last: NOW },
      { want: 'B', got: '6', count: 4, dated: false, last: NOW },
    ]);
  });
  it('counts only the last 30 days once each day has its own count', () => {
    const today = localDay(NOW);
    const rows = [{ want: 'H', got: '5', count: 21, last: NOW, days: { [today - 45]: 20, [today]: 1 } }];
    expect(mixedPairs(rows, known, NOW)).toEqual([{ want: 'H', got: '5', count: 1, dated: true, last: NOW }]);
    // Not enough to suggest practising it: twice is.
    expect(advice({ ...none, mixed: mixedPairs(rows, known, NOW) })).toEqual([]);
  });
  it('says so when it cannot tell how many were in the last 30 days', () => {
    const mixed = mixedPairs([{ want: 'H', got: '5', count: 12, last: Date.now() - 2 * DAY }], known);
    expect(advice({ ...none, mixed })[0].why).toBe('You mixed them up 12 times, most recently 2 days ago.');
  });
  it('leaves out old mix-ups, characters not in your lesson and damaged rows', () => {
    const rows = [
      { want: 'H', got: '5', count: 9, last: NOW - 31 * DAY },
      { want: 'H', got: 'V', count: 9, last: NOW },
      { want: 'S', got: 'H', count: NaN, last: NOW },
      { want: 'S', got: 'S', count: 3, last: NOW },
    ];
    expect(mixedPairs(rows, known, NOW)).toEqual([]);
  });
  it('offers a pair of known characters on every lesson of both courses', () => {
    for (const l of [...KOCH_LEVELS, ...licwLevels()]) {
      const c = pairChoices([], l.known, l.added);
      expect(c.length, l.name).toBeGreaterThan(0);
      expect(c.length).toBeLessThanOrEqual(6);
      for (const [a, b] of c) {
        expect(a, l.name).not.toBe(b);
        expect(l.known, l.name).toContain(a);
        expect(l.known, l.name).toContain(b);
      }
    }
  });
});

describe('what to work on', () => {
  it('says nothing when there is nothing to go on, or all is well', () => {
    expect(advice(none)).toEqual([]);
    expect(advice({ chars: [{ t: 'K', n: 20, accuracy: 0.95 }], mixed: [], fist, week: { seconds: 3600, sending: 1200 } })).toEqual([]);
  });
  it('gives the figures behind each', () => {
    const a = advice({
      chars: [{ t: 'K', n: 10, accuracy: 0.6 }, { t: 'M', n: 10, accuracy: 0.5 }, { t: 'R', n: 2, accuracy: 0 }],
      mixed: [{ want: 'H', got: '5', count: 4, dated: true }],
      fist: { ...fist, wordGap: 4.8 },
      week: { seconds: 3600, sending: 60 },
    });
    expect(a.map((x) => x.id)).toEqual(['pair', 'weak', 'timing']);
    expect(a[1].title).toBe('Copy M and K');
    expect(a[1].why).toBe('These were the characters you copied least accurately in the last 30 days. The round uses only these.');
    expect(a[1].lines).toEqual(['M · 5 of 10 right', 'K · 6 of 10 right']);
    expect(a[1].to).toEqual(['practice', 'copy', 'only', 'M', 'K']);
    expect(a[2].why).toBe('Word gaps short: 4.8 units, aim 7.');
  });
  it('writes about one character in the singular', () => {
    const [a] = advice({ ...none, chars: [{ t: '<AR>', n: 10, accuracy: 0.5 }] });
    expect(a.why).toBe('This was the character you copied least accurately in the last 30 days. It comes up more often in the round.');
    expect(a.lines).toEqual(['AR · 5 of 10 right']);
  });
  it('mentions the sending share only after 20 minutes in the week', () => {
    expect(advice({ ...none, week: { seconds: 600, sending: 0 } })).toEqual([]);
    expect(advice({ ...none, week: { seconds: 2400, sending: 120 } })[0].why).toContain('You spent 5% of your practice time sending');
  });
  it('agrees with the gauges: long word gaps are fine, and the Timing notes setting counts', () => {
    expect(timingNote({ ...fist, wordGap: 9.5 })).toBeNull();
    const slack = { ...fist, dahRatio: 2.4 };
    expect(timingNote(slack, 'tight')).toBe('Dahs short: 2.4 dits, aim 3.');
    expect(timingNote(slack, 'loose')).toBeNull();
  });
  it('leaves unmeasured figures out', () => {
    expect(timingNote({ ...fist, charGap: null, wordGap: null, dahRatio: 2.2 })).toBe('Dahs short: 2.2 dits, aim 3.');
    expect(timingNote({ ...fist, charGap: 4.8, wordGap: null })).toBe('Letter gaps long: 4.8 units, aim 3.');
  });
});

describe('practice by day', () => {
  it('makes one point a day, the middle value', () => {
    const at = (d: number, h: number) => new Date(2026, 5, d, h).getTime();
    const p = byDay([{ t: at(1, 9), y: 14 }, { t: at(1, 10), y: 18 }, { t: at(1, 11), y: 15 }, { t: at(2, 9), y: 20 }, { t: at(2, 10), y: 10 }]);
    expect(p.map((x) => x.y)).toEqual([15, 15]);
    expect(p[0].t).toBeLessThan(p[1].t);
  });
  it('adds up each day, sending apart, and leaves out what is older or damaged', () => {
    const d = minutesByDay(
      [
        { at: NOW, seconds: 120, sending: false },
        { at: NOW, seconds: 60, sending: true },
        { at: NOW - 6 * DAY, seconds: 300, sending: false },
        { at: NOW - 7 * DAY, seconds: 999, sending: false },
        { at: NOW + DAY, seconds: 999, sending: false },
        { at: NOW, seconds: NaN, sending: false },
      ],
      7,
      NOW,
    );
    expect(d).toHaveLength(7);
    expect(d[6]).toMatchObject({ receive: 2, send: 1 });
    expect(d[0]).toMatchObject({ receive: 5, send: 0 });
    expect(d.reduce((a, x) => a + x.receive + x.send, 0)).toBe(8);
  });
});
