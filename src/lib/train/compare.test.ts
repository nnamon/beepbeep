import { describe, expect, it } from 'vitest';
import { compareWords, firstMistake, UNKNOWN } from './compare';

const show = (want: string, got: string) => compareWords(want, got).map((w) => w.map((c) => `${c.want || '_'}${c.got || '_'}`).join(' '));

describe('an answer beside what it should have been', () => {
  it('gives every difference a column of its own', () => {
    expect(show('OIO', 'OI')).toEqual(['OO II O_']);
    expect(show('KMR', 'MR')).toEqual(['K_ MM RR']);
    expect(show('KMR', 'KR')).toEqual(['KK M_ RR']);
    expect(show('KM', 'KEM')).toEqual(['KK _E MM']);
    expect(show('KM', 'KQ')).toEqual(['KK MQ']);
    expect(show('CQ DE', 'CQ DE')).toEqual(['CC QQ', 'DD EE']);
    expect(show('CQ DE', 'CQDE')).toEqual(['CC QQ  _ DD EE']);
    expect(show('DE <AR>', 'DE K')).toEqual(['DD EE', '<AR>K']);
    expect(show('KM', '')).toEqual(['K_ M_']);
  });

  it('never looks right when anything differs', () => {
    const texts = ['K', 'KM', 'CQ CQ DE K', 'OIO', 'E E', 'TT', ''];
    for (const want of texts) for (const got of texts) {
      const right = compareWords(want, got).flat().every((c) => c.ok);
      expect(right, `${want} / ${got}`).toBe(want === got);
      expect(firstMistake(want, got, 'typed') === '', `${want} / ${got}`).toBe(want === got);
    }
  });

  it('names the first mistake in a sentence', () => {
    expect(firstMistake('OIO', 'OI', 'sent')).toBe('The O at the end was missing.');
    expect(firstMistake('KMR', 'MR', 'typed')).toBe('The K at the start was missing.');
    expect(firstMistake('KMR', 'KR', 'typed')).toBe('The M after K was missing.');
    expect(firstMistake('KM', 'KQ', 'typed')).toBe('You typed Q instead of M.');
    expect(firstMistake('KM', 'KQ', 'sent')).toBe('Your M was read as Q.');
    expect(firstMistake('CR', 'CRE', 'typed')).toBe('There was an extra E after R.');
    expect(firstMistake('KM', 'EKM', 'typed')).toBe('There was an extra E at the start.');
    expect(firstMistake('CQ DE', 'CQDE', 'sent')).toBe('The gap between words after Q was missing.');
    expect(firstMistake('CQ', 'C Q', 'sent')).toBe('There was an extra gap after C.');
    expect(firstMistake('KM', `K${UNKNOWN}`, 'sent')).toBe('The M could not be read.');
    expect(firstMistake('DE <AR>', 'DE K', 'typed')).toBe('You typed K instead of AR.');
    expect(firstMistake('.', 'Q', 'typed')).toBe('You typed Q instead of a full stop.');
    expect(firstMistake('K?', 'K', 'typed')).toBe('The question mark at the end was missing.');
    expect(firstMistake('K', '', 'typed')).toBe('You typed nothing.');
    expect(firstMistake('K', '', 'sent')).toBe("BeepBeep didn't read any Morse.");
    expect(firstMistake('KMR', 'QMS', 'typed')).toBe('You typed Q instead of K. There is 1 other difference.');
    expect(firstMistake('KMRS', 'QMUA', 'typed')).toBe('You typed Q instead of K. There are 2 other differences.');
  });
});
