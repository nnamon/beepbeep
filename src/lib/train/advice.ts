// What to work on, from your own results: at most three, each with the
// figure behind it and the drill that practises it.

import { displayToken } from '../morse/code';
import { encodePart } from '../util/path';
import type { FistReport } from './fist';
import type { Mixed } from './pairs';

export interface Advice {
  id: 'weak' | 'pair' | 'timing' | 'sending';
  title: string;
  /** The figures behind it. */
  why: string;
  action: string;
  to: string[];
}

export interface AdviceInput {
  /** Copying accuracy per character over the last 30 days. */
  chars: { t: string; n: number; accuracy: number }[];
  mixed: Mixed[];
  fist: FistReport | null;
  /** Practice in the last 7 days. */
  week: { seconds: number; sending: number };
}

/** Answers needed before a character's accuracy says anything. */
const ENOUGH = 5;
const WEAK = 0.8;

const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** The timing figure furthest from its aim, as a feedback note; null when all are near enough. */
export function timingNote(f: FistReport): string | null {
  const notes: { off: number; text: string }[] = [];
  const add = (v: number | null | undefined, aim: number, name: string, unit: string, short: string, long: string) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return;
    const off = Math.abs(v / aim - 1);
    if (off >= 0.18) notes.push({ off, text: `${name} ${v < aim ? short : long}: ${v.toFixed(1)} ${unit}, aim ${aim}.` });
  };
  add(f.charGap, 3, 'Letter gaps', 'units', 'short', 'long');
  add(f.wordGap, 7, 'Word gaps', 'units', 'short', 'long');
  add(f.dahRatio, 3, 'Dahs', 'dits', 'short', 'long');
  return notes.sort((a, b) => b.off - a.off)[0]?.text ?? null;
}

export function advice(i: AdviceInput): Advice[] {
  const out: Advice[] = [];
  const top = i.mixed[0];
  if (top && top.count >= 2) {
    const [a, b] = [displayToken(top.want), displayToken(top.got)];
    out.push({
      id: 'pair',
      title: `Tell ${a} and ${b} apart`,
      why: `You mixed these two up ${top.count} times.`,
      action: 'Practise the pair',
      to: ['practice', 'pair', encodePart(top.want), encodePart(top.got)],
    });
  }
  const weak = i.chars.filter((c) => c.n >= ENOUGH && c.accuracy < WEAK).sort((a, b) => a.accuracy - b.accuracy).slice(0, 3);
  if (weak.length) {
    out.push({
      id: 'weak',
      title: `Copy ${list(weak.map((c) => displayToken(c.t)))}`,
      why: `You copied ${weak.length > 1 ? 'these' : 'it'} right ${list(weak.map((c) => `${Math.round(c.accuracy * 100)}%`))} of the time in the last 30 days. They come up more often in a Pocket round.`.replace(
        'They come',
        weak.length > 1 ? 'They come' : 'It comes',
      ),
      action: 'Start a Pocket round',
      to: ['pocket', 'round', 'characters'],
    });
  }
  const timing = i.fist && timingNote(i.fist);
  if (timing) out.push({ id: 'timing', title: 'Spacing and rhythm of your sending', why: `Last time you sent: ${timing}`, action: 'Open the Send drill', to: ['practice', 'send'] });
  // A week with little practice says nothing about the balance.
  if (i.week.seconds >= 20 * 60 && i.week.sending / i.week.seconds < 0.2) {
    out.push({
      id: 'sending',
      title: 'Send more',
      why: `Sending was ${Math.round((i.week.sending / i.week.seconds) * 100)}% of your practice in the last 7 days, aim 20% or more.`,
      action: 'Open Hear it, send it',
      to: ['practice', 'hear-send'],
    });
  }
  return out.slice(0, 3);
}
