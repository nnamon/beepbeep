// What a recorded session was, by the name its screen has.

import { classById } from './classes';

const NAMES: Record<string, string> = {
  copy: 'Copy drill',
  'copy:only': 'Copy drill',
  familiarity: 'Spot the new character',
  pair: 'Tell two apart',
  ttr: 'Time to recognise (TTR)',
  ifr: 'Sound surfing',
  'head-copy': 'Head copy',
  sprint: 'Callsign and word sprint',
  'hear-send': 'Hear it, send it',
  send: 'Send drill',
  live: 'Live decoder',
  qso: 'QSO simulator',
  'pocket-listen': 'Listen only',
};

/** The name of a session's drill, exercise or round. One from a newer version reads as Practice. */
export function modeName(x: { mode: string; stretch?: boolean; comfort?: boolean }): string {
  if (x.mode === 'copy' && x.stretch) return 'Stretch session';
  if (x.mode === 'copy' && x.comfort) return 'Comfort session';
  if (NAMES[x.mode]) return NAMES[x.mode];
  if (x.mode.startsWith('qso-learn')) return 'Learn QSOs';
  if (x.mode.startsWith('pocket-')) return `Pocket, ${x.mode.slice(7).replace(/-/g, ' ')}`;
  const [, stage, id] = /^class:([^/]+)\/(.+)$/.exec(x.mode) ?? [];
  const cls = stage ? classById(stage) : undefined;
  const ex = cls?.exercises.find((e) => e.id === id);
  return cls && ex ? `${ex.name} (${cls.name})` : 'Practice';
}
