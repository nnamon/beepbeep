// What a record or a result may claim: only what happened.
import { describe, expect, it } from 'vitest';
import { compareCopy, recoveryLength, rhythmWords } from './scoring';
import { minutesByDay, sendingSeconds } from './daily';
import { roundsDone, todaySteps } from './today';
import { advice } from './advice';

const here = { track: 'koch', level: 'koch-5' };

describe('Today', () => {
  it('a round of your own text or a round stopped early finishes no step', () => {
    expect(roundsDone({ modes: ['copy'] }, [{ mode: 'copy', own: true }, { mode: 'copy', partial: true }], here)).toBe(0);
    expect(roundsDone({ modes: ['copy'] }, [{ mode: 'copy' }], here)).toBe(1);
  });
  it('one weak character opens a round that favours it, and that round ticks the step', () => {
    const step = todaySteps({ track: 'koch', stage: 'bc1', fresh: [], weak: ['AR'], weakTokens: ['<AR>'], added: ['R'], sessionMinutes: 15, day: 0 }).find((s) => s.id === 'weak')!;
    expect(step.to).toEqual(['practice', 'copy', 'only', '%3CAR%3E']);
    expect(roundsDone(step, [{ mode: 'copy', only: true }], here)).toBe(1);
  });
});

describe('time spent sending', () => {
  it('takes the part you sent from a session that also played Morse', () => {
    expect(sendingSeconds({ seconds: 100, sending: true, sendSeconds: 10 })).toBe(10);
    expect(sendingSeconds({ seconds: 100, sending: true })).toBe(100);
    expect(sendingSeconds({ seconds: 100, sending: false })).toBe(0);
    expect(sendingSeconds({ seconds: 5, sending: true, sendSeconds: 9 })).toBe(5);
    const now = Date.now();
    const [d] = minutesByDay([{ at: now, seconds: 120, sending: true, sendSeconds: 30 }], 1, now);
    expect([d.send, d.receive]).toEqual([0.5, 1.5]);
  });
});

describe('advice', () => {
  const none = { mixed: [], fist: null, week: { seconds: 0, sending: 0 } };
  it('puts each character beside its own figure', () => {
    const [a] = advice({ ...none, chars: [{ t: 'O', n: 10, accuracy: 0.4 }, { t: 'U', n: 10, accuracy: 0.3 }, { t: 'J', n: 10, accuracy: 0.5 }] });
    expect(a.why).toBe('In the last 30 days you copied U correctly 30% of the time, O 40% and J 50%. This round plays only them.');
  });
  it('one weak character: the round it opens favours that character', () => {
    const [a] = advice({ ...none, chars: [{ t: 'U', n: 10, accuracy: 0.3 }] });
    expect(a.to).toEqual(['practice', 'copy', 'only', 'U']);
  });
});

describe('getting back after a miss', () => {
  it('misses with no right character after them are not a recovery', () => {
    expect(recoveryLength(compareCopy('KMRSU', 'KMAAA'))).toBeNull();
    expect(recoveryLength(compareCopy('KMRSUKMR', 'KAASUKAA'))).toBe(2);
    expect(compareCopy('KMRSUKMR', 'KAASUKAA').unrecovered).toBe(2);
  });
});

describe('the word whose rhythm is drawn after sending', () => {
  it('is the first with a mistake, not the last', () => {
    expect(rhythmWords('MW TI AUSA', 'MW TE AUSA')).toEqual({ want: [1, 1], got: [1, 1] });
    expect(rhythmWords('CQ CQ DE', 'CQ CQ DE')).toEqual({ want: [2, 2], got: [2, 2] });
  });
  it('takes both words when a space was left out or put in', () => {
    expect(rhythmWords('CQ DE K', 'CQDE K')).toEqual({ want: [0, 1], got: [0, 0] });
    expect(rhythmWords('CQ DE K', 'CQ D E K')).toEqual({ want: [1, 1], got: [1, 2] });
  });
});
