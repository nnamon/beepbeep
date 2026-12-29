import { describe, expect, it } from 'vitest';
import { firstMove, type RoundFacts } from './roundend';
import { correction } from './correction';

const plain: RoundFacts = { step: null, next: false, back: false, lesson: false, slips: 0, partial: false };

describe('what to press after a round', () => {
  it.each<[string, Partial<RoundFacts>, string]>([
    ['nothing special', {}, 'again'],
    ['one slip is not worth a drill of its own', { slips: 1 }, 'again'],
    ['the same slip twice', { slips: 2 }, 'fix'],
    ['the next lesson comes before a slip', { lesson: true, slips: 3 }, 'lesson'],
    ['opened for a mistake made in another drill', { back: true, slips: 2 }, 'back'],
    ['the same, ended early', { back: true, partial: true }, 'full'],
    ['ended early', { partial: true }, 'full'],
    ['ended early with one slip', { partial: true, slips: 1 }, 'full'],
    ['Today, a step of one round ended early', { step: { done: false, rounds: 1 }, next: true, partial: true }, 'full'],
    ['Today, more rounds to go', { step: { done: false, rounds: 2 }, next: true, slips: 4 }, 'todayRound'],
    ['Today, step done', { step: { done: true, rounds: 2 }, next: true, lesson: true, slips: 4 }, 'todayNext'],
    ['Today all done, and a lesson opened', { step: { done: true, rounds: 1 }, next: false, lesson: true }, 'lesson'],
    ['Today all done', { step: { done: true, rounds: 1 }, next: false }, 'home'],
  ])('%s', (_, facts, move) => {
    expect(firstMove({ ...plain, ...facts })).toBe(move);
  });

  it('counts how often the mistake was made', () => {
    const known = ['K', 'M', 'R'];
    expect(correction([{ want: 'KM', got: 'KR' }], known)?.times).toBe(1);
    expect(correction([{ want: 'KM', got: 'KR' }, { want: 'MM', got: 'RM' }], known)?.times).toBe(2);
    // Twice in one prompt is still one prompt.
    expect(correction([{ want: 'MM', got: 'RR' }], known)?.times).toBe(1);
    expect(correction([{ want: 'KM', got: 'KM' }], known)).toBeNull();
  });
});
