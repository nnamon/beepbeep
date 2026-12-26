// What the Radio screen keeps of each signal for Save: its text as it came
// in, each line with the time it was heard, so the saved file has times.
// Built only from what a RadioSource sends, so it works the same behind any
// source: the source says how much it dropped from the front of a signal's
// text, so what it added is known exactly (the same over sent again is still
// new text), and when each line began, so the times are when the code was
// heard, however late the screen is told (a hidden page is told once a
// second, or once a minute).

import type { RadioSignal } from './source';

/** Characters kept per signal for Save. */
export const TRANSCRIPT_KEEP = 100_000;

/** How a sound that is no character is written, on screen and in copied or saved text. */
export const UNREADABLE = '○';

/**
 * The text a signal added since it was last seen: the end of `text` after
 * what is left of `prev` once the source dropped `dropped` more characters
 * from its front. Null when the source started the text again.
 */
export function added(prev: string, text: string, dropped: number): string | null {
  if (dropped < 0) return null;
  return text.slice(Math.max(0, prev.length - dropped));
}

/** Text as people read it: unreadable sounds as a circle. Prosigns keep their brackets (<AR>). */
export function readable(text: string): string {
  return text.replaceAll('⁇', UNREADABLE);
}

/** Pieces of a line of decoded text, for showing it: prosigns are overlined, unreadable sounds marked. */
export type Part = { kind: 'text' | 'prosign' | 'unreadable'; text: string };

export function parts(line: string): Part[] {
  const out: Part[] = [];
  for (const bit of line.split(/(<[A-Z0-9]{2,}>|⁇)/)) {
    if (!bit) continue;
    if (bit === '⁇') out.push({ kind: 'unreadable', text: UNREADABLE });
    else if (bit.startsWith('<')) out.push({ kind: 'prosign', text: bit.slice(1, -1) });
    else out.push({ kind: 'text', text: bit });
  }
  return out;
}

/** The end of a signal's text on one line, about `max` characters, starting at a word. */
export function ending(s: Pick<RadioSignal, 'text' | 'pending'>, max = 60): string {
  const all = `${s.text} ${s.pending}`.replace(/\s+/g, ' ').trim();
  if (all.length <= max) return all;
  const cut = all.slice(-max);
  const at = cut.indexOf(' ');
  return at >= 0 && at < cut.length - 1 ? cut.slice(at + 1) : cut;
}

/** HH:MM on this device's clock. */
export function clockTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

interface Piece {
  /** When its line began, ms of this device's clock. */
  at: number;
  text: string;
}

/**
 * Text that ends a signal's text (or is all of its text still being read),
 * in pieces at its line breaks, each with the time its line began: `times`
 * has one for each line the text ends with, the last for its last line.
 */
function piecesOf(text: string, times: readonly number[], at: (ms: number | undefined) => number): Piece[] {
  const parts = text.split('\n');
  const first = times.length - parts.length;
  const out: Piece[] = [];
  parts.forEach((p, i) => {
    if (i || p) out.push({ at: at(times[first + i]), text: (i ? '\n' : '') + p });
  });
  return out;
}

interface Entry {
  pitch: number;
  wpm: number | null;
  /** When it was first heard, ms of this device's clock. */
  first: number;
  pieces: Piece[];
  size: number;
  /** The source's text, and what it had dropped from its front, when last seen. */
  prev: string;
  dropped: number;
  /** The text still being read, in pieces. */
  pending: Piece[];
  pendingSize: number;
  /** In the source's list when last told. */
  listed: boolean;
}

export class Transcript {
  private entries = new Map<number, Entry>();

  /**
   * The signals as the source sent them, at `at` (Date.now()); `now` is the
   * page clock at the same moment (performance.now()), the clock of the
   * source's times. Returns the text each signal added since the last
   * update, by id.
   */
  update(list: RadioSignal[], at = Date.now(), now = performance.now()): Map<number, string> {
    // The source's times on this device's clock. A time missing is taken as now.
    const clock = (ms: number | undefined) => (ms !== undefined && Number.isFinite(ms) ? Math.min(at, at - (now - ms)) : at);
    const out = new Map<number, string>();
    for (const e of this.entries.values()) e.listed = false;
    for (const s of list) {
      let e = this.entries.get(s.id);
      if (!e) {
        e = { pitch: s.pitch, wpm: s.wpm, first: at, pieces: [], size: 0, prev: '', dropped: s.dropped, pending: [], pendingSize: 0, listed: true };
        this.entries.set(s.id, e);
      }
      e.listed = true;
      e.pitch = s.pitch;
      e.wpm = s.wpm ?? e.wpm;
      const cut = s.dropped - e.dropped;
      const more = added(e.prev, s.text, cut);
      if (more === null) {
        // The source started this signal's text again.
        e.pieces = piecesOf(s.text, s.lineTimes, clock);
        e.size = s.text.length;
      } else if (more) {
        // Text added and dropped again before it was seen is lost: what follows goes on a line of its own.
        const lost = cut > e.prev.length && e.prev.length > 0;
        const pieces = piecesOf(lost ? `\n${more}` : more, s.lineTimes, clock);
        e.pieces.push(...pieces);
        for (const p of pieces) e.size += p.text.length;
        out.set(s.id, more);
        while (e.size > TRANSCRIPT_KEEP && e.pieces.length > 1) e.size -= e.pieces.shift()!.text.length;
      }
      e.prev = s.text;
      e.dropped = s.dropped;
      e.pending = s.pending ? piecesOf(s.pending, s.pendingTimes, clock) : [];
      e.pendingSize = s.pending.length;
      // First heard: the earliest line it showed, if the screen was told late.
      for (const p of [e.pieces[0], e.pending[0]]) if (p) e.first = Math.min(e.first, p.at);
    }
    // A signal the source no longer tracks: its text is kept, but nothing more is being read.
    for (const e of this.entries.values()) {
      if (e.listed) continue;
      e.pending = [];
      e.pendingSize = 0;
    }
    return out;
  }

  clear() {
    this.entries.clear();
  }

  /** Characters kept, every signal, the text still being read included. */
  get size(): number {
    let n = 0;
    for (const e of this.entries.values()) n += e.size + e.pendingSize;
    return n;
  }

  /** Signals the source lists now with any text: those Clear takes off the screen. */
  get signals(): number {
    let n = 0;
    for (const e of this.entries.values()) if (e.listed && (e.size || e.pendingSize)) n++;
    return n;
  }

  /** The text of every signal, oldest first, each line with the time it started. */
  file(saved: Date): string {
    const day = saved.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const out = ['BeepBeep Radio', `Saved on ${day} at ${clockTime(saved)}. Times are this device's local time.`];
    const entries = [...this.entries.values()].filter((e) => e.size || e.pendingSize).sort((a, b) => a.first - b.first);
    if (!entries.length) out.push('', 'No signals were heard.');
    // The circle is explained where it is used.
    if (entries.some((e) => e.pending.some((p) => p.text.includes('⁇')) || e.pieces.some((p) => p.text.includes('⁇')))) out.push(`${UNREADABLE} marks a sound BeepBeep could not read as a character.`);
    for (const e of entries) {
      const speed = e.wpm ? `${Math.round(e.wpm)} wpm` : 'speed not measured';
      out.push('', `Signal at ${Math.round(e.pitch)} Hz, ${speed}, first heard at ${clockTime(new Date(e.first))}`);
      const pieces = [...e.pieces, ...e.pending];
      let line = '';
      let lineAt = 0;
      const end = () => {
        if (line.trim()) out.push(`${clockTime(new Date(lineAt))}  ${readable(line.trim())}`);
        line = '';
      };
      for (const p of pieces) {
        for (const ch of p.text) {
          if (ch === '\n') {
            end();
            continue;
          }
          if (!line) lineAt = p.at;
          line += ch;
        }
      }
      end();
    }
    return `${out.join('\n')}\n`;
  }
}

/** The saved file's name, from the time it is saved: beepbeep-radio-2026-10-13-1405.txt. */
export function fileName(saved: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `beepbeep-radio-${saved.getFullYear()}-${two(saved.getMonth() + 1)}-${two(saved.getDate())}-${two(saved.getHours())}${two(saved.getMinutes())}.txt`;
}
