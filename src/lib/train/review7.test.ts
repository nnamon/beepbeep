import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { CLASSES } from './classes';
import { notesOf, routineOf, textNote } from './notes';
import { roundsDone, todaySteps } from './today';
import { modeName, routeOf } from './modes';
import { correction } from './correction';
import { logCsv } from '../qso/logcsv';

const here = { track: 'koch', level: 'koch-01' };
const VOICE = /\bvoice\b|spoken|read-back|reads? .* back|names it/i;

describe('LICW exercises with spoken answers off', () => {
  const all = CLASSES.flatMap((c) => c.exercises.map((e) => ({ c, e })));
  it('no exercise mentions a voice in its notes', () => {
    expect(all.length).toBeGreaterThan(100);
    for (const { c, e } of all) {
      const n = notesOf(e, false);
      for (const t of [n.summary, n.how, n.aim, n.mind ?? '']) expect(t, `${c.id}/${e.id}`).not.toMatch(VOICE);
      expect(n.summary.length, `${c.id}/${e.id}`).toBeGreaterThan(10);
    }
  });
  it('nor does the list above them', () => {
    for (const c of CLASSES) for (const r of routineOf(c, false)) expect(r).not.toMatch(/\bvoice\b/i);
  });
  it('with a voice the notes are the ones written for it', () => {
    for (const { e } of all) expect(notesOf(e, true)).toEqual({ summary: e.summary, how: e.how, aim: e.aim, mind: e.mind });
  });
  it('the note under Show the text says when the text shows', () => {
    const fam = all.find(({ e }) => e.recipe.voice?.when === 'before')!.e;
    const end = all.find(({ e }) => e.recipe.voice?.when === 'end')!.e;
    expect(textNote(fam, false, true)).toMatch(/before it plays\. Turn this on to list each .* after it plays\.$/);
    expect(textNote(end, false, true)).toMatch(/^The text appears when the exercise ends\. Turn this on to list /);
    expect(textNote(end, true, true)).toMatch(/^Each .* joins the list/);
  });
});

describe('Today with spoken answers off', () => {
  it('no step of any stage mentions a voice, on any day', () => {
    for (const c of CLASSES)
      for (let day = 0; day < 12; day++)
        for (const s of todaySteps({ track: 'licw', stage: c.id, fresh: ['K'], weak: [], added: ['K'], sessionMinutes: 30, voice: false, day })) expect(s.why, `${c.id} ${s.id}`).not.toMatch(VOICE);
  });
});

describe('rounds of a step', () => {
  it('adds up the time in Send drill and Live decoder before it counts rounds', () => {
    const send = { modes: ['send', 'live'] };
    expect(roundsDone(send, [{ mode: 'send', seconds: 90 }, { mode: 'live', seconds: 90 }], here)).toBe(1);
    expect(roundsDone(send, [{ mode: 'send', seconds: 60 }, { mode: 'live', seconds: 50 }], here)).toBe(0);
  });
  it('a round with more characters than the step asks for does not finish it', () => {
    const weak = { modes: ['copy:only'], chars: ['K', 'R'] };
    expect(roundsDone(weak, [{ mode: 'copy', only: true, chars: ['K', 'R', 'S'] }], here)).toBe(0);
    expect(roundsDone(weak, [{ mode: 'copy', only: true, chars: ['R', 'K'] }], here)).toBe(1);
  });
});

describe('punctuation goes by its name', () => {
  it('in Today and in the correction after a round', () => {
    const [spot] = todaySteps({ track: 'koch', stage: 'bc1', fresh: ['full stop'], weak: [], mixed: { want: '.', got: 'Q' }, added: ['.'], sessionMinutes: 60, day: 0 }).filter((s) => s.id === 'pair');
    expect(spot.title).toBe('Tell two apart: full stop and Q');
    const c = correction([{ want: '.', got: 'Q' }, { want: '.', got: 'Q' }] as never, ['.', 'Q']);
    expect(c?.text).toContain('You typed Q instead of full stop');
    expect(c?.text).not.toContain('..');
  });
});

describe('Practise again', () => {
  it('opens the screen each kind of session came from', () => {
    expect(routeOf({ mode: 'copy' })).toEqual(['practice', 'copy']);
    expect(routeOf({ mode: 'copy', only: true, chars: ['/'] })).toEqual(['practice', 'copy', 'only', '%2F']);
    expect(routeOf({ mode: 'copy', comfort: true })).toEqual(['practice', 'copy', 'comfort']);
    expect(routeOf({ mode: 'pocket-callsigns' })).toEqual(['pocket', 'round', 'callsigns']);
    expect(routeOf({ mode: 'pocket-listen' })).toEqual(['pocket', 'listen']);
    expect(routeOf({ mode: 'qso-learn:whole' })).toEqual(['qso', 'learn', 'whole']);
    expect(routeOf({ mode: 'class:bc1/vet' })).toEqual(['practice', 'class', 'bc1', 'vet']);
    expect(routeOf({ mode: 'class:bc1/gone' })).toBeNull();
    expect(routeOf({ mode: 'from-the-future' })).toBeNull();
  });
  it('calls the renamed Pocket round by its new name', () => {
    expect(modeName({ mode: 'pocket-chunks' })).toBe('Pocket, short combinations');
  });
});

describe('the QSO log as a file', () => {
  const q = { at: Date.UTC(2026, 11, 27, 9, 5), format: 'pota', opener: 'bot', call: '9V1NE', name: 'SAM "S"', qth: 'SINGAPORE, EAST', state: '', rstSent: '599', rstRcvd: '5NN', seconds: 61, overs: 3, copyScore: 1, sendScore: 0.5, wpm: 14 };
  it('quotes every cell and gives the time in UTC', () => {
    const [head, row] = logCsv([q], () => 'POTA').split('\r\n');
    expect(head.split(',').length).toBe(13);
    expect(row).toBe('"2026-12-27","09:05","POTA","9V1NE","SAM ""S""","SINGAPORE, EAST","","599","5NN","61","100","50","14"');
  });
  it('a name that looks like a formula stays text', () => {
    expect(logCsv([{ ...q, name: '=1+1' }], () => 'POTA')).toContain('" =1+1"');
  });
});

describe('answers on a slow device', () => {
  it('the result does not wait for storage, and readers do', async () => {
    const { answer } = await import('./session');
    const { getItems, saveLater, confusions } = await import('../state/db');
    let release = () => {};
    saveLater(() => new Promise<void>((r) => (release = r)));
    const map = new Map();
    const done = await Promise.race([answer(map, 'rx:Q', false, 900, 1500, { want: 'Q', got: 'Y' }).then(() => true), new Promise((r) => setTimeout(() => r(false), 200))]);
    expect(done).toBe(true);
    expect(map.has('rx:Q')).toBe(true);
    const read = getItems('rx:');
    release();
    expect((await read).has('rx:Q')).toBe(true);
    expect((await confusions()).some((c) => c.pair === 'Q>Y')).toBe(true);
  }, 30_000);
});
