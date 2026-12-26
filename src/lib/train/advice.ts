// What to work on, from your own results: at most three, each with the
// figure behind it and the drill that practises it.

import { displayToken } from '../morse/code';
import { encodePart } from '../util/path';
import type { FistReport } from './fist';
import { oneNote, WITHIN, type Tolerance } from './scoring';
import type { MixedPair } from './pairs';
import { localDay } from '../util/day';

export interface Advice {
  id: 'weak' | 'pair' | 'timing' | 'sending';
  title: string;
  /** The figures behind it. */
  why: string;
  /** One line for each character. */
  lines?: string[];
  action: string;
  to: string[];
}

export interface AdviceInput {
  /** Copying accuracy per character over the last 30 days. */
  chars: { t: string; n: number; accuracy: number }[];
  mixed: MixedPair[];
  fist: FistReport | null;
  /** When that sending was. */
  fistAt?: number;
  /** The Timing notes setting. */
  tolerance?: Tolerance;
  /** Practice in the last 7 days. */
  week: { seconds: number; sending: number };
}

/** Answers needed before a character's accuracy says anything. */
const ENOUGH = 5;
const WEAK = 0.8;

const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** The note Send drill gives for this sending, by the same limits as the gauges; null when it has nothing to correct. */
export function timingNote(f: FistReport, tolerance: Tolerance = 'normal'): string | null {
  const note = oneNote(f, [], tolerance);
  return note === oneNote(null) || note === WITHIN ? null : note;
}

/** "today", "yesterday" or "5 days ago". */
export function ago(at: number, now = Date.now()): string {
  const d = localDay(now) - localDay(at);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

export function advice(i: AdviceInput): Advice[] {
  const out: Advice[] = [];
  const top = i.mixed[0];
  if (top && top.count >= 2) {
    const [a, b] = [displayToken(top.want), displayToken(top.got)];
    out.push({
      id: 'pair',
      title: `Tell ${a} and ${b} apart`,
      why: top.dated
        ? `You mixed them up ${top.count} times in the last 30 days.`
        : `You mixed them up ${top.count} times${top.last ? `, most recently ${ago(top.last)}` : ''}.`,
      action: 'Practise the pair',
      to: ['practice', 'pair', encodePart(top.want), encodePart(top.got)],
    });
  }
  const weak = i.chars.filter((c) => c.n >= ENOUGH && c.accuracy < WEAK).sort((a, b) => a.accuracy - b.accuracy).slice(0, 3);
  if (weak.length) {
    const names = list(weak.map((c) => displayToken(c.t)));
    out.push({
      id: 'weak',
      title: `Copy ${names}`,
      why: `Your copying in the last 30 days. ${weak.length > 1 ? 'This round uses only these characters.' : 'It comes up more often in this round.'}`,
      lines: weak.map((c) => `${displayToken(c.t)} · ${Math.round(c.accuracy * c.n)} of ${c.n} right`),
      action: `Practise ${names}`,
      to: ['practice', 'copy', 'only', ...weak.map((c) => encodePart(c.t))],
    });
  }
  const timing = i.fist && timingNote(i.fist, i.tolerance);
  if (timing) out.push({ id: 'timing', title: 'Sending timing', why: i.fistAt && ago(i.fistAt) !== 'today' ? `${timing} Last practised ${ago(i.fistAt)}.` : timing, action: 'Open the Send drill', to: ['practice', 'send'] });
  // A week with little practice says nothing about the balance.
  if (i.week.seconds >= 20 * 60 && i.week.sending / i.week.seconds < 0.2) {
    out.push({
      id: 'sending',
      title: 'Send more',
      why: `Sending was ${Math.round((i.week.sending / i.week.seconds) * 100)}% of your practice in the last 7 days (aim for 20% or more).`,
      action: 'Open Hear it, send it',
      to: ['practice', 'hear-send'],
    });
  }
  return out.slice(0, 3);
}
