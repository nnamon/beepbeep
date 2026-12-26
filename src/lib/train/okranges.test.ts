// The gauges shade the timing that earns no note, so the two must agree.
import { describe, expect, it } from 'vitest';
import { okRanges, oneNote, type Tolerance } from './scoring';
import type { FistReport } from './fist';

const good: FistReport = { chars: 20, wpm: 15, unit: 0.08, dahRatio: 3, elemGap: 1, charGap: 3, wordGap: 7, weighting: 1, drift: 0, ditSpread: 0, clean: 1 };
const clean = oneNote(good);

describe.each(['tight', 'normal', 'loose'] as Tolerance[])('timing gauges, %s', (tol) => {
  const ok = okRanges(tol);
  it.each(['weighting', 'dahRatio', 'charGap', 'wordGap'] as const)('%s: inside the shaded range earns no note, outside it earns one', (k) => {
    const [lo, hi] = ok[k];
    const note = (v: number) => oneNote({ ...good, [k]: v }, [], tol);
    expect(note(lo + 0.01)).toBe(clean);
    expect(note(lo - 0.01)).not.toBe(clean);
    if (Number.isFinite(hi)) {
      expect(note(hi - 0.01)).toBe(clean);
      expect(note(hi + 0.01)).not.toBe(clean);
    } else expect(note(99)).toBe(clean);
  });
});
