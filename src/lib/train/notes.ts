// What an LICW exercise says about itself. The notes in classes.ts describe the
// voice; with spoken answers off there is none, so the ones that mention it are
// written afresh from the exercise's recipe.

import { speedText, type ClassInfo, type Exercise } from './classes';
import type { Source } from './cards';

export interface Notes {
  summary: string;
  how: string;
  aim: string;
  mind?: string;
}

const ONE: Record<Source, string> = {
  new: 'character',
  chars: 'character',
  alphabet: 'letter',
  numbers: 'number',
  groups: 'group',
  trigrams: '3-letter group',
  words: 'word',
  affixes: 'word part',
  multi: 'word pair',
  binomials: 'word pair',
  phrases: 'phrase',
  prosigns: 'phrase',
  sentences: 'sentence',
  callsigns: 'callsign',
  contest: 'exchange',
  text: 'line',
};

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const seconds = (n: number) => (n === 1 ? '1 second' : `${n} seconds`);

/** The exercises whose name has a voice in it, as they are called with spoken answers off. */
const QUIET_NAMES: Record<string, string> = {
  'cw-voice-cw': 'Phrases, twice',
  'sentences-cv': 'Sentences, once',
  'sentences-cvc': 'Sentences, twice',
  'phrases-quiet': 'Phrases, longer pause',
  'voice-after': 'Words, 3 times, with a pause',
  'stories-cvc': 'Stories, twice',
};
export const nameOfExercise = (e: Exercise, voice: boolean): string => (voice ? e.name : (QUIET_NAMES[e.id] ?? e.name));

export function notesOf(e: Exercise, voice: boolean): Notes {
  const full: Notes = { summary: e.summary, how: e.how, aim: e.aim, mind: e.mind };
  const v = e.recipe.voice;
  if (voice || !v) return full;
  const r = e.recipe;
  const one = ONE[e.source];
  const at = r.wpm === r.fwpm ? `at ${r.wpm} wpm` : `at ${speedText(r.wpm, r.fwpm)}`;
  const race = r.racer?.multipliers.map((m) => Math.round(r.wpm * m));
  const plays = (r.repeats ?? 0) + 1 + (r.again ? 1 : 0);
  let silent: Notes;
  if (race) {
    silent = {
      summary: `Each ${one} slows from ${race[0]} down to ${race.at(-1)} wpm${r.racer!.replay ? `, then plays once more at ${race[0]} wpm` : ''}.`,
      how: `Each ${one} plays at ${race.join(', ')} wpm${r.racer!.replay ? `, then once more at ${race[0]} wpm` : ''}. Say it out loud as soon as you recognise it.`,
      aim: `Recognise the ${one} at ${race[0]} wpm.`,
    };
  } else if (v.when === 'end') {
    silent = {
      summary: `Copy each ${one} ${at}, then check your answers against the text.`,
      how: e.how.replace(/ The voice reads every (group|pair) back at the end\./, ' The text appears at the end so you can check your copy.'),
      aim: e.aim,
      mind: e.mind,
    };
    if (/voice/i.test(silent.how)) silent.how = `Write each ${one} on paper as it plays, then check your copy against the text at the end.`;
  } else if (e.id.startsWith('send-')) {
    silent = {
      summary: `Each ${one} plays in Morse, and you get ${seconds(r.wait ?? 0)} to send it back.`,
      how: `Listen to the ${one}, then send it back during the ${r.wait}-second gap.`,
      aim: e.aim,
    };
  } else {
    const load = e.source === 'text' ? 'Load a story under Your text. ' : '';
    silent = {
      summary: `Each ${one} plays ${times(plays)} ${at}.`,
      how: `${load}${plays > 1 ? `Each ${one} plays ${times(plays)}. ` : ''}Say each ${one} out loud as soon as you recognise it.`,
      aim: plays > 1 ? `Recognise the ${one} the first time it plays.` : `Say the ${one} before the next one plays.`,
      mind: e.mind,
    };
  }
  // Only what mentions the voice changes.
  const keep = (a: string) => !/voice|spoken|spelled|spell|says|names it|hear it spoken/i.test(a);
  return {
    summary: keep(full.summary) ? full.summary : silent.summary,
    how: keep(full.how) ? full.how : silent.how,
    aim: keep(full.aim) ? full.aim : silent.aim,
    mind: full.mind,
  };
}

/** The lines above a stage's list of exercises. */
export function routineOf(c: ClassInfo, voice: boolean): string[] {
  if (voice) return c.routine;
  return c.routine.map((r) =>
    c.id === 'ttrplus'
      ? 'In each exercise, say the answer as soon as you recognise it. You choose the speed.'
      : r.replace(' as the voice does: five, or A R.', ' in full: five, or A R.'),
  );
}

/** When the text of an exercise shows outside strict mode. `show`: "Keep a list of what played" is on. */
export function textNote(e: Exercise, show: boolean, voice: boolean): string {
  const when = e.recipe.voice?.when;
  const one = ONE[e.source];
  const first =
    when === 'before'
      ? `You see each ${one} before it plays.`
      : when === 'after'
        ? voice ? `You see each ${one} when the voice says it.` : `You see each ${one} after a short pause.`
        : show ? '' : 'The text appears when the exercise ends.';
  return [first, show ? `Each ${one} joins the list after it plays.` : `Turn this on to list each ${one} after it plays.`].filter(Boolean).join(' ');
}
