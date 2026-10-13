// Audit: the join and its channel decoders on random input. Nothing may throw,
// and what the screen gets must stay well formed: text only grows at its end
// (until the cap or Clear), no doubled spaces, no space at a line's start or
// end, and pending starts with the space or line break that puts it after text.

import { describe, expect, it } from 'vitest';
import { SignalJoin } from './join';
import type { RadioEvent } from './detector';
import type { RadioSignal } from './source';
import { mulberry32 } from '../util/random';
import { keySend } from './band';
import type { ChannelRead } from './channel';
import { Decoder } from '../decoder/decoder';

function problems(prev: Map<number, string>, list: RadioSignal[], cleared: boolean): string[] {
  const out: string[] = [];
  for (const s of list) {
    const t = s.text;
    const p = s.pending;
    const all = t + p;
    if (/ {2}/.test(all)) out.push(`doubled space in ${JSON.stringify(all.slice(-80))}`);
    if (/ \n|\n /.test(all)) out.push(`space at a line end in ${JSON.stringify(all.slice(-80))}`);
    if (/\n\n/.test(all)) out.push(`empty line in ${JSON.stringify(all.slice(-80))}`);
    if (/^\s/.test(all)) out.push(`starts with a space: ${JSON.stringify(all.slice(0, 40))}`);
    if (/\s$/.test(t)) out.push(`text ends with a space: ${JSON.stringify(t.slice(-40))}`);
    if (t && p && !/^[ \n]/.test(p)) out.push(`pending not separated: ${JSON.stringify(t.slice(-20))} + ${JSON.stringify(p.slice(0, 20))}`);
    if (t.length > 20000) out.push(`text over the cap: ${t.length}`);
    const before = prev.get(s.id);
    if (before !== undefined && !cleared && !t.startsWith(before) && before.length < 19000) out.push(`text changed, not only added to: ${JSON.stringify(before.slice(-60))} -> ${JSON.stringify(t.slice(-60))}`);
    prev.set(s.id, t);
  }
  return out;
}

// Runs only with AUDIT_FUZZ=1 (about two minutes).
describe.skipIf(!process.env.AUDIT_FUZZ)('audit: the join on random input', () => {
  const runs: [number, boolean][] = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => [s, false]);
  runs.push([11, true], [12, true], [13, true], [14, true]);
  for (const [seed, async] of runs) {
    it(`seed ${seed}${async ? ', worker answering late' : ''}: never throws, and the text stays well formed`, async () => {
      const rng = mulberry32(seed);
      // The worker path: searches answered at random, up to a few batches late.
      const jobs: (() => void)[] = [];
      const read: ChannelRead = (model, marks, until, keep, full, prefer) =>
        new Promise((resolve) => jobs.push(() => resolve(Decoder.redecode(model, structuredClone(marks), until, keep, full, prefer))));
      const join = new SignalJoin({ channel: async ? { read } : { inPlace: true }, clock: () => 0 });
      const prev = new Map<number, string>();
      const found: string[] = [];
      let time = 0;
      // Up to 6 channels; each keys code or noise.
      const chans = new Map<number, { hz: number; next: number; queue: { t: number; down: boolean }[] }>();
      let nextCh = 0;
      const texts = ['CQ CQ DE 9V1NE K', 'TEST', 'E E', 'T', 'EEEEE', 'TTTT', 'R', '5NN 599', '<SK> TU', 'VVV VVV', 'HI HI', 'OOO', 'SOS'];
      const pending: { out: number; e: RadioEvent }[] = [];
      for (let b = 0; b < 12000; b++) {
        time += 0.05;
        // A new channel now and then, sometimes near the pitch of one that ended.
        if (rng() < 0.01 && chans.size < 6) {
          const ch = nextCh++;
          const hz = 400 + Math.round(rng() * 20) * 25 + (rng() < 0.5 ? Math.round(rng() * 20) : 0);
          chans.set(ch, { hz, next: time + rng() * 2, queue: [] });
          pending.push({ out: time, e: { type: 'signal', ch, hz, snr: 10 + rng() * 30, t: time } });
        }
        for (const [ch, c] of chans) {
          if (!c.queue.length && time >= c.next) {
            const r = rng();
            let marks: { start: number; end: number }[];
            if (r < 0.5) {
              const wpm = 5 + rng() * 45;
              const ow = rng() < 0.2 ? Math.max(3, wpm / (1 + rng() * 3)) : undefined;
              marks = keySend({ name: 'X', pitch: c.hz, wpm, overallWpm: ow, sends: [], keying: rng() < 0.3 ? 'bug' : 'machine' }, texts[Math.floor(rng() * texts.length)], b);
            } else if (r < 0.8) {
              // Noise: random lengths and gaps.
              marks = [];
              let t = 0;
              const n = 1 + Math.floor(rng() * 30);
              for (let k = 0; k < n; k++) {
                const len = Math.exp(Math.log(0.002) + rng() * (Math.log(3) - Math.log(0.002)));
                marks.push({ start: t, end: t + len });
                t += len + Math.exp(Math.log(0.002) + rng() * (Math.log(8) - Math.log(0.002)));
              }
            } else {
              // A held key or a single mark.
              const len = rng() < 0.5 ? 0.03 + rng() * 0.3 : 1 + rng() * 20;
              marks = [{ start: 0, end: len }];
            }
            const at = time + 0.1;
            for (const m of marks) {
              c.queue.push({ t: at + m.start, down: true });
              // Now and then a mark withdrawn: its key-up at its own start.
              c.queue.push({ t: rng() < 0.03 ? at + m.start : at + m.end, down: false });
            }
            c.next = at + (marks.at(-1)?.end ?? 0) + Math.exp(Math.log(0.05) + rng() * (Math.log(70) - Math.log(0.05)));
          }
          // Events come out up to 0.3 s after their time, in order per channel.
          while (c.queue.length && c.queue[0].t <= time - 0.3 * rng()) {
            const e = c.queue.shift()!;
            pending.push({ out: time, e: { type: 'key', ch, down: e.down, t: e.t } });
          }
          if (!c.queue.length && rng() < 0.002) {
            pending.push({ out: time, e: { type: 'gone', ch, t: time } });
            chans.delete(ch);
          }
        }
        const batch = pending.splice(0).map((x) => x.e);
        try {
          join.feed(batch, time, 0.35, time * 1000);
          if (async) {
            await new Promise((r) => setImmediate(r));
            if (rng() < 0.4) jobs.shift()?.();
            await new Promise((r) => setImmediate(r));
          }
        } catch (err) {
          throw new Error(`seed ${seed}, batch ${b}: ${(err as Error).stack}`);
        }
        let cleared = false;
        if (rng() < 0.0005) {
          join.clear();
          cleared = true;
          prev.clear();
        }
        if (rng() < 0.0005) {
          // Stop, then Start: a new detector, whose time and channels start again.
          join.stop();
          chans.clear();
          time = 0;
          nextCh = 0;
          pending.length = 0;
        }
        if (b % 4 === 0 || cleared) {
          for (const p of problems(prev, join.list(), cleared)) if (found.length < 20) found.push(`batch ${b}: ${p}`);
        }
      }
      join.stop();
      for (let k = 0; k < 100000 && (jobs.length || !join.idle); k++) {
        jobs.shift()?.();
        await new Promise((r) => setImmediate(r));
      }
      for (const p of problems(prev, join.list(), false)) if (found.length < 20) found.push(`end: ${p}`);
      const l = join.list();
      console.log(`seed ${seed}: ${l.length} signals, ${l.reduce((n, x) => n + x.text.length, 0)} characters, ${join.counts.marks} marks, ${join.counts.withdrawn} withdrawn, ${join.counts.late} late; sample: ${JSON.stringify(l[0]?.text.slice(-120))}`);
      expect(found).toEqual([]);
    }, 600_000);
  }
});
