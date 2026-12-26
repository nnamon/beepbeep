import { describe, expect, it } from 'vitest';
import { drillOf, roundsDone, todaySteps, type TodayInput } from './today';
import { CLASSES, classById, type ClassId } from './classes';

const base: TodayInput = { track: 'licw', stage: 'bc1', fresh: ['T', 'I', 'N'], weak: [], added: ['T', 'I', 'N'], sessionMinutes: 15, day: 0 };
const ROUTES = new Set(['practice/familiarity', 'practice/copy/groups', 'practice/ttr', 'practice/hear-send', 'practice/ifr', 'practice/copy/only/K/M', 'practice/copy/only/K', 'pocket/round/characters', 'qso', 'qso/learn/whole']);

it('a session counts for the drill it was opened from, for "last done"', () => {
  expect(drillOf({ mode: 'copy' })).toBe('copy');
  expect(drillOf({ mode: 'copy', stretch: false, comfort: false })).toBe('copy');
  expect(drillOf({ mode: 'copy', stretch: true })).toBe('stretch');
  expect(drillOf({ mode: 'copy', stretch: false, comfort: true })).toBe('comfort');
  expect(drillOf({ mode: 'qso-learn:whole' })).toBe('qso-learn');
  expect(drillOf({ mode: 'ttr' })).toBe('ttr');
});

describe("today's session", () => {
  it('every step on every stage and day opens something real', () => {
    for (const track of ['koch', 'licw'] as const) {
      for (const c of CLASSES) {
        for (let day = 0; day < 12; day++) {
          for (const steps of [todaySteps({ ...base, track, stage: c.id as ClassId, day }), todaySteps({ ...base, track, stage: c.id as ClassId, day, fresh: [], weak: ['K'] })]) {
            expect(steps.length).toBeGreaterThan(2);
            for (const s of steps) {
              if (s.to[0] === 'practice' && s.to[1] === 'class') {
                const ex = classById(s.to[2])?.exercises.find((e) => e.id === s.to[3]);
                expect(ex, `${c.id} day ${day}: ${s.to.join('/')}`).toBeTruthy();
                expect(ex!.source, `${s.to.join('/')} needs your own text`).not.toBe('text');
                expect(s.modes).toContain(`class:${s.to[2]}/${s.to[3]}`);
              } else expect(ROUTES.has(s.to.join('/')), s.to.join('/')).toBe(true);
            }
          }
        }
      }
    }
  });

  it('BC: new sounds first, then naming, copying, sending; copy exercise changes daily', () => {
    const steps = todaySteps(base);
    expect(steps.map((s) => s.id)).toEqual(['familiarity', 'spot', 'recognition', 'ttr', 'copy', 'send', 'check']);
    expect(steps[0].title).toBe('Familiarity on T, I and N');
    const copies = new Set(Array.from({ length: 6 }, (_, day) => todaySteps({ ...base, day }).find((s) => s.id === 'copy')!.title));
    expect(copies.size).toBe(6);
    // Once the group is learned, the spot step drops out.
    expect(todaySteps({ ...base, fresh: [] }).map((s) => s.id)).not.toContain('spot');
  });

  it('scales the required steps to your session length', () => {
    const total = (m: number) => todaySteps({ ...base, sessionMinutes: m }).filter((s) => !s.optional).reduce((a, s) => a + s.minutes, 0);
    // Whole rounds, so the total can't match to the minute.
    expect(Math.abs(total(15) - 15)).toBeLessThanOrEqual(3);
    expect(Math.abs(total(30) - 30)).toBeLessThanOrEqual(3);
  });

  it('a long session asks for more rounds, and its minutes are those rounds', () => {
    const copy = (m: number) => todaySteps({ ...base, track: 'koch', sessionMinutes: m }).find((s) => s.id === 'copy')!;
    expect(copy(45).rounds).toBeGreaterThan(copy(15).rounds);
    expect(copy(45).minutes).toBe(copy(45).rounds * 3);
  });

  it('a short session leaves the last steps for if there is time', () => {
    const steps = todaySteps({ ...base, sessionMinutes: 5 });
    expect(steps.filter((s) => !s.optional).reduce((a, s) => a + s.minutes, 0)).toBeLessThanOrEqual(7);
    expect(steps.some((s) => s.optional)).toBe(true);
  });

  it('counts whole rounds of this course only', () => {
    const here = { track: 'koch', level: 'koch-3' };
    const step = { modes: ['copy'] };
    expect(roundsDone(step, [{ mode: 'copy' }, { mode: 'copy', track: 'koch' }], here)).toBe(2);
    expect(roundsDone(step, [{ mode: 'copy', partial: true }, { mode: 'copy', track: 'licw' }, { mode: 'copy', only: true }], here)).toBe(0);
    // A step about this lesson's new characters needs a round in this lesson.
    expect(roundsDone({ modes: ['familiarity'], lesson: true }, [{ mode: 'familiarity', track: 'koch', level: 'koch-2' }], here)).toBe(0);
    // Sending has no rounds: 2 minutes make one, and a few seconds make none.
    expect(roundsDone({ modes: ['send'] }, [{ mode: 'send', seconds: 10 }], here)).toBe(0);
    expect(roundsDone({ modes: ['send'] }, [{ mode: 'send', seconds: 250 }], here)).toBe(2);
  });

  it('Koch: new character, copy, TTR, send, weak characters if any', () => {
    const steps = todaySteps({ ...base, track: 'koch', fresh: ['R'], weak: ['K', 'M'], added: ['R'] });
    expect(steps.map((s) => s.id)).toEqual(['spot', 'copy', 'ttr', 'send', 'weak', 'more']);
    expect(steps.find((s) => s.id === 'weak')!.title).toBe('Copy K and M');
  });

  it('adds a round on the two characters you mix up, last and optional', () => {
    const steps = todaySteps({ ...base, track: 'koch', mixed: { want: '?', got: '/' } });
    const pair = steps[steps.length - 1];
    expect(pair).toMatchObject({ id: 'pair', optional: true, title: 'Tell two apart: question mark and slash' });
    // ? and / would end the address or split it: they go in encoded.
    expect(pair.to).toEqual(['practice', 'pair', '%3F', '%2F']);
    expect(todaySteps({ ...base, track: 'koch', mixed: null }).some((s) => s.id === 'pair')).toBe(false);
  });
});
