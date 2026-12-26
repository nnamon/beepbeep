import { describe, expect, it } from 'vitest';
import { sameText } from './text';

describe('whether an answer is right', () => {
  it('wants the gaps between words as well as the letters', () => {
    expect(sameText('CQ DE', 'CQ DE')).toBe(true);
    expect(sameText('CQ DE', 'CQDE')).toBe(false);
    expect(sameText('CQ DE', 'C Q DE')).toBe(false);
    // A space typed at the end is not a mistake.
    expect(sameText('CQ DE', 'CQ DE ')).toBe(true);
  });
  it('takes another way of writing a prosign', () => {
    expect(sameText('<BT>', '=')).toBe(true);
    expect(sameText('<AR>', 'AR')).toBe(false);
  });
});
