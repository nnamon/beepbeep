// What a recorded session was, by the name its screen has.

import { classById } from './classes';
import { encodePart } from '../util/path';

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
  'pocket-chunks': 'Pocket, short combinations',
};

/** The rounds Pocket has. */
const POCKET = ['characters', 'chunks', 'words', 'callsigns', 'phrases', 'custom'];

/** Where a recorded session is practised again, or null when that has gone. The lesson and the speeds are the ones set now. */
export function routeOf(x: { mode: string; stretch?: boolean; comfort?: boolean; only?: boolean; chars?: string[] }): string[] | null {
  if (x.mode === 'copy') {
    if (x.stretch) return ['practice', 'copy', 'stretch'];
    if (x.comfort) return ['practice', 'copy', 'comfort'];
    return x.only && x.chars?.length ? ['practice', 'copy', 'only', ...x.chars.map(encodePart)] : ['practice', 'copy'];
  }
  if (x.mode === 'pair') return x.chars?.length === 2 ? ['practice', 'pair', ...x.chars.map(encodePart)] : ['practice', 'pair'];
  if (x.mode === 'qso') return ['qso'];
  if (x.mode.startsWith('qso-learn')) return ['qso', 'learn', ...x.mode.split(':').slice(1).filter(Boolean)];
  if (x.mode === 'pocket-listen') return ['pocket', 'listen'];
  if (x.mode.startsWith('pocket-')) return POCKET.includes(x.mode.slice(7)) ? ['pocket', 'round', x.mode.slice(7)] : ['pocket'];
  const [, stage, id] = /^class:([^/]+)\/(.+)$/.exec(x.mode) ?? [];
  if (stage) return classById(stage)?.exercises.some((e) => e.id === id) ? ['practice', 'class', stage, id] : null;
  return NAMES[x.mode] && !x.mode.includes(':') ? ['practice', x.mode] : null;
}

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
