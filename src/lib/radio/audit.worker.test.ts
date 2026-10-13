// Audit: what the Radio's text does when one search in the worker fails.
// A fake Worker stands in for the browser's: it runs the search when posted
// to, and, as a browser does when a worker's message handler throws, fires
// 'error' on the Worker instead of answering.

import { afterAll, describe, expect, it, vi } from 'vitest';
import { keySend } from './band';
import { feed } from './perturb';
import { Decoder } from '../decoder/decoder';

type Listener = (e: unknown) => void;
class FakeWorker {
  private on: Record<string, Listener[]> = {};
  constructor(_url: URL, _opts?: unknown) {}
  addEventListener(type: string, l: Listener) {
    (this.on[type] ??= []).push(l);
  }
  postMessage(data: { id: number; model: never; marks: never; until: never; keep: never; full: never; prefer: never }) {
    setTimeout(() => {
      try {
        const outputs = Decoder.redecode(data.model, data.marks, data.until, data.keep, data.full, data.prefer);
        for (const l of this.on.message ?? []) l({ data: { id: data.id, outputs } });
      } catch {
        // An uncaught error in the worker's onmessage: the page's Worker gets 'error'.
        for (const l of this.on.error ?? []) {
          try {
            l({ message: 'search failed' });
          } catch {
            // The page's handler threw too (an uncaught error in the browser's event dispatch).
          }
        }
      }
    }, 1);
  }
  terminate() {}
}

vi.stubGlobal('Worker', FakeWorker);
afterAll(() => vi.unstubAllGlobals());

const marksOf = (text: string, at: number) => keySend({ name: 'X', pitch: 700, wpm: 20, sends: [] }, text, 0).map((m) => ({ start: m.start + at, end: m.end + at }));

async function settle(...decs: { idle: boolean }[]) {
  for (let i = 0; i < 400 && !decs.every((d) => d.idle); i++) await new Promise((r) => setTimeout(r, 5));
}

describe('audit: one failed search on the worker path', () => {
  it('stops only the signal it belongs to, not every signal for the rest of the session', async () => {
    const { ChannelDecoder } = await import('./channel');
    // One search fails: the first one that reads the marks of channel A's over.
    const real = Decoder.redecode;
    const marksA = marksOf('CQ CQ DE 9V1NE K', 1);
    const spy = vi.spyOn(Decoder, 'redecode').mockImplementation((model, marks, ...rest) => {
      if (marks.length && Math.abs(marks[0].start - marksA[0].start) < 1e-9 && rest[0] === undefined) throw new Error('search failed');
      return real.call(Decoder, model, marks, ...rest);
    });
    try {
      const a = new ChannelDecoder();
      const b = new ChannelDecoder();
      feed(a, marksA);
      await settle(a);
      // Another signal, after the failure.
      feed(b, marksOf('QRZ DE JA1QRT K', 30));
      await settle(b);
      expect(b.text).toBe('QRZ DE JA1QRT K');
      expect(b.idle).toBe(true);
    } finally {
      spy.mockRestore();
    }
  }, 60_000);
});
