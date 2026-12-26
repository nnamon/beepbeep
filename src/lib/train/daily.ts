// Sessions gathered by day, for the charts on Progress.

import { localDay } from './today';

/** One point a day, the median of that day's: several drills at different speeds in one day are not a rise and a fall. */
export function byDay(points: readonly { t: number; y: number }[], how: 'middle' | 'highest' = 'middle'): { t: number; y: number }[] {
  const days = new Map<number, { t: number; y: number }[]>();
  for (const p of points) {
    const d = localDay(p.t);
    days.set(d, [...(days.get(d) ?? []), p]);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, ps]) => {
      const ys = ps.map((p) => p.y).sort((a, b) => a - b);
      const mid = ys.length >> 1;
      const t = ps[ps.length - 1].t;
      if (how === 'highest') return { t, y: ys[ys.length - 1] };
      return { t, y: ys.length % 2 ? ys[mid] : (ys[mid - 1] + ys[mid]) / 2 };
    });
}

/** The seconds of a session that were your own sending. Drills that also play Morse record them apart. */
export function sendingSeconds(s: { seconds: number; sending: boolean; sendSeconds?: number }): number {
  return s.sendSeconds !== undefined ? Math.max(0, Math.min(s.seconds, s.sendSeconds)) : s.sending === true ? s.seconds : 0;
}

export interface DayMinutes {
  /** Any moment of the day, ms. */
  t: number;
  receive: number;
  send: number;
}

/** Minutes practised on each of the last `n` days, oldest first; days without practice are 0. */
export function minutesByDay(sessions: readonly { at: number; seconds: number; sending: boolean; sendSeconds?: number }[], n: number, now = Date.now()): DayMinutes[] {
  const today = localDay(now);
  const out: DayMinutes[] = Array.from({ length: n }, (_, i) => {
    // By the calendar, not 24 hours at a time, so a clock change does not skip a day.
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - (n - 1 - i));
    return { t: d.getTime(), receive: 0, send: 0 };
  });
  for (const s of sessions) {
    const i = n - 1 - (today - localDay(s.at));
    if (i < 0 || i >= n || !Number.isFinite(s.seconds)) continue;
    const mine = sendingSeconds(s);
    out[i].send += mine / 60;
    out[i].receive += (s.seconds - mine) / 60;
  }
  return out;
}
