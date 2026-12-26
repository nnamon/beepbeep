// Pairs of characters that are easy to mix up, for the Tell two apart drill:
// your own mix-ups first, then pairs whose rhythms are alike.

import { localDay } from '../util/day';

/** Characters whose rhythms differ by one dit or dah, or are each other's mirror image. */
const ALIKE: [string, string][] = [
  ['K', 'R'], ['K', 'M'], ['S', 'U'], ['A', 'U'], ['R', 'L'], ['A', 'W'], ['W', 'P'], ['M', 'O'], ['I', 'S'], ['E', 'I'],
  ['E', 'T'], ['A', 'N'], ['T', 'M'], ['W', 'J'], ['P', 'J'], ['F', 'L'], ['N', 'D'], ['K', 'Y'], ['U', 'V'], ['U', 'F'],
  ['G', 'O'], ['G', 'Z'], ['Q', 'Y'], ['S', 'H'], ['H', '5'], ['V', '4'], ['V', '3'], ['D', 'B'], ['B', '6'], ['J', '1'],
  ['C', 'Y'], ['K', 'C'], ['D', 'X'], ['B', 'X'], ['4', '5'], ['3', '4'], ['2', '3'], ['1', '2'], ['6', '7'], ['7', '8'], ['8', '9'], ['9', '0'],
  ['Z', '7'], ['.', ','], ['.', '?'], ['/', 'X'], ['<AR>', '<SK>'], ['<KN>', '<BK>'], ['<BT>', '6'],
];

export interface Mixed {
  want: string;
  got: string;
  count: number;
  last?: number;
  days?: Record<string, number>;
}

export interface MixedPair extends Mixed {
  /** False when some of them were counted before each day had its own count, so `count` is not only the last 30 days. */
  dated: boolean;
}

/** Days a mix-up counts for after it last happened. */
const RECENT_DAYS = 30;

const same = (a: [string, string], b: [string, string]) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);

/**
 * The pairs you have mixed up lately, most often first. H typed for 5 and 5
 * typed for H are one pair; it goes the way round that happens more.
 */
export function mixedPairs(rows: readonly Mixed[], known: readonly string[], now = Date.now()): MixedPair[] {
  const has = new Set(known);
  const today = localDay(now);
  const out: (MixedPair & { most: number; last: number })[] = [];
  for (const r of rows) {
    if (typeof r.want !== 'string' || typeof r.got !== 'string' || !Number.isFinite(r.count) || r.want === r.got) continue;
    if (!has.has(r.want) || !has.has(r.got) || (r.last ?? now) < now - RECENT_DAYS * 864e5) continue;
    // Only the days since then. Those from before days were kept are one number, all or none of it.
    const byDay = Object.entries(r.days ?? {});
    const old = r.count - byDay.reduce((a, [, n]) => a + n, 0);
    const recent = byDay.filter(([d]) => Number(d) > today - RECENT_DAYS).reduce((a, [, n]) => a + n, 0);
    const count = byDay.length ? recent : old;
    if (count <= 0) continue;
    const dated = byDay.length > 0;
    const last = r.last ?? now;
    const twin = out.find((x) => same([x.want, x.got], [r.want, r.got]));
    if (!twin) out.push({ want: r.want, got: r.got, count, most: count, dated, last });
    else {
      twin.count += count;
      twin.dated &&= dated;
      twin.last = Math.max(twin.last, last);
      if (count > twin.most) Object.assign(twin, { want: r.want, got: r.got, most: count });
    }
  }
  return out.sort((a, b) => b.count - a.count).map(({ want, got, count, dated, last }) => ({ want, got, count, dated, last }));
}

/** Pairs to choose from: yours, then alike ones with a new character of the lesson, then other alike ones. */
export function pairChoices(mixed: readonly Mixed[], known: readonly string[], added: readonly string[], most = 6): [string, string][] {
  const has = new Set(known);
  const fresh = new Set(added);
  const alike = ALIKE.filter(([a, b]) => has.has(a) && has.has(b));
  const isNew = (p: [string, string]) => fresh.has(p[0]) || fresh.has(p[1]);
  const out: [string, string][] = [];
  for (const p of [...mixed.map((m): [string, string] => [m.want, m.got]), ...alike.filter(isNew), ...alike.filter((p) => !isNew(p)).reverse()]) {
    if (out.length < most && !out.some((x) => same(x, p))) out.push(p);
  }
  // No alike pair in a small lesson: its first two characters.
  if (!out.length && known.length >= 2) out.push([known[known.length - 2], known[known.length - 1]]);
  return out;
}
