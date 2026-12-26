// Today's session as the app sees it: its steps, which are done, and the one
// you are on. Practice lists it, and while you work through it a line above
// each drill (TodayBar) says where you are and opens the next step.

import { confusions, getItems, getKv, onRecorded, qsos, sessions, setKv } from './db';
import { settings } from './settings.svelte';
import { currentLevel } from '../train/session';
import { classById } from '../train/classes';
import { mixedPairs, type Mixed } from '../train/pairs';
import { accuracy, windowStats } from '../train/srs';
import { drillOf, localDay, todaySteps, type Step } from '../train/today';
import { displayToken } from '../morse/code';
import { route } from './router.svelte';

/** Kept for this tab, so reloading a drill keeps the line above it. A new day starts afresh. */
const RUNNING = 'beepbeep.today';
function keptRunning(): boolean {
  try {
    return sessionStorage.getItem(RUNNING) === String(localDay());
  } catch {
    return false;
  }
}

const state = $state({
  day: localDay(),
  fresh: [] as string[],
  weak: [] as string[],
  mixed: null as Mixed | null,
  modes: [] as string[],
  ticked: [] as string[],
  /** When each kind of session was last recorded, by drill. */
  last: {} as Record<string, number>,
  /** You opened a step from Today's list: the line above the drill shows until you are back on Practice. */
  running: keptRunning(),
  /** Any practice recorded yet; null until known. */
  practised: null as boolean | null,
});

/** The LICW stage whose exercises Practice lists. BC1 and BC2 follow the carousel lesson you are on. */
export function licwStage() {
  const id = settings.licwClass;
  if (id === 'bc1' || id === 'bc2') return classById(currentLevel().id.startsWith('licw-bc2') ? 'bc2' : 'bc1')!;
  return classById(id) ?? classById('bc1')!;
}

let reads = 0;

/** Reads what has been done today and what needs practice. Stored progress that can't be read counts as none. */
export async function refreshToday(): Promise<void> {
  const me = ++reads;
  const level = currentLevel();
  const day = localDay();
  try {
    const [rx, list, logged, mine, mixed] = await Promise.all([
      getItems('rx:'),
      sessions(),
      qsos(),
      getKv<{ day: number; ids: string[] }>('today', { day, ids: [] }),
      confusions(),
    ]);
    if (me !== reads) return;
    const since = Date.now() - 30 * 864e5;
    state.fresh = level.added.filter((c) => {
      const st = rx.get(`rx:${c}`);
      return !st || st.seen < 10 || (accuracy(st) ?? 0) < 0.9;
    });
    state.weak = level.known
      .filter((c) => !level.added.includes(c))
      .map((c) => ({ c, w: windowStats(rx.get(`rx:${c}`), since) }))
      .filter((x) => x.w && x.w.n >= 5 && x.w.accuracy < 0.8)
      .sort((a, b) => a.w!.accuracy - b.w!.accuracy)
      .slice(0, 3)
      .map((x) => x.c);
    state.mixed = mixedPairs(mixed, level.known).find((m) => m.count >= 2) ?? null;
    const modes = new Set(list.filter((x) => localDay(x.at) === day).map((x) => x.mode));
    if (logged.some((q) => localDay(q.at) === day)) modes.add('qso');
    state.modes = [...modes];
    const last: Record<string, number> = {};
    for (const x of list) if (Number.isFinite(x.at)) last[drillOf(x)] = Math.max(last[drillOf(x)] ?? 0, x.at);
    for (const q of logged) if (Number.isFinite(q.at)) last.qso = Math.max(last.qso ?? 0, q.at);
    state.last = last;
    state.ticked = mine.day === day && Array.isArray(mine.ids) ? mine.ids : [];
    state.practised = list.length > 0 || logged.length > 0;
  } catch {
    if (me !== reads) return;
    state.modes = [];
    state.practised = false;
  }
  state.day = day;
}
onRecorded.add(() => void refreshToday());

export function steps(): Step[] {
  const level = currentLevel();
  return todaySteps({
    track: settings.track,
    stage: licwStage().id,
    fresh: state.fresh.map(displayToken),
    weak: state.weak.map(displayToken),
    mixed: state.mixed,
    added: [...level.added, ...(level.addedWords ?? [])].map(displayToken),
    sessionMinutes: settings.sessionMinutes,
    day: state.day,
  });
}

/** Done by a session of its kind recorded today. */
export const doneBySession = (s: Step) => s.modes.some((m) => state.modes.includes(m));
export const isDone = (s: Step) => doneBySession(s) || state.ticked.includes(s.id);
/** The first step still to do, leaving out the ones for when there is time. */
export const nextStep = () => steps().find((s) => !s.optional && !isDone(s)) ?? null;
export const practised = () => state.practised;

/** When you last did a drill, in words: "today", "yesterday", "5 days ago". Empty if never. */
export function lastDone(mode: string): string {
  const at = state.last[mode];
  if (!at) return '';
  const days = state.day - localDay(at);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

/** Ticks a step by hand, or takes the tick off. A step done by a session stays done. */
export function toggle(s: Step) {
  if (doneBySession(s)) return;
  state.ticked = state.ticked.includes(s.id) ? state.ticked.filter((x) => x !== s.id) : [...state.ticked, s.id];
  setKv('today', { day: state.day, ids: [...state.ticked] }).catch(() => undefined);
}

export function setRunning(on: boolean) {
  state.running = on;
  try {
    if (on) sessionStorage.setItem(RUNNING, String(localDay()));
    else sessionStorage.removeItem(RUNNING);
  } catch {
    /* Storage is off: the line goes on a reload. */
  }
}

/** The step this screen belongs to while you work through Today, or null. */
export function stepAt(path: readonly string[]): Step | null {
  if (!state.running || path.length < 2 && path[0] !== 'qso') return null;
  const n = (s: Step) => Math.min(s.to.length, path.length);
  return steps().find((s) => s.to.slice(0, n(s)).every((p, i) => p === path[i])) ?? null;
}

/** How a drill's button to go again looks: plain once this step of Today is done, as the next step is then the thing to press. */
export function againKind(): 'primary' | 'secondary' {
  const s = stepAt(route.path);
  return s && isDone(s) ? 'secondary' : 'primary';
}
