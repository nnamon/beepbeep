// Comparing what was sent with what was received, and turning a fist report
// into one actionable note.

import { displayToken, patternOf } from '../morse/code';
import { align, textTokens, type AlignOp } from '../util/text';
import type { FistReport } from './fist';

export interface CopyResult {
  ops: AlignOp[];
  /** Tokens of the wanted text, excluding spaces. */
  total: number;
  correct: number;
  /** Characters typed that were not sent (spaces excluded). */
  extra: number;
  /** Right characters over sent characters plus extra ones, so typing more can't raise it. */
  accuracy: number;
  /** Wanted -> got pairs for substitutions (characters only). */
  confusions: { want: string; got: string }[];
  /** Lengths of each run of consecutive misses (the IFR measure). */
  missRuns: number[];
  /** Characters missed at the very end, with no right one after them: 0 if the last one was right. */
  unrecovered: number;
}

export function compareCopy(want: string, got: string): CopyResult {
  const a = textTokens(want);
  const b = textTokens(got);
  const ops = align(a, b);
  let total = 0;
  let correct = 0;
  let extra = 0;
  const confusions: { want: string; got: string }[] = [];
  const missRuns: number[] = [];
  let run = 0;
  for (const o of ops) {
    if (o.op === 'ins') {
      if (o.got !== ' ') extra++;
      continue;
    }
    if (o.want === ' ') continue;
    if (o.op === 'match') {
      total++;
      correct++;
      if (run) missRuns.push(run);
      run = 0;
    } else if (o.op === 'sub' || o.op === 'del') {
      total++;
      run++;
      if (o.op === 'sub' && o.got !== ' ') confusions.push({ want: o.want, got: o.got });
    }
  }
  if (run) missRuns.push(run);
  return { ops, total, correct, extra, accuracy: total + extra ? correct / (total + extra) : 1, confusions, missRuns, unrecovered: run };
}

/**
 * A score as a whole percentage, with one decimal where rounding would show a
 * mark that wasn't reached: 89.7% is not the 90% that offers the next lesson.
 */
export function shownPct(accuracy: number, marks: readonly number[]): string {
  const whole = Math.round(accuracy * 100);
  return marks.some((m) => accuracy < m && whole >= Math.round(m * 100)) ? `${(Math.floor(accuracy * 1000) / 10).toFixed(1)}%` : `${whole}%`;
}

/** A round of separate answers, each compared on its own, added up. */
export function compareRound(answers: readonly { want: string; got: string }[]): CopyResult {
  const parts = answers.map((a) => compareCopy(a.want, a.got));
  const total = parts.reduce((n, r) => n + r.total, 0);
  const correct = parts.reduce((n, r) => n + r.correct, 0);
  const extra = parts.reduce((n, r) => n + r.extra, 0);
  return {
    ops: parts.flatMap((r) => r.ops),
    total,
    correct,
    extra,
    accuracy: total + extra ? correct / (total + extra) : 1,
    confusions: parts.flatMap((r) => r.confusions),
    missRuns: parts.flatMap((r) => r.missRuns),
    unrecovered: parts.at(-1)?.unrecovered ?? 0,
  };
}

/** Average characters needed to get back in step after a miss (lower is better). */
export function recoveryLength(r: CopyResult): number | null {
  // Misses up to the very end were not followed by a right one, so they say nothing about getting back.
  const runs = r.unrecovered ? r.missRuns.slice(0, -1) : r.missRuns;
  if (!runs.length) return null;
  return runs.reduce((a, b) => a + b, 0) / runs.length;
}

export interface SendIssue {
  kind: 'merged-words' | 'split-word' | 'merged-letters' | 'split-letter' | 'other';
  /** Index into the received tokens where it shows. */
  at: number;
  detail: string;
}

/**
 * Finds spacing mistakes by comparing word and letter boundaries, e.g. "CALL ES"
 * received as "CALLES" (word gap too short) or "R" received as "EN" (a gap
 * inside a letter ran long).
 */
export function spacingIssues(intended: string, received: string): SendIssue[] {
  const a = textTokens(intended);
  const b = textTokens(received);
  const issues: SendIssue[] = [];
  const ops = align(a, b);
  /** The received word around token `at`, as received (spaces inside it kept for a split). */
  const wordAt = (at: number, from = at, to = at) => {
    let i = from;
    let j = to;
    while (i > 0 && b[i - 1] !== ' ') i--;
    while (j < b.length - 1 && b[j + 1] !== ' ') j++;
    return b.slice(i, j + 1).map(displayToken).join('');
  };
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i];
    if (o.op === 'del' && o.want === ' ') {
      const at = ops.slice(0, i).filter((x) => x.op !== 'del').length;
      issues.push({ kind: 'merged-words', at, detail: b.length ? wordAt(Math.min(at, b.length - 1)) : '' });
    } else if (o.op === 'ins' && o.got === ' ') {
      // Both halves, with the space that split them: "9V1 NE".
      const left = o.gi > 0 ? wordAt(o.gi - 1) : '';
      const right = o.gi < b.length - 1 ? wordAt(o.gi + 1) : '';
      issues.push({ kind: 'split-word', at: o.gi, detail: `${left} ${right}`.trim() });
    } else if (o.op === 'sub' && o.got !== ' ' && o.want !== ' ') {
      // The alignment may put the extra or missing letter on either side.
      const prev = ops[i - 1];
      const next = ops[i + 1];
      const p = (t: string) => patternOf(t) ?? '#';
      // Each returns the letters involved, e.g. "ET" (ran together as A) or "EN" (R split).
      const merged = (x: AlignOp | undefined, before = false) => {
        if (!x || x.op !== 'del' || x.want === ' ') return null;
        const pair = before ? x.want + o.want : o.want + x.want;
        return p(o.got) === (before ? p(x.want) + p(o.want) : p(o.want) + p(x.want)) ? pair : null;
      };
      const split = (x: AlignOp | undefined, before = false) => {
        if (!x || x.op !== 'ins' || x.got === ' ') return null;
        const parts = before ? x.got + o.got : o.got + x.got;
        return p(o.want) === (before ? p(x.got) + p(o.got) : p(o.got) + p(x.got)) ? parts : null;
      };
      const m = merged(next) ?? merged(prev, true);
      const sp = m ? null : (split(next) ?? split(prev, true));
      if (m) {
        issues.push({ kind: 'merged-letters', at: o.gi, detail: `${m} as ${o.got}` });
        if (merged(next)) i++;
      } else if (sp) {
        issues.push({ kind: 'split-letter', at: o.gi, detail: `${o.want} as ${sp}` });
        if (split(next)) i++;
      }
    }
  }
  return issues;
}

/** One line for a spacing issue, e.g. "Letters ran together: ET as A." */
export function describeIssue(i: SendIssue): string {
  switch (i.kind) {
    case 'merged-words':
      return i.detail ? `2 words read as 1: ${i.detail}.` : '2 words read as 1.';
    case 'split-word':
      return i.detail ? `1 word read as 2: ${i.detail}.` : '1 word read as 2.';
    case 'merged-letters':
      return `Letters ran together: ${i.detail}.`;
    case 'split-letter':
      return `Letter split in 2: ${i.detail}.`;
    default:
      return i.detail;
  }
}

export type Tolerance = 'tight' | 'normal' | 'loose';
const TOL: Record<Tolerance, number> = { tight: 0.6, normal: 1, loose: 1.5 };

/** Timing that earns no note, lowest and highest: what the gauges shade. A long word gap never earns one. */
export function okRanges(tolerance: Tolerance = 'normal') {
  const t = TOL[tolerance];
  return {
    weighting: [1 - 0.3 * t, 1 + 0.45 * t],
    dahRatio: [3 - 0.5 * t, 3 + 0.8 * t],
    wordGap: [7 - 1.5 * t, Infinity],
    charGap: [3 - 0.6 * t, 3 + 1.5 * t],
  };
}

/**
 * Where a measurement sits on its gauge, in percent. The scale runs from 0.35 to 1.85 times the
 * aim, so every range above ends inside it, except one with no upper end.
 */
export const gaugeAt = (v: number, aim: number) => Math.max(0, Math.min(100, ((v / aim - 0.35) / 1.5) * 100));

/** What the note says when there is nothing to correct. */
export const WITHIN = 'Your timing is within range.';

/** One actionable adjustment, the most important first, with its measurement. */
export function oneNote(report: FistReport | null, issues: SendIssue[] = [], tolerance: Tolerance = 'normal'): string {
  const has = (k: SendIssue['kind']) => issues.some((i) => i.kind === k);
  // With the measurement where there is one that shows it, or what was read where there is not.
  const at = (v: number | null | undefined, aim: number, short: boolean) => (v !== null && v !== undefined && (short ? v < aim : v > aim) ? ` The gaps average ${v.toFixed(1)} units, aim ${aim}.` : '');
  if (has('merged-words')) return `Word gap short: 2 words were read as 1.${at(report?.wordGap, 7, true)}`;
  if (has('merged-letters')) return `Letter gap short: 2 letters were read as 1.${at(report?.charGap, 3, true)}`;
  if (has('split-letter')) return 'Gap inside a letter long: it was read as 2 letters.';
  if (has('split-word')) return `Gap inside a word long: it was read as 2 words.${at(report?.charGap, 3, false)}`;
  if (!report) return 'Not enough sending to measure.';
  const t = TOL[tolerance];
  const ok = okRanges(tolerance);
  const f = (x: number) => x.toFixed(1);
  const w = report.weighting;
  if (w !== null && w > ok.weighting[1]) return `Dits long against the gaps inside letters: ${w.toFixed(2)}, aim 1.0.`;
  if (w !== null && w < ok.weighting[0]) return `Dits short against the gaps inside letters: ${w.toFixed(2)}, aim 1.0.`;
  const d = report.dahRatio;
  if (d !== null && d < ok.dahRatio[0]) return `Dahs short: ${f(d)} dits, aim 3.`;
  if (d !== null && d > ok.dahRatio[1]) return `Dahs long: ${f(d)} dits, aim 3.`;
  if (report.wordGap !== null && report.wordGap < ok.wordGap[0]) return `Word gaps short: ${f(report.wordGap)} units, aim 7.`;
  const c = report.charGap;
  if (c !== null && c < ok.charGap[0]) return `Letter gaps short: ${f(c)} units, aim 3.`;
  // Long letter gaps are shown against their aim too, so a note must not call them fine.
  if (c !== null && c > ok.charGap[1]) return `Letter gaps long: ${f(c)} units, aim 3.`;
  if (report.ditSpread > 0.25 * t) return `Dit length varies by ${Math.round(report.ditSpread * 100)}%.`;
  if (Math.abs(report.drift) > 3 * t)
    return `Speed ${report.drift > 0 ? 'rose' : 'fell'} ${Math.abs(report.drift).toFixed(0)} wpm per minute.`;
  return WITHIN;
}

/**
 * Which words to draw side by side after sending: the first with a mistake in it, or the last if all were right.
 * Word numbers in the text and in what was read, `from` up to and including `to`: a space left out joins 2 words
 * of the text, and one too many splits a word in 2.
 */
export function rhythmWords(want: string, got: string): { want: [number, number]; got: [number, number] } {
  let w = 0;
  let g = 0;
  for (const o of align(textTokens(want), textTokens(got))) {
    const space = { want: o.op !== 'ins' && o.want === ' ', got: o.op !== 'del' && o.got === ' ' };
    if (o.op !== 'match') return { want: [w, w + (space.want ? 1 : 0)], got: [g, g + (space.got ? 1 : 0)] };
    if (space.want) w++;
    if (space.got) g++;
  }
  return { want: [w, w], got: [g, g] };
}

/** Time spent keying one answer: from the first press to the last release. Nothing keyed is no time, however long the wait. */
export function keyedMs(first: number, last: number): number {
  return first > 0 ? Math.max(0, last - first) : 0;
}
