import { describe, expect, it } from 'vitest';
import { shownPct } from './scoring';

describe('a score shown beside a mark to reach', () => {
  it.each([
    [61 / 68, [0.9], '89.7%'],
    [0.8996, [0.9], '89.9%'],
    [0.9, [0.9], '90%'],
    [18 / 20, [0.8, 0.9], '90%'],
    [0.846, [0.85, 0.9], '84.6%'],
    [0.754, [0.9], '75%'],
    [1, [0.9], '100%'],
  ])('%f against %j is %s', (a, marks, shown) => expect(shownPct(a, marks)).toBe(shown));
});
