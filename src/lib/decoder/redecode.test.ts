// The search through a worker (redecode.ts) when the search or the worker
// fails. A fake Worker stands in for the browser's: it runs the real worker
// script (settle.worker.ts), or fails as a whole the way a browser reports it
// ('error' on the Worker object).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Decoder as StaticDecoder } from './decoder';

type Listener = (e: unknown) => void;
type Job = { id: number; marks: { start: number; end: number }[] } & Record<string, unknown>;
type WorkerSelf = { onmessage: ((e: { data: Job }) => void) | null; postMessage: (m: unknown) => void };

/** Every fake worker made, newest last. */
let made: FakeWorker[] = [];
/** How the next fake workers behave: answer through the worker script, or fail as a whole on a search that throws. */
let mode: 'script' | 'crash' = 'script';
/** The worker script's global, and the decoder module it and redecode.ts use. */
let scope: WorkerSelf;
let Dec: typeof StaticDecoder;

class FakeWorker {
  on: Record<string, Listener[]> = {};
  posted = 0;
  terminated = false;
  constructor() {
    made.push(this);
  }
  addEventListener(type: string, l: Listener) {
    (this.on[type] ??= []).push(l);
  }
  emit(type: string, e: unknown) {
    for (const l of this.on[type] ?? []) l(e);
  }
  postMessage(data: Job) {
    this.posted++;
    const crash = mode === 'crash';
    setTimeout(() => {
      if (this.terminated) return;
      if (crash) {
        try {
          const outputs = Dec.redecode(data.model as never, data.marks, data.until as never, data.keep as never, data.full as never, data.prefer as never);
          this.emit('message', { data: { id: data.id, outputs } });
        } catch {
          this.emit('error', { message: 'search failed' });
        }
        return;
      }
      scope.postMessage = (m) => this.emit('message', { data: m });
      scope.onmessage!({ data });
    }, 1);
  }
  terminate() {
    this.terminated = true;
  }
}

const marks = (n: number, at = 1) => Array.from({ length: n }, (_, i) => ({ start: at + i * 0.2, end: at + i * 0.2 + (i % 3 ? 0.06 : 0.18) }));
const model = () => new StaticDecoder({ initialWpm: 20 }).model();

/** How a request settled, or 'never' if it had not within two seconds. */
function within<T>(p: Promise<T>, ms = 2000): Promise<{ ok: T } | { err: unknown } | 'never'> {
  return Promise.race([p.then((ok) => ({ ok }), (err: unknown) => ({ err })), new Promise<'never'>((r) => setTimeout(() => r('never'), ms))]);
}

/** redecode.ts as a new page loads it, with the worker script ready in its own scope. */
async function load() {
  vi.resetModules();
  scope = { onmessage: null, postMessage: () => undefined };
  vi.stubGlobal('self', scope);
  Dec = (await import('./decoder')).Decoder;
  const mod = await import('./redecode');
  await import('./settle.worker');
  return mod;
}

/** Searches of `bad` (by its first mark) throw; the rest run. */
function failOn(bad: { start: number }[]) {
  const real = Dec.redecode;
  vi.spyOn(Dec, 'redecode').mockImplementation((m, mk, ...rest) => {
    if (mk.length && mk[0].start === bad[0].start) throw new Error('search failed');
    return real.call(Dec, m, mk, ...rest);
  });
}

describe('the search through a worker', () => {
  beforeEach(() => {
    made = [];
    mode = 'script';
    vi.stubGlobal('Worker', FakeWorker);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('a search that fails in the worker fails only its own request, and the worker goes on', async () => {
    const { redecodeAsync } = await load();
    const bad = marks(8, 50);
    failOn(bad);
    const [a, b, c] = await Promise.all([within(redecodeAsync(model(), marks(8))), within(redecodeAsync(model(), bad)), within(redecodeAsync(model(), marks(8, 9)))]);
    expect(a).toHaveProperty('ok');
    expect(b).toHaveProperty('err');
    expect(c).toHaveProperty('ok');
    expect(await within(redecodeAsync(model(), marks(6)))).toHaveProperty('ok');
    expect(made).toHaveLength(1);
  });

  it('a worker that fails as a whole: what it held is searched here, a search that fails again rejects alone, and a new worker takes the next', async () => {
    mode = 'crash';
    const { redecodeAsync } = await load();
    const bad = marks(8, 50);
    failOn(bad);
    const [b, a, c] = await Promise.all([within(redecodeAsync(model(), bad)), within(redecodeAsync(model(), marks(8))), within(redecodeAsync(model(), marks(8, 9)))]);
    expect(b).toHaveProperty('err');
    expect(a).toHaveProperty('ok');
    expect(c).toHaveProperty('ok');
    expect(made[0].terminated).toBe(true);
    mode = 'script';
    expect(await within(redecodeAsync(model(), marks(6)))).toHaveProperty('ok');
    expect(made).toHaveLength(2);
    expect(made[1].posted).toBe(1);
  });

  it('once three workers have failed, every search runs in place', async () => {
    mode = 'crash';
    const { redecodeAsync, MAX_WORKERS } = await load();
    const bad = marks(8, 50);
    failOn(bad);
    for (let k = 0; k < MAX_WORKERS; k++) expect(await within(redecodeAsync(model(), bad))).toHaveProperty('err');
    expect(made).toHaveLength(MAX_WORKERS);
    expect(await within(redecodeAsync(model(), marks(6)))).toHaveProperty('ok');
    expect(await within(redecodeAsync(model(), bad))).toHaveProperty('err');
    expect(made).toHaveLength(MAX_WORKERS);
  });
});
