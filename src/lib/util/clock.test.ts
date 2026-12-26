import { describe, expect, it } from 'vitest';
import { practiceClock } from './clock';

describe('practice clock', () => {
  const at = () => {
    let t = 0;
    return { now: () => t, go: (s: number) => (t += s * 1000) };
  };

  it('counts rounds, not the time spent reading before them', () => {
    const c = at();
    const k = practiceClock(c.now);
    c.go(300);
    let total = 0;
    for (let round = 0; round < 2; round++) {
      k.start();
      for (let i = 0; i < 12; i++) {
        c.go(10);
        k.touch();
      }
      total += k.seconds();
      c.go(90);
    }
    expect(total).toBe(240);
  });

  it('counts a question left open for a minute at most', () => {
    const c = at();
    const k = practiceClock(c.now);
    k.start();
    c.go(20);
    k.touch();
    c.go(1800);
    expect(k.seconds()).toBe(80);
  });

  it('stands still while paused', () => {
    const c = at();
    const k = practiceClock(c.now);
    k.start();
    c.go(10);
    k.pause();
    c.go(500);
    k.touch();
    c.go(5);
    expect(k.seconds()).toBe(15);
  });

  it('is 0 before a round starts', () => {
    const c = at();
    const k = practiceClock(c.now);
    c.go(500);
    expect(k.seconds()).toBe(0);
  });
});
