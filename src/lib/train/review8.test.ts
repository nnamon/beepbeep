import { describe, expect, it } from 'vitest';
import { CLASSES } from './classes';
import { nameOfExercise } from './notes';
import { byDay } from './daily';
import { todaySteps } from './today';
import { LESSONS, newStation } from '../qso/lessons';
import { mulberry32 } from '../util/random';

describe('names with spoken answers off', () => {
  it('no exercise and no step of Today has a voice in its name', () => {
    const names = CLASSES.flatMap((c) => c.exercises.map((e) => nameOfExercise(e, false)));
    expect(names.length).toBeGreaterThan(100);
    for (const n of names) expect(n).not.toMatch(/voice/i);
    for (const c of CLASSES)
      for (let day = 0; day < 12; day++)
        for (const s of todaySteps({ track: 'licw', stage: c.id, fresh: ['K'], weak: [], added: ['K'], sessionMinutes: 30, voice: false, day })) expect(s.title, `${c.id} ${s.id}`).not.toMatch(/voice/i);
  });
  it('no 2 exercises of a stage share a name', () => {
    for (const c of CLASSES) {
      const names = c.exercises.map((e) => nameOfExercise(e, false));
      expect(new Set(names).size, `${c.id}: ${names.join(', ')}`).toBe(new Set(c.exercises.map((e) => e.name)).size);
    }
  });
  it('with a voice every name is as it was', () => {
    for (const c of CLASSES) for (const e of c.exercises) expect(nameOfExercise(e, true)).toBe(e.name);
  });
});

describe('one point per day', () => {
  const at = new Date(2026, 5, 1, 9).getTime();
  const day = [18, 30, 20].map((y, i) => ({ t: at + i * 60_000, y }));
  it('is the middle of the day, or its highest where the chart says highest', () => {
    expect(byDay(day).map((p) => p.y)).toEqual([20]);
    expect(byDay(day, 'highest').map((p) => p.y)).toEqual([30]);
  });
});

describe('guided QSO lessons', () => {
  it('spell prosigns in dits and dahs, with no dash or dot standing for one', () => {
    const me = { call: '9V1NE', name: 'SAM', qth: 'SINGAPORE', state: '', skcc: '' };
    const all = JSON.stringify(LESSONS.map((l) => l.steps({ me, them: newStation(mulberry32(1), 'world'), glyphs: true })));
    expect(all).toContain('dit dit dit dah dit dah');
    expect(all).not.toMatch(/–|· ·/);
  });
});
