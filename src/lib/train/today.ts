// Today's session: an ordered checklist for your course and lesson, worked
// from the top. A step ticks itself when a session of its kind is recorded
// today.

import type { ClassId } from './classes';
import { displayToken } from '../morse/code';
import { encodePart } from '../util/path';

export interface Step {
  id: string;
  title: string;
  /** Why it is in the session, in a sentence. */
  why: string;
  minutes: number;
  /** Route to open. */
  to: string[];
  /** Session modes that tick it ('qso' for a logged QSO). */
  modes: string[];
  /** Only if there is time left. */
  optional?: boolean;
}

export interface TodayInput {
  track: 'koch' | 'licw';
  /** LICW stage (bc1 … overlearn); ignored on Koch. */
  stage: ClassId;
  /** New characters of the lesson you haven't learned yet, and weak ones. */
  fresh: string[];
  weak: string[];
  /** The two characters you mix up most: what was sent and what you typed. */
  mixed?: { want: string; got: string } | null;
  /** Characters just added by the lesson (shown in titles). */
  added: string[];
  sessionMinutes: number;
  /** Days since 1 Jan 1970, local: picks the day's copy exercise. */
  day: number;
}

const ex = (stage: string, id: string) => ['practice', 'class', stage, id];
const mode = (stage: string, id: string) => `class:${stage}/${id}`;

function scale(steps: Step[], minutes: number): Step[] {
  const base = steps.filter((s) => !s.optional).reduce((a, s) => a + s.minutes, 0);
  const k = base ? minutes / base : 1;
  return steps.map((s) => ({ ...s, minutes: Math.max(1, Math.round(s.minutes * k)) }));
}

function bc(stage: 'bc1' | 'bc2', i: TodayInput): Step[] {
  const group = i.added.join(' ');
  const copy = [
    ['vet', 'VET (gaps shrink)'],
    ['vst', 'VST (characters slow down)'],
    ['groups-5', 'Groups of 5'],
    [stage === 'bc1' ? 'groups-1-3' : 'groups-1-4', stage === 'bc1' ? 'Random groups 1 to 3' : 'Random groups 1 to 4'],
    ['vet-reverse', 'Reverse VET (gaps grow)'],
    ['vst-reverse', 'Reverse VST (characters speed up)'],
  ][i.day % 6];
  return [
    { id: 'familiarity', title: `Familiarity on ${group}`, why: 'Hear each new character named, then played.', minutes: 2, to: ex(stage, 'familiarity'), modes: [mode(stage, 'familiarity')] },
    ...(i.fresh.length
      ? [{ id: 'spot', title: 'Spot the new character', why: 'Tap whenever a new character plays among the ones you know.', minutes: 2, to: ['practice', 'familiarity'], modes: ['familiarity'] }]
      : []),
    { id: 'recognition', title: 'Recognition', why: 'Say each character out loud before the voice names it.', minutes: 3, to: ex(stage, 'recognition'), modes: [mode(stage, 'recognition')] },
    { id: 'ttr', title: 'TTR (time to recognise)', why: 'Say each character before the voice, with a shorter delay.', minutes: 2, to: ex(stage, 'ttr'), modes: [mode(stage, 'ttr')] },
    { id: 'copy', title: copy[1], why: 'Copy on paper; the exercise rotates each day.', minutes: 3, to: ex(stage, copy[0]), modes: [mode(stage, copy[0])] },
    { id: 'send', title: 'Hear it, send it', why: 'Hear a character or word, then key it straight back.', minutes: 4, to: ['practice', 'hear-send'], modes: ['hear-send', 'send', 'live'] },
    { id: 'check', title: 'Copy drill', why: 'Type what you hear for a score. Score 80% or more to move on to the next lesson.', minutes: 3, to: ['practice', 'copy', 'groups'], modes: ['copy'] },
  ];
}

function later(stage: ClassId, i: TodayInput): Step[] {
  const send = { id: 'send', title: 'A QSO', why: 'Make a QSO (a contact between two stations) with the simulated operator.', minutes: 5, to: ['qso'], modes: ['qso', 'hear-send', 'send'] };
  switch (stage) {
    case 'bc3':
      return [
        { id: 'fam', title: 'Familiarity, QSO words', why: 'Hear common QSO words spoken and sent until each sounds like one word.', minutes: 3, to: ex(stage, 'fam-words'), modes: [mode(stage, 'fam-words')] },
        { id: 'calls', title: 'Callsigns', why: 'Say each callsign before the voice spells it.', minutes: 3, to: ex(stage, 'callsigns'), modes: [mode(stage, 'callsigns')] },
        { id: 'contests', title: 'Contest exchanges', why: 'Say each contest exchange before the voice spells it.', minutes: 3, to: ex(stage, 'contests'), modes: [mode(stage, 'contests')] },
        { id: 'send', title: 'A whole QSO, guided', why: 'Walk through a full QSO in Learn QSOs with each step checked.', minutes: 5, to: ['qso', 'learn', 'whole'], modes: ['qso-learn:whole', 'qso'] },
        { id: 'copy', title: 'Copy, read back', why: 'Copy phrases on paper, then check against the voice read-back at the end.', minutes: 3, to: ex(stage, 'copy'), modes: [mode(stage, 'copy')], optional: true },
      ];
    case 'ttrplus':
      return [
        { id: 'spell', title: 'Pairs, spelled', why: 'Say each pair of characters before the voice spells it.', minutes: 5, to: ex(stage, 'spell'), modes: [mode(stage, 'spell')] },
        { id: 'words', title: 'Word pairs', why: 'Say both words before the voice speaks them.', minutes: 5, to: ex(stage, 'words'), modes: [mode(stage, 'words')] },
        send,
      ];
    case 'overlearn': {
      const pick = [
        ['words-3x', 'Words, three times'],
        ['racing', 'Speed Racing'],
        ['sentences-cv', 'Sentences, voice after'],
        ['binomials', 'Binomials'],
        ['rhythm', 'Rhythm'],
        ['cw-voice-cw', 'CW, voice, CW'],
      ];
      const a = pick[i.day % pick.length];
      const b = pick[(i.day + 3) % pick.length];
      return [
        { id: 'chars', title: 'Characters', why: 'Warm up on single characters at speed.', minutes: 2, to: ex(stage, 'characters'), modes: [mode(stage, 'characters')] },
        { id: 'a', title: a[1], why: "Practise the first of today's two rotating OverLearn exercises.", minutes: 5, to: ex(stage, a[0]), modes: [mode(stage, a[0])] },
        { id: 'b', title: b[1], why: "Practise the second of today's two rotating OverLearn exercises.", minutes: 5, to: ex(stage, b[0]), modes: [mode(stage, b[0])] },
        send,
      ];
    }
    default: {
      // INT and ADV.
      const extra: [string, string][] = stage.startsWith('int')
        ? [['callsigns', 'Callsigns'], ['multi', 'Multi words'], stage === 'int1' ? ['binomials', 'Binomials'] : ['affixes', 'Affixes'], stage === 'int1' ? ['callsigns', 'Callsigns'] : ['phrases', 'Phrases']]
        : [['callsigns', 'Callsigns'], ['fam-sentences', 'Familiarity, sentences'], ['affixes', 'Affixes'], ['fam-phrases', 'Familiarity, phrases']];
      const x = extra[i.day % extra.length];
      return [
        { id: 'fam', title: 'Familiarity, words', why: 'Hear each word spoken, then sent.', minutes: 3, to: ex(stage, 'fam-words'), modes: [mode(stage, 'fam-words')] },
        { id: 'rec', title: 'Recognition, words', why: 'Say each word before the voice speaks it.', minutes: 3, to: ex(stage, 'rec-words'), modes: [mode(stage, 'rec-words')] },
        { id: 'racing', title: 'Speed Racing, words', why: 'Catch words starting above your target speed.', minutes: 3, to: ex(stage, 'racing-words'), modes: [mode(stage, 'racing-words')] },
        { id: 'extra', title: x[1], why: "Practise today's rotating exercise for this stage.", minutes: 3, to: ex(stage, x[0]), modes: [mode(stage, x[0])] },
        send,
      ];
    }
  }
}

function koch(i: TodayInput): Step[] {
  return [
    ...(i.fresh.length
      ? [{ id: 'spot', title: `Spot the new character: ${i.fresh.join(' ')}`, why: 'Tap whenever a new character plays among the ones you know.', minutes: 2, to: ['practice', 'familiarity'], modes: ['familiarity'] }]
      : []),
    { id: 'copy', title: 'Copy drill', why: 'Type what you hear for a score. Score 90% or more to move on to the next lesson.', minutes: 5, to: ['practice', 'copy', 'groups'], modes: ['copy'] },
    { id: 'ttr', title: 'Time to recognise (TTR)', why: 'Type each character before the voice names it.', minutes: 3, to: ['practice', 'ttr'], modes: ['ttr'] },
    { id: 'send', title: 'Hear it, send it', why: 'Hear a character or word, then key it straight back.', minutes: 4, to: ['practice', 'hear-send'], modes: ['hear-send', 'send', 'live'] },
    ...(i.weak.length
      ? [{ id: 'weak', title: `Pocket round for ${i.weak.join(' ')}`, why: 'Your weakest characters from the last 30 days come up most often in this round.', minutes: 2, to: ['pocket', 'round', 'characters'], modes: ['pocket-characters'], optional: true }]
      : []),
    { id: 'more', title: 'Sound surfing', why: 'Copy a steady stream, and keep going if you miss a character.', minutes: 3, to: ['practice', 'ifr'], modes: ['ifr'], optional: true },
  ];
}

/** If you mix two characters up: a round on just those two, when there is time. */
function pairStep(i: TodayInput): Step[] {
  if (!i.mixed) return [];
  const { want, got } = i.mixed;
  return [
    {
      id: 'pair',
      title: `Tell two apart: ${displayToken(want)} and ${displayToken(got)}`,
      why: 'You mix these two up most often, so this drill plays only them.',
      minutes: 2,
      to: ['practice', 'pair', encodePart(want), encodePart(got)],
      modes: ['pair'],
      optional: true,
    },
  ];
}

/** Today's steps, with minutes scaled to your session length. */
/** The drill on Practice's list that a recorded session belongs to. Every Learn QSOs lesson counts as Learn QSOs. */
export function drillOf(x: { mode: string; stretch?: boolean; comfort?: boolean }): string {
  if (x.mode.startsWith('qso-learn')) return 'qso-learn';
  if (x.mode === 'copy') return x.stretch ? 'stretch' : x.comfort ? 'comfort' : 'copy';
  return x.mode;
}

export function todaySteps(i: TodayInput): Step[] {
  const steps = [...(i.track === 'koch' ? koch(i) : i.stage === 'bc1' || i.stage === 'bc2' ? bc(i.stage, i) : later(i.stage, i)), ...pairStep(i)];
  return scale(steps, i.sessionMinutes);
}

/** Days since 1 Jan 1970 in local time. */
export function localDay(t = Date.now()): number {
  return Math.floor((t - new Date(t).getTimezoneOffset() * 60_000) / 864e5);
}
