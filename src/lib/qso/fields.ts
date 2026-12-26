// When each thing you copy sounds in a station's transmission, from the
// schedule it is keyed by.

import type { CharSpan } from '../morse/schedule';
import { textTokens } from '../util/text';

/** Every time `value` is sent as whole words, on the schedule's clock (seconds). */
export function whenSent(chars: readonly CharSpan[], value: string): { start: number; end: number }[] {
  const want = textTokens(value.trim().toUpperCase());
  if (!want.length) return [];
  const out: { start: number; end: number }[] = [];
  const edge = (i: number) => chars[i] === undefined || chars[i].token === ' ';
  for (let i = 0; i + want.length <= chars.length; i++) {
    if (edge(i - 1) && edge(i + want.length) && want.every((t, k) => chars[i + k].token === t)) out.push({ start: chars[i].start, end: chars[i + want.length - 1].end });
  }
  return out;
}
