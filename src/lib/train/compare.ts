// An answer set beside what it should have been, column by column, and its
// first mistake in a sentence. Every difference has a column of its own, so an
// answer with a letter missing or one too many never looks all right.

import { displayToken, isProsign, signName } from '../morse/code';
import { align, textTokens } from '../util/text';

export interface Column {
  /** What it should have been, and what came; empty where there is nothing on that side. */
  want: string;
  got: string;
  ok: boolean;
}

export const UNKNOWN = '\u2047';

/** A character in a sentence: a punctuation mark goes by its name, as a dot on its own reads as the end of the sentence. */
export const nameOf = (t: string) => (isProsign(t) ? '' : signName(t).replace(/ \(.*/, '')) || displayToken(t);

/** The columns, split into words so lines break between them. A gap that is missing or extra is a column too. */
export function compareWords(want: string, got: string): Column[][] {
  const words: Column[][] = [[]];
  for (const o of align(textTokens(want), textTokens(got))) {
    const c: Column = { want: o.op === 'ins' ? '' : o.want, got: o.op === 'del' ? '' : o.got, ok: o.op === 'match' };
    if (c.ok && c.want === ' ') words.push([]);
    else words[words.length - 1].push(c);
  }
  return words.filter((w) => w.length);
}

/** The first mistake, and how many more there are. Empty if there is none. `how`: typed by the learner, or keyed and decoded. */
export function firstMistake(want: string, got: string, how: 'typed' | 'sent'): string {
  const all = compareWords(want, got).flatMap((w, i, ws) => (i < ws.length - 1 ? [...w, { want: ' ', got: ' ', ok: true }] : w));
  const wrong = all.filter((c) => !c.ok);
  if (!wrong.length) return '';
  if (!textTokens(got).length) return how === 'typed' ? 'You typed nothing.' : "BeepBeep didn't read any Morse.";
  const at = all.indexOf(wrong[0]);
  const c = wrong[0];
  const name = nameOf;
  const a = (t: string) => (name(t) === displayToken(t) ? name(t) : `${/^[aeiou]/.test(name(t)) ? 'an' : 'a'} ${name(t)}`);
  // The letter before it, to say where it was: spaces don't count.
  const before = all.slice(0, at).filter((x) => x.want !== ' ' && x.got !== ' ').pop();
  const place = before ? ` after ${name(before.want || before.got)}` : ' at the start';
  const letters = all.filter((x) => x.want && x.want !== ' ');
  let text: string;
  if (c.want === ' ' && !c.got) text = `The gap between words${place} was missing.`;
  else if (c.got === ' ' && !c.want) text = `There was an extra gap${place}.`;
  else if (!c.got) text = letters.length > 1 && letters[letters.length - 1] === c ? `The ${name(c.want)} at the end was missing.` : letters[0] === c ? `The ${name(c.want)} at the start was missing.` : `The ${name(c.want)}${place} was missing.`;
  else if (!c.want) text = `There was an extra ${c.got === UNKNOWN ? 'sound' : name(c.got)}${place}.`;
  else if (c.want === ' ') text = `There was ${a(c.got)} where the gap${place} should be.`;
  else if (c.got === ' ') text = `There was a gap where ${a(c.want)} should be.`;
  else if (c.got === UNKNOWN) text = `The ${name(c.want)} could not be read.`;
  else text = how === 'typed' ? `You typed ${a(c.got)} instead of ${a(c.want)}.` : `Your ${name(c.want)} was read as ${a(c.got)}.`;
  const more = wrong.length - 1;
  return more ? `${text} There ${more === 1 ? 'is 1 other difference' : `are ${more} other differences`}.` : text;
}

/**
 * The mistakes in a long answer, each with the 3 characters either side of it.
 * Mistakes that close together share one window. Extra characters count too.
 */
export function missWindows(want: string, got: string, around = 3): { want: string; got: string }[] {
  const ops = align(textTokens(want), textTokens(got));
  const spans: [number, number][] = [];
  ops.forEach((o, i) => {
    if (o.op === 'match') return;
    const a = Math.max(0, i - around);
    const b = Math.min(ops.length - 1, i + around);
    const last = spans[spans.length - 1];
    if (last && a <= last[1] + 1) last[1] = b;
    else spans.push([a, b]);
  });
  return spans.map(([a, b]) => {
    const part = ops.slice(a, b + 1);
    return {
      want: part.map((o) => (o.op === 'ins' ? '' : o.want)).join('').trim(),
      got: part.map((o) => (o.op === 'del' ? '' : o.got)).join('').trim(),
    };
  });
}
