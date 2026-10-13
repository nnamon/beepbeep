// Second-pass decoding through a worker, so the search (tens of milliseconds
// per over, more on a phone) never runs on the thread that times the key.
// Without workers (unit tests, a browser that refuses), it runs in place.
//
// A search that fails rejects its own request and nothing else: the worker
// answers it with the error. A worker that fails as a whole (its 'error' or
// 'messageerror' event: it did not load, or it crashed) is let go; the
// searches it held run here, each on its own, so one that fails again rejects
// only itself, and the next search starts a new worker. After `MAX_WORKERS`
// such failures in one page every search runs in place.

import { Decoder, type DecoderModel, type DecoderOutput } from './decoder';
import type { Kept } from './settle';

/** Workers started in one page before every search runs in place. */
export const MAX_WORKERS = 3;

interface Pending {
  model: DecoderModel;
  marks: { start: number; end: number }[];
  until?: number;
  keep?: Kept[];
  full?: boolean;
  prefer?: Kept[];
  resolve: (o: DecoderOutput[]) => void;
  reject: (e: unknown) => void;
}

type Answer = { id: number; outputs: DecoderOutput[] } | { id: number; error: string };

let worker: Worker | null = null;
let started = 0;
let seq = 0;
const pending = new Map<number, Pending>();

/** The search on this thread, settling the request either way. */
function inPlace(p: Pending) {
  try {
    p.resolve(Decoder.redecode(p.model, p.marks, p.until, p.keep, p.full, p.prefer));
  } catch (e) {
    p.reject(e);
  }
}

/** The worker failed as a whole: it is let go, and the searches it held run here. */
function lose(w: Worker) {
  if (worker !== w) return;
  worker = null;
  try {
    w.terminate();
  } catch {
    // Already gone.
  }
  const held = [...pending.values()];
  pending.clear();
  for (const p of held) inPlace(p);
}

function getWorker(): Worker | null {
  if (worker || typeof Worker === 'undefined' || started >= MAX_WORKERS) return worker;
  started++;
  try {
    const w = new Worker(new URL('./settle.worker.ts', import.meta.url), { type: 'module' });
    w.addEventListener('message', (e: MessageEvent<Answer>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if ('error' in e.data) p.reject(new Error(e.data.error));
      else p.resolve(e.data.outputs);
    });
    w.addEventListener('error', () => lose(w));
    w.addEventListener('messageerror', () => lose(w));
    worker = w;
  } catch {
    worker = null;
  }
  return worker;
}

/** Decoder.redecode, off the main thread when possible. Rejects when the search fails. */
export function redecodeAsync(model: DecoderModel, marks: { start: number; end: number }[], until?: number, keep?: Kept[], full?: boolean, prefer?: Kept[]): Promise<DecoderOutput[]> {
  return new Promise((resolve, reject) => {
    const p: Pending = { model, marks, until, keep, full, prefer, resolve, reject };
    const w = getWorker();
    if (!w) return inPlace(p);
    const id = ++seq;
    pending.set(id, p);
    try {
      w.postMessage({ id, model, marks, until, keep, full, prefer });
    } catch {
      // The request could not be sent (it cannot be copied, or the worker is gone): searched here.
      pending.delete(id);
      inPlace(p);
    }
  });
}
