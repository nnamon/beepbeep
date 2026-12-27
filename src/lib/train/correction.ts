// The one mistake of a round worth practising first, and the drill for it.

import { displayToken } from '../morse/code';
import { align, textTokens } from '../util/text';
import { encodePart } from '../util/path';
import { nameOf } from './compare';

export interface Correction {
  text: string;
  action: string;
  to: string[];
  /** In how many prompts it was made: one bad prompt is not a habit. */
  times: number;
}

/** From each prompt and its answer. Only characters of the lesson have a drill; null when there is nothing to correct. */
export function correction(rows: readonly { want: string; got: string }[], known: readonly string[]): Correction | null {
  const mixed = new Map<string, { want: string; got: string; n: number; rows: Set<number> }>();
  const missed = new Map<string, number>();
  const missedIn = new Map<string, Set<number>>();
  for (const [k, r] of rows.entries()) {
    for (const o of align(textTokens(r.want), textTokens(r.got))) {
      if (o.op === 'match' || o.op === 'ins' || o.want === ' ' || !known.includes(o.want)) continue;
      missed.set(o.want, (missed.get(o.want) ?? 0) + 1);
      missedIn.set(o.want, (missedIn.get(o.want) ?? new Set()).add(k));
      if (o.op !== 'sub' || !known.includes(o.got)) continue;
      const id = `${o.want} ${o.got}`;
      mixed.set(id, { want: o.want, got: o.got, n: (mixed.get(id)?.n ?? 0) + 1, rows: (mixed.get(id)?.rows ?? new Set<number>()).add(k) });
    }
  }
  const pair = [...mixed.values()].sort((a, b) => b.n - a.n)[0];
  const one = [...missed.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!one) return null;
  const times = (n: number) => (n === 1 ? '' : ` ${n} times`);
  if (pair && pair.n >= one[1]) {
    return {
      text: `You typed ${nameOf(pair.got)} instead of ${nameOf(pair.want)}${times(pair.n)}.`,
      action: `Tell ${displayToken(pair.want)} and ${displayToken(pair.got)} apart`,
      to: ['practice', 'pair', encodePart(pair.want), encodePart(pair.got)],
      times: pair.rows.size,
    };
  }
  return {
    text: `You missed ${nameOf(one[0])} ${one[1] === 1 ? 'once' : `${one[1]} times`}.`,
    action: `Practise ${nameOf(one[0])}`,
    to: ['practice', 'copy', 'only', encodePart(one[0])],
    times: missedIn.get(one[0])!.size,
  };
}
