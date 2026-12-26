// The Radio screen's transcript: text as it arrives, with times, for Save.

import { describe, expect, it } from 'vitest';
import { Transcript, added, ending, fileName, parts, readable } from './transcript';
import type { RadioSignal } from './source';
import type { RadioEvent } from './detector';
import { keySend } from './band';
import { BATCH_SEC } from './batch';
import { SignalJoin } from './join';

interface Shown {
  dropped?: number;
  /** When each line of the text began, and of the text still being read (ms; the tests' page clock is the device's). */
  lines?: number[];
  pendingLines?: number[];
  pitch?: number;
  wpm?: number | null;
}

const sig = (id: number, text: string, pending = '', o: Shown = {}): RadioSignal => ({
  id,
  pitch: o.pitch ?? 652,
  wpm: o.wpm === undefined ? 20 : o.wpm,
  snr: 30,
  keying: false,
  lastHeard: 0,
  text,
  dropped: o.dropped ?? 0,
  lineTimes: o.lines ?? [],
  pending,
  pendingTimes: o.pendingLines ?? [],
});

/** Local time on 13 October 2026. */
const at = (h: number, m: number, s = 0) => new Date(2026, 9, 13, h, m, s).getTime();

/** The transcript told at `when`, its page clock the same as the device's. */
const tell = (t: Transcript, list: RadioSignal[], when: number) => t.update(list, when, when);

describe('added', () => {
  it('finds text added at the end', () => {
    expect(added('', 'CQ CQ', 0)).toBe('CQ CQ');
    expect(added('CQ CQ', 'CQ CQ\nDE 9V1NE', 0)).toBe('\nDE 9V1NE');
    expect(added('CQ CQ', 'CQ CQ', 0)).toBe('');
  });

  it('allows for the oldest text dropped from the front', () => {
    const prev = 'CQ CQ DE 9V1NE K\nQRZ DE 9V1NE K';
    const next = 'DE 9V1NE K\nQRZ DE 9V1NE K\nG4ABC DE 9V1NE';
    expect(added(prev, next, 6)).toBe('\nG4ABC DE 9V1NE');
  });

  it('finds the same over sent again once the oldest text is dropped', () => {
    // Text that reads the same before and after: only the count of dropped characters tells what is new.
    expect(added('9V1NE\n9V1NE', '9V1NE\n9V1NE', 6)).toBe('\n9V1NE');
    expect(added('9V1NE\n9V1NE', '9V1NE\n9V1NE', 12)).toBe('9V1NE\n9V1NE');
  });

  it('says when the text started again', () => {
    expect(added('CQ CQ DE 9V1NE K', '', -16)).toBeNull();
  });
});

describe('Transcript', () => {
  it('stamps each line with the time it was heard', () => {
    const t = new Transcript();
    tell(t, [sig(1, '', 'CQ', { pendingLines: [at(14, 1)] })], at(14, 1, 30));
    tell(t, [sig(1, '', 'CQ CQ DE 9V1NE K', { pendingLines: [at(14, 1)] })], at(14, 1, 50));
    const got = tell(t, [sig(1, 'CQ CQ DE 9V1NE K', '', { lines: [at(14, 1)] })], at(14, 2, 5));
    expect(got.get(1)).toBe('CQ CQ DE 9V1NE K');
    tell(t, [sig(1, 'CQ CQ DE 9V1NE K', '\nQRZ', { lines: [at(14, 1)], pendingLines: [at(14, 1), at(14, 3)] })], at(14, 4));
    expect(t.file(new Date(at(14, 5)))).toBe(
      [
        'BeepBeep Radio',
        "Saved on 13 October 2026 at 14:05. Times are this device's local time.",
        '',
        'Signal at 652 Hz, 20 wpm, first heard at 14:01',
        '14:01  CQ CQ DE 9V1NE K',
        '14:03  QRZ',
        '',
      ].join('\n'),
    );
  });

  it('keeps every signal, oldest first, with what a beginner can read', () => {
    const t = new Transcript();
    const one = sig(1, 'CQ CQ DE 9V1NE K', '', { lines: [at(9, 0)] });
    const two = { pitch: 701, wpm: null };
    tell(t, [one], at(9, 0, 10));
    tell(t, [sig(2, '9V1NE DE JA1ABC <KN>', '', { ...two, lines: [at(9, 1)] }), one], at(9, 1, 10));
    tell(t, [sig(2, '9V1NE DE JA1ABC <KN>\nR R ⁇ 73', '', { ...two, lines: [at(9, 1), at(9, 2)] }), one], at(9, 2, 10));
    expect(t.signals).toBe(2);
    const file = t.file(new Date(at(9, 3)));
    expect(file).toContain('Signal at 652 Hz, 20 wpm, first heard at 09:00\n09:00  CQ CQ DE 9V1NE K\n');
    expect(file).toContain('Signal at 701 Hz, speed not measured, first heard at 09:01\n09:01  9V1NE DE JA1ABC <KN>\n09:02  R R ○ 73\n');
    expect(file.indexOf('652 Hz')).toBeLessThan(file.indexOf('701 Hz'));
    // The circle is explained once, in the lines at the top.
    expect(file.split('\n\n')[0].split('\n')).toEqual([
      'BeepBeep Radio',
      "Saved on 13 October 2026 at 09:03. Times are this device's local time.",
      '○ marks a sound BeepBeep could not read as a character.',
    ]);
  });

  it('keeps a long over on one line when it is written in parts', () => {
    const t = new Transcript();
    tell(t, [sig(1, '', 'PARIS PARIS', { pendingLines: [at(10, 0)] })], at(10, 0, 20));
    tell(t, [sig(1, 'PARIS PARIS', ' PARIS', { lines: [at(10, 0)], pendingLines: [at(10, 0)] })], at(10, 1));
    tell(t, [sig(1, 'PARIS PARIS PARIS', '', { lines: [at(10, 0)] })], at(10, 2));
    expect(t.file(new Date(at(10, 3)))).toContain('\n10:00  PARIS PARIS PARIS\n');
  });

  it('goes on after the source drops its oldest text', () => {
    const t = new Transcript();
    tell(t, [sig(1, 'AAA BBB', '', { lines: [at(10, 0)] })], at(10, 0, 30));
    tell(t, [sig(1, 'BBB\nCCC', '', { dropped: 4, lines: [at(10, 0, 10), at(10, 1)] })], at(10, 1, 30));
    const file = t.file(new Date(at(10, 2)));
    expect(file).toContain('10:00  AAA BBB\n10:01  CCC\n');
    expect(t.size).toBe('AAA BBB\nCCC'.length);
  });

  it('keeps an over sent again and again once the oldest text is dropped', () => {
    const t = new Transcript();
    // A beacon: the source keeps two lines, and every new over reads the same as the last.
    tell(t, [sig(1, '9V1NE\n9V1NE', '', { lines: [at(10, 0), at(10, 1)] })], at(10, 1, 30));
    tell(t, [sig(1, '9V1NE\n9V1NE', '', { dropped: 6, lines: [at(10, 1), at(10, 2)] })], at(10, 2, 30));
    // Three more overs before the screen is told again: the source has dropped the first of them already.
    tell(t, [sig(1, '9V1NE\n9V1NE', '', { dropped: 24, lines: [at(10, 4), at(10, 5)] })], at(10, 5, 30));
    const file = t.file(new Date(at(10, 6)));
    expect(file).toContain('\n10:00  9V1NE\n10:01  9V1NE\n10:02  9V1NE\n10:04  9V1NE\n10:05  9V1NE\n');
  });

  it('times each line by when it was heard, however late the screen is told', () => {
    const t = new Transcript();
    // The page clock (performance.now()) started at 08:00; the screen is told 9 minutes late.
    const page = (h: number, m: number) => at(h, m) - at(8, 0);
    t.update([sig(1, 'CQ DE 9V1NE K', '\nQRZ', { lines: [page(9, 1)], pendingLines: [page(9, 1), page(9, 3)] })], at(9, 10), page(9, 10));
    expect(t.file(new Date(at(9, 11)))).toContain('first heard at 09:01\n09:01  CQ DE 9V1NE K\n09:03  QRZ\n');
  });

  it('forgets everything on Clear', () => {
    const t = new Transcript();
    tell(t, [sig(1, 'CQ', '\nDE', { lines: [at(10, 0)], pendingLines: [at(10, 0), at(10, 0)] })], at(10, 0));
    expect(t.size).toBe(5);
    t.clear();
    expect(t.size).toBe(0);
    expect(t.signals).toBe(0);
    expect(t.file(new Date(at(10, 1)))).toContain('No signals were heard.');
  });

  it('stops showing text still being read once the source lets a signal go', () => {
    const t = new Transcript();
    tell(t, [sig(1, 'CQ', '\nDE', { lines: [at(10, 0)], pendingLines: [at(10, 0), at(10, 0)] })], at(10, 0));
    tell(t, [], at(10, 1));
    expect(t.size).toBe(2);
    expect(t.file(new Date(at(10, 2)))).not.toContain('DE');
  });

  it('counts for Clear only the signals the source still lists, and keeps the text of the rest for Save', () => {
    const t = new Transcript();
    tell(t, [sig(1, 'CQ DE 9V1NE K', '', { lines: [at(10, 0)] }), sig(2, 'QRZ', '', { lines: [at(10, 0)] })], at(10, 0, 30));
    expect(t.signals).toBe(2);
    tell(t, [sig(1, 'CQ DE 9V1NE K', '', { lines: [at(10, 0)] })], at(10, 1));
    expect(t.signals).toBe(1);
    expect(t.size).toBe('CQ DE 9V1NE K'.length + 'QRZ'.length);
    expect(t.file(new Date(at(10, 2)))).toContain('10:00  QRZ');
  });
});

describe('Save, from the source the screen uses', () => {
  /** A station's key events as the detector gives them, each with the detector time it comes out at. */
  function station(text: string, at: number): { e: RadioEvent; out: number }[] {
    const evs: { e: RadioEvent; out: number }[] = [{ e: { type: 'signal', ch: 0, hz: 700, snr: 30, t: at }, out: at }];
    // As from the detector: up to 0.3 seconds late, and in order.
    let out = at;
    for (const m of keySend({ name: 'X', pitch: 700, wpm: 20, sends: [] }, text, 0)) {
      out = Math.max(out, m.start + at + 0.05);
      evs.push({ e: { type: 'key', ch: 0, down: true, t: m.start + at }, out });
      out = Math.max(out, m.end + at + 0.3);
      evs.push({ e: { type: 'key', ch: 0, down: false, t: m.end + at }, out });
    }
    return evs;
  }

  it('times each line by when it was heard, however late or rarely the screen is told', () => {
    // The page clock starts at 07:59:00. Three overs, each starting 50 seconds into a minute.
    const zero = at(7, 59);
    const overs = ['CQ CQ DE 9V1NE K', 'G4ABC DE 9V1NE', 'QRZ DE 9V1NE K'];
    const events = overs.flatMap((text, k) => station(text, 50 + 60 * k)).sort((a, b) => a.out - b.out);
    // Told every batch, once a second (a hidden page), and once a minute (a page hidden for 5 minutes).
    const files = [1, 1 / BATCH_SEC, 60 / BATCH_SEC].map((every) => {
      const join = new SignalJoin({ channel: { inPlace: true } });
      const t = new Transcript();
      let i = 0;
      let page = 0;
      for (let n = 1; n * BATCH_SEC < 60 * overs.length + 20; n++) {
        const time = n * BATCH_SEC;
        const batch: RadioEvent[] = [];
        while (i < events.length && events[i].out <= time) batch.push(events[i++].e);
        page = time * 1000;
        join.feed(batch, time, 0.35, page);
        if (n % Math.round(every) === 0) t.update(join.list(), zero + page, page);
      }
      join.stop();
      t.update(join.list(), zero + page, page);
      return t.file(new Date(zero + page));
    });
    expect(files[0]).toContain('first heard at 07:59\n07:59  CQ CQ DE 9V1NE K\n08:00  G4ABC DE 9V1NE\n08:01  QRZ DE 9V1NE K\n');
    expect(files[1]).toBe(files[0]);
    expect(files[2]).toBe(files[0]);
  }, 180_000);
});

describe('showing text', () => {
  it('marks prosigns and unreadable sounds', () => {
    expect(parts('R R <AR> ⁇ 73')).toEqual([
      { kind: 'text', text: 'R R ' },
      { kind: 'prosign', text: 'AR' },
      { kind: 'text', text: ' ' },
      { kind: 'unreadable', text: '○' },
      { kind: 'text', text: ' 73' },
    ]);
    expect(readable('R ⁇ <SK>')).toBe('R ○ <SK>');
  });

  it('shows the end of a signal on one line, from a word', () => {
    expect(ending({ text: 'CQ CQ\nDE 9V1NE\n', pending: 'K' })).toBe('CQ CQ DE 9V1NE K');
    expect(ending({ text: 'CQ CQ CQ DE 9V1NE 9V1NE K\n', pending: '' }, 12)).toBe('9V1NE K');
  });

  it('names the file by when it was saved', () => {
    expect(fileName(new Date(2026, 9, 3, 9, 5))).toBe('beepbeep-radio-2026-10-03-0905.txt');
  });
});
