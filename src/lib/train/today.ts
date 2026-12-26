// Today's session: an ordered checklist for your course and lesson, worked
// from the top. A step ticks itself when a session of its kind is recorded
// today.

import { classById, type ClassId } from './classes';
import { nameOf } from './compare';
import { nameOfExercise, notesOf } from './notes';
import { listed } from '../util/list';
import { encodePart } from '../util/path';

export interface Step {
  id: string;
  title: string;
  /** Why it is in the session, in a sentence. */
  why: string;
  minutes: number;
  /** How many rounds of it, about `each` minutes long. The step is done when they are. */
  rounds: number;
  /** Route to open. */
  to: string[];
  /** Session modes that tick it ('qso' for a logged QSO). */
  modes: string[];
  /** Only if there is time left. */
  optional?: boolean;
  /** The characters it is about: a round counts only if it was on exactly these. */
  chars?: string[];
  /** About this lesson's new characters: a round in another lesson does not count. */
  lesson?: boolean;
}

/** A step as listed below: its minutes in a session of normal length, and how long one round takes if that is shorter. */
type Draft = Omit<Step, 'rounds'> & { each?: number };

export interface TodayInput {
  track: 'koch' | 'licw';
  /** LICW stage (bc1 … overlearn); ignored on Koch. */
  stage: ClassId;
  /** New characters of the lesson you haven't learned yet, and weak ones. */
  fresh: string[];
  weak: string[];
  /** The weak ones as tokens, for the link, where they are shown differently (AR for <AR>). */
  weakTokens?: string[];
  /** The two characters you mix up most: what was sent and what you typed. */
  mixed?: { want: string; got: string } | null;
  /** On the last lesson there is no next one to offer. */
  last?: boolean;
  /** Characters just added by the lesson (shown in titles). */
  added: string[];
  sessionMinutes: number;
  /** Spoken answers are on. */
  voice?: boolean;
  /** Days since 1 Jan 1970, local: picks the day's copy exercise. */
  day: number;
}

const SPOT = 'Hear a new sound 3 times, then tap whenever it plays among other sounds.';

const SEND = 'Hear a character or word, then key it straight back. 2 minutes in Send drill or Live decoder count as a round too.';
const copyWhy = (pc: number, last?: boolean) => `Type what you hear.${last ? '' : ` If you score at least ${pc}% in a full round, BeepBeep suggests the next lesson.`}`;

/** What an exercise says about itself, so Today never promises more than the exercise does. */
const about = (stage: ClassId, id: string, voice: boolean) => {
  const e = classById(stage)?.exercises.find((x) => x.id === id);
  return e ? notesOf(e, voice).summary : '';
};

/** Its name, without a voice in it when there is none. */
const called = (stage: ClassId, id: string, name: string, voice: boolean) => {
  const e = classById(stage)?.exercises.find((x) => x.id === id);
  return e && !voice ? nameOfExercise({ ...e, name }, false) : name;
};

const ex = (stage: string, id: string) => ['practice', 'class', stage, id];
const mode = (stage: string, id: string) => `class:${stage}/${id}`;

/**
 * Fits the steps to your session length: more rounds of each in a long one.
 * In a short one the last steps move to "If you have time". The minutes are
 * those of the rounds, so what the list says is what there is to do.
 */
function scale(steps: Draft[], minutes: number): Step[] {
  const base = steps.filter((s) => !s.optional).reduce((a, s) => a + s.minutes, 0);
  const k = base ? minutes / base : 1;
  const out: Step[] = steps.map(({ each, ...s }) => {
    const one = each ?? s.minutes;
    const rounds = s.optional ? 1 : Math.max(1, Math.round((s.minutes * k) / one));
    return { ...s, rounds, minutes: rounds * one };
  });
  const due = () => out.filter((s) => !s.optional);
  // Rounding up can add several minutes: take rounds back from the longest steps first.
  const total = () => due().reduce((a, s) => a + s.minutes, 0);
  while (total() > minutes * 1.1) {
    const s = due().filter((x) => x.rounds > 1).sort((a, b) => b.minutes - a.minutes)[0];
    if (!s) break;
    s.minutes -= s.minutes / s.rounds;
    s.rounds--;
  }
  while (due().length > 1 && total() > minutes * 1.3) {
    const s = due().pop()!;
    s.optional = true;
    s.rounds = 1;
    s.minutes = steps.find((x) => x.id === s.id)!.each ?? steps.find((x) => x.id === s.id)!.minutes;
  }
  return [...due(), ...out.filter((s) => s.optional)];
}

function bc(stage: 'bc1' | 'bc2', i: TodayInput): Draft[] {
  const voice = i.voice ?? true;
  const group = listed(i.added);
  const copy = [
    ['vet', 'VET (gaps shrink)'],
    ['vst', 'VST (characters slow down)'],
    ['groups-5', 'Groups of 5'],
    [stage === 'bc1' ? 'groups-1-3' : 'groups-1-4', stage === 'bc1' ? 'Random groups 1 to 3' : 'Random groups 1 to 4'],
    ['vet-reverse', 'Reverse VET (gaps grow)'],
    ['vst-reverse', 'Reverse VST (characters speed up)'],
  ][i.day % 6];
  return [
    { id: 'familiarity', title: `Familiarity on ${group}`, why: voice ? 'A voice names each new character before it plays in Morse.' : 'Listen to each new character in Morse.', minutes: 2, to: ex(stage, 'familiarity'), modes: [mode(stage, 'familiarity')], lesson: true },
    ...(i.fresh.length
      ? [{ id: 'spot', title: `Spot the new character${i.fresh.length > 1 ? 's' : ''}: ${listed(i.fresh)}`, why: SPOT, minutes: 2, to: ['practice', 'familiarity'], modes: ['familiarity'], lesson: true }]
      : []),
    { id: 'recognition', title: 'Recognition', why: voice ? 'Say each character out loud before the voice names it 1.5 seconds later.' : 'Say each character out loud as soon as you recognise it.', minutes: 3, to: ex(stage, 'recognition'), modes: [mode(stage, 'recognition')] },
    { id: 'ttr', title: 'TTR (time to recognise)', why: voice ? 'Say each character within 1 second, before the voice names it.' : 'Say each character within 1 second.', minutes: 2, to: ex(stage, 'ttr'), modes: [mode(stage, 'ttr')] },
    { id: 'copy', title: copy[1], why: 'Write down what you hear. Check your answers when the exercise ends.', minutes: 3, to: ex(stage, copy[0]), modes: [mode(stage, copy[0])] },
    { id: 'send', title: 'Hear it, send it', why: SEND, minutes: 4, each: 3, to: ['practice', 'hear-send'], modes: ['hear-send', 'send', 'live'] },
    { id: 'check', title: 'Copy drill', why: copyWhy(80, i.last), minutes: 3, to: ['practice', 'copy', 'groups'], modes: ['copy'] },
  ];
}

function later(stage: ClassId, i: TodayInput): Draft[] {
  const voice = i.voice ?? true;
  const send = { id: 'send', title: 'A QSO', why: 'Practise a QSO (a contact between two stations). The other station answers what you send.', minutes: 5, to: ['qso'], modes: ['qso', 'hear-send', 'send'] };
  switch (stage) {
    case 'bc3':
      return [
        { id: 'fam', title: 'Familiarity, QSO words', why: about(stage, 'fam-words', voice), minutes: 3, to: ex(stage, 'fam-words'), modes: [mode(stage, 'fam-words')] },
        { id: 'calls', title: 'Callsigns', why: about(stage, 'callsigns', voice), minutes: 3, to: ex(stage, 'callsigns'), modes: [mode(stage, 'callsigns')] },
        { id: 'contests', title: 'Contest exchanges', why: about(stage, 'contests', voice), minutes: 3, to: ex(stage, 'contests'), modes: [mode(stage, 'contests')] },
        { id: 'send', title: 'A whole QSO, guided', why: 'Practise a QSO (a contact between two stations). BeepBeep checks each reply.', minutes: 5, to: ['qso', 'learn', 'whole'], modes: ['qso-learn:whole', 'qso'] },
        { id: 'copy', title: 'Copy, read back', why: about(stage, 'copy', voice), minutes: 3, to: ex(stage, 'copy'), modes: [mode(stage, 'copy')], optional: true },
      ];
    case 'ttrplus':
      return [
        { id: 'spell', title: 'Pairs, spelled', why: about(stage, 'spell', voice), minutes: 5, to: ex(stage, 'spell'), modes: [mode(stage, 'spell')] },
        { id: 'words', title: 'Word pairs', why: about(stage, 'words', voice), minutes: 5, to: ex(stage, 'words'), modes: [mode(stage, 'words')] },
        send,
      ];
    case 'overlearn': {
      const pick = [
        ['words-3x', 'Words, 3 times'],
        ['racing', 'Speed Racing'],
        ['sentences-cv', 'Sentences, voice after'],
        ['binomials', 'Binomials'],
        ['rhythm', 'Rhythm'],
        ['cw-voice-cw', 'CW, voice, CW'],
      ];
      const a = pick[i.day % pick.length];
      const b = pick[(i.day + 3) % pick.length];
      return [
        { id: 'chars', title: 'Characters', why: 'Listen to single characters at the speed you choose.', minutes: 2, to: ex(stage, 'characters'), modes: [mode(stage, 'characters')] },
        { id: 'a', title: called(stage, a[0], a[1], voice), why: about(stage, a[0], voice), minutes: 5, to: ex(stage, a[0]), modes: [mode(stage, a[0])] },
        { id: 'b', title: called(stage, b[0], b[1], voice), why: about(stage, b[0], voice), minutes: 5, to: ex(stage, b[0]), modes: [mode(stage, b[0])] },
        send,
      ];
    }
    default: {
      // INT and ADV.
      const extra: [string, string][] = stage.startsWith('int')
        ? [['callsigns', 'Callsigns'], ['multi', 'Word pairs'], stage === 'int1' ? ['binomials', 'Binomials'] : ['affixes', 'Affixes'], stage === 'int1' ? ['callsigns', 'Callsigns'] : ['phrases', 'Phrases']]
        : [['callsigns', 'Callsigns'], ['fam-sentences', 'Familiarity, sentences'], ['affixes', 'Affixes'], ['fam-phrases', 'Familiarity, phrases']];
      const x = extra[i.day % extra.length];
      return [
        { id: 'fam', title: 'Familiarity, words', why: about(stage, 'fam-words', voice), minutes: 3, to: ex(stage, 'fam-words'), modes: [mode(stage, 'fam-words')] },
        { id: 'rec', title: 'Recognition, words', why: about(stage, 'rec-words', voice), minutes: 3, to: ex(stage, 'rec-words'), modes: [mode(stage, 'rec-words')] },
        { id: 'racing', title: 'Speed Racing, words', why: 'Each word starts above your chosen speed and plays again more slowly.', minutes: 3, to: ex(stage, 'racing-words'), modes: [mode(stage, 'racing-words')] },
        { id: 'extra', title: x[1], why: about(stage, x[0], voice), minutes: 3, to: ex(stage, x[0]), modes: [mode(stage, x[0])] },
        send,
      ];
    }
  }
}

function koch(i: TodayInput): Draft[] {
  return [
    ...(i.fresh.length
      ? [{ id: 'spot', title: `Spot the new character${i.fresh.length > 1 ? 's' : ''}: ${listed(i.fresh)}`, why: SPOT, minutes: 2, to: ['practice', 'familiarity'], modes: ['familiarity'], lesson: true }]
      : []),
    { id: 'copy', title: 'Copy drill', why: copyWhy(90, i.last), minutes: 5, each: 3, to: ['practice', 'copy', 'groups'], modes: ['copy'] },
    { id: 'ttr', title: 'Time to recognise (TTR)', why: 'Type each character before the time runs out.', minutes: 3, to: ['practice', 'ttr'], modes: ['ttr'] },
    { id: 'send', title: 'Hear it, send it', why: SEND, minutes: 4, each: 3, to: ['practice', 'hear-send'], modes: ['hear-send', 'send', 'live'] },
    ...(i.weak.length
      ? [{ id: 'weak', title: `Copy ${listed(i.weak)}`, why: i.weak.length > 1 ? 'You copied these characters least accurately in the last 30 days. This round uses only these characters.' : `You copied ${i.weak[0]} least accurately in the last 30 days. It comes up more often in this round.`, minutes: 3, to: ['practice', 'copy', 'only', ...(i.weakTokens ?? i.weak).map(encodePart)], modes: ['copy:only'], chars: i.weakTokens ?? i.weak, optional: true }]
      : []),
    { id: 'more', title: 'Sound surfing', why: 'Type a steady stream of characters. If you miss one, continue with the next.', minutes: 3, to: ['practice', 'ifr'], modes: ['ifr'], optional: true },
  ];
}

/** If you mix two characters up: a round on just those two, when there is time. */
function pairStep(i: TodayInput): Draft[] {
  if (!i.mixed) return [];
  const { want, got } = i.mixed;
  return [
    {
      id: 'pair',
      title: `Tell two apart: ${nameOf(want)} and ${nameOf(got)}`,
      why: `You mixed up ${nameOf(want)} and ${nameOf(got)}. This round uses only those 2 characters.`,
      minutes: 2,
      to: ['practice', 'pair', encodePart(want), encodePart(got)],
      modes: ['pair'],
      chars: [want, got],
      optional: true,
    },
  ];
}

/** The drill on Practice's list that a recorded session belongs to. Every Learn QSOs lesson counts as Learn QSOs. */
export function drillOf(x: { mode: string; stretch?: boolean; comfort?: boolean }): string {
  if (x.mode.startsWith('qso-learn')) return 'qso-learn';
  if (x.mode === 'copy') return x.stretch ? 'stretch' : x.comfort ? 'comfort' : 'copy';
  return x.mode;
}

/** Today's steps, fitted to your session length. */
export function todaySteps(i: TodayInput): Step[] {
  const steps = [...(i.track === 'koch' ? koch(i) : i.stage === 'bc1' || i.stage === 'bc2' ? bc(i.stage, i) : later(i.stage, i)), ...pairStep(i)];
  return scale(steps, i.sessionMinutes);
}

/** Sessions with no set length. The seconds of them that make a round are added up over the day. */
const OPEN = ['send', 'live'];
const OPEN_ROUND = 120;

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c) => b.includes(c));

export interface Recorded {
  mode: string;
  seconds?: number;
  track?: string;
  level?: string;
  partial?: boolean;
  only?: boolean;
  own?: boolean;
  chars?: string[];
}

/** How many of a step's rounds today's sessions make up. A round stopped early, of your own text, on another course, or for a new-character step in another lesson, is not one. Nor is one on other characters than the step's. */
export function roundsDone(s: Pick<Step, 'modes' | 'lesson' | 'chars'>, today: readonly Recorded[], here: { track: string; level: string }): number {
  let n = 0;
  /** Seconds in the drills with no set length, added up over the day. */
  let open = 0;
  for (const x of today) {
    const mode = x.mode === 'copy' && x.only ? 'copy:only' : x.mode;
    if (!s.modes.includes(mode) || x.partial || x.own) continue;
    // One recorded without its characters can't be told apart, so it counts.
    if (s.chars && x.chars && !same(s.chars, x.chars)) continue;
    if (x.track !== undefined && x.track !== here.track) continue;
    if (s.lesson && x.level !== undefined && x.level !== here.level) continue;
    if (OPEN.includes(mode)) open += x.seconds ?? 0;
    else n++;
  }
  return n + Math.floor(open / OPEN_ROUND);
}

export { localDay } from '../util/day';
