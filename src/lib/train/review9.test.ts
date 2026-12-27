import { describe, expect, it } from 'vitest';
import { routeOf } from './modes';
import { roundsDone } from './today';

describe('Practise again for a Pocket session', () => {
  it('opens the round it came from, or Pocket when that has gone', () => {
    for (const r of ['characters', 'chunks', 'words', 'callsigns', 'phrases', 'custom']) expect(routeOf({ mode: `pocket-${r}` })).toEqual(['pocket', 'round', r]);
    expect(routeOf({ mode: 'pocket-listen' })).toEqual(['pocket', 'listen']);
    expect(routeOf({ mode: 'pocket-older' })).toEqual(['pocket']);
  });
});

describe("a step about certain characters", () => {
  const here = { track: 'koch', level: 'koch-5' };
  const step = { modes: ['pair'], chars: ['K', 'M'] };
  it('counts a round only when it is known to be on exactly those', () => {
    expect(roundsDone(step, [{ mode: 'pair', chars: ['M', 'K'] }], here)).toBe(1);
    expect(roundsDone(step, [{ mode: 'pair', chars: ['K', 'R'] }], here)).toBe(0);
    expect(roundsDone(step, [{ mode: 'pair' }], here)).toBe(0);
  });
  it('an ordinary step keeps its tick when you move on to the next lesson', () => {
    expect(roundsDone({ modes: ['copy'] }, [{ mode: 'copy', track: 'koch', level: 'koch-4' }], here)).toBe(1);
  });
});
