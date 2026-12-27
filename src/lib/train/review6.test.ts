// What a round plays, what it saves and what that may finish.
import { describe, expect, it } from 'vitest';
import { missWindows } from './compare';
import { keyedMs } from './scoring';
import { surfStream } from './generate';
import { KOCH_LEVELS, licwLevels } from './courses';
import { roundsDone, todaySteps } from './today';
import { advice } from './advice';
import { modeName } from './modes';
import { Player } from './player';
import { mulberry32 } from '../util/random';
import { textTokens } from '../util/text';
import { sessionRow } from '../state/records';
import { pauseLeft, sendScore } from '../qso/score';
import type { Copied } from '../qso/bot';

const here = { track: 'koch', level: 'koch-5' };

describe('Sound surfing', () => {
  it('plays only characters of your lesson, on every lesson of both courses', () => {
    for (const level of [...KOCH_LEVELS, ...licwLevels()])
      for (let seed = 1; seed <= 12; seed++) {
        const text = surfStream(mulberry32(seed), new Set(level.known), (t) => t.length > 160);
        const strange = textTokens(text).filter((t) => t !== ' ' && !level.known.includes(t));
        expect(strange, `${level.id} seed ${seed}: ${text}`).toEqual([]);
        expect(text.length).toBeGreaterThan(160);
      }
  });
  it('shows each miss with the characters around it, near ones together', () => {
    expect(missWindows('ABCDEFGHIJKLMNOP', 'ABCDEFGHIJKLMNOP')).toEqual([]);
    expect(missWindows('ABCDEFGHIJKLMNOPQRST', 'ABXDEFGHIJKLMNOPQXST')).toEqual([
      { want: 'ABCDEF', got: 'ABXDEF' },
      { want: 'OPQRST', got: 'OPQXST' },
    ]);
    expect(missWindows('ABCDEFGH', 'ABXDXFGH')).toHaveLength(1);
  });
});

describe('time spent keying', () => {
  it('is from the first press to the last release; waiting is none of it', () => {
    expect(keyedMs(0, 0)).toBe(0);
    expect(keyedMs(0, 8000)).toBe(0);
    expect(keyedMs(5000, 6200)).toBe(1200);
  });
});

describe('Today counts a round only on the step\'s own characters', () => {
  const pair = { modes: ['pair'], chars: ['U', 'V'] };
  it('another pair does not finish the step', () => {
    expect(roundsDone(pair, [{ mode: 'pair', chars: ['K', 'M'] }], here)).toBe(0);
    expect(roundsDone(pair, [{ mode: 'pair', chars: ['V', 'U'] }], here)).toBe(1);
  });
  it('a round recorded without its characters is not counted: they may have been others', () => {
    expect(roundsDone(pair, [{ mode: 'pair' }], here)).toBe(0);
  });
  it('the steps say which characters they are about', () => {
    const steps = todaySteps({ track: 'koch', stage: 'bc1', fresh: [], weak: ['AR', 'K'], weakTokens: ['<AR>', 'K'], pair: { want: 'U', got: 'V' }, added: ['R'], sessionMinutes: 15, day: 0 } as never);
    const chars = steps.map((s) => s.chars).filter(Boolean);
    expect(chars.length).toBeGreaterThan(0);
    for (const c of chars) expect([['<AR>', 'K'], ['U', 'V']]).toContainEqual(c);
  });
  it('the characters come back from an export file, and a damaged list is left out', () => {
    const row = { at: 1, mode: 'pair', sending: false, seconds: 1, items: 1, wpm: 20, accuracy: 1 };
    expect(sessionRow({ ...row, chars: ['U', '<AR>'] }).chars).toEqual(['U', '<AR>']);
    expect(sessionRow({ ...row, chars: [1] }).chars).toBeUndefined();
  });
});

describe('What to work on', () => {
  it('gives each weak character a line with its right answers', () => {
    const [a] = advice({ mixed: [], fist: null, week: { seconds: 0, sending: 0 }, chars: [{ t: 'O', n: 10, accuracy: 0.4 }, { t: 'U', n: 10, accuracy: 0.3 }] });
    expect(a.lines).toEqual(['U · 3 of 10 right', 'O · 4 of 10 right']);
  });
});

describe('names of recorded sessions', () => {
  it('are the names on the screens', () => {
    expect(modeName({ mode: 'copy' })).toBe('Copy drill');
    expect(modeName({ mode: 'copy', stretch: true })).toBe('Stretch session');
    expect(modeName({ mode: 'pocket-listen' })).toBe('Listen only');
    expect(modeName({ mode: 'pocket-characters' })).toBe('Pocket, characters');
    expect(modeName({ mode: 'qso-learn:cq' })).toBe('Learn QSOs');
    expect(modeName({ mode: 'class:bc1/familiarity' })).toMatch(/\(BC1\)$/);
    expect(modeName({ mode: 'from-a-later-version' })).toBe('Practice');
  });
});

describe('repeating a line while paused', () => {
  it('plays it once and stays paused at the same place and time', async () => {
    let t = 0;
    const log: string[] = [];
    const wait: (() => void)[] = [];
    const p = new Player([{ cw: 'K', speech: 'K' }, { cw: 'M', speech: 'M' }], { wpm: 20, fwpm: 20 }, {
      cw: async (x) => (log.push(x), { done: new Promise<void>((r) => wait.push(r)), stop: () => undefined }),
      say: async () => undefined,
      hush: () => undefined,
      sleep: async (ms) => void (t += ms),
      now: () => t,
    });
    p.start(1);
    await new Promise((r) => setTimeout(r, 0));
    t += 400;
    p.pause();
    const before = { ...p.state };
    void p.again();
    await new Promise((r) => setTimeout(r, 0));
    t += 1000;
    wait.at(-1)!();
    await new Promise((r) => setTimeout(r, 0));
    expect(log).toEqual(['M', 'M']);
    expect(p.state).toEqual(before);
    expect(p.state.phase).toBe('paused');
  });
});

describe('QSO results', () => {
  const none: Copied = { call: null, rst: null, name: null, qth: null, state: null, serial: null, skcc: null };
  const you = { call: '9V1NE', name: 'SAM', state: '' };
  it('a contest counts the serial number and the report', () => {
    expect(sendScore('contest', { ...none, call: '9V1NE' }, you)).toBeCloseTo(1 / 3);
    expect(sendScore('contest', { ...none, call: '9V1NE', serial: '1', rst: '599' }, you)).toBe(1);
    expect(sendScore('contest', { ...none, call: 'K1ABY', serial: '1', rst: '599' }, you)).toBeCloseTo(2 / 3);
  });
  it('a report counts where one is sent, and not in SST or a pileup', () => {
    expect(sendScore('ragchew', { ...none, call: '9V1NE', name: 'SAM' }, you)).toBeCloseTo(2 / 3);
    expect(sendScore('sst', { ...none, call: '9V1NE', name: 'SAM' }, you)).toBe(1);
    expect(sendScore('pileup', { ...none, call: '9V1NE' }, you)).toBe(1);
  });
  it('nothing copied is nothing covered', () => {
    expect(sendScore('ragchew', none, {})).toBe(0);
  });
  it('the pause that ends your turn starts full and runs to nothing', () => {
    expect(pauseLeft(500, 3000)).toBeNull();
    expect(pauseLeft(701, 3000)!).toBeGreaterThan(0.99);
    expect(pauseLeft(1850, 3000)!).toBeCloseTo(0.5);
    expect(pauseLeft(3000, 3000)).toBe(0);
    expect(pauseLeft(1100, 1000)).toBe(0);
  });
});
