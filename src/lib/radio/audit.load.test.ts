// Audit: five busy channels sharing the one search worker, on a simulated
// clock. Each search takes as long as it really takes here (times FACTOR, for
// a phone), and the worker does one at a time, as in the app.

import { describe, expect, it } from 'vitest';
import { keySend } from './band';
import { SignalJoin } from './join';
import type { RadioEvent } from './detector';
import type { ChannelRead } from './channel';
import { Decoder, type DecoderOutput } from '../decoder/decoder';
import { cer as cerOf } from '../util/text';

// Runs only with AUDIT_FACTOR set (several minutes).
const FACTOR = Number(process.env.AUDIT_FACTOR ?? 1);
const MINUTES = Number(process.env.AUDIT_MINUTES ?? 2);

const TEXTS = [
  'SM5RYC DE ZS6WBK = R R FB ANNA SOLID CPY = UR SIG 599 IN PRETORIA BUT QSB AT TIMES = RIG IS A HOMEBREW 50W ES 3 EL YAGI = WX CLEAR ES COOL 9C = TNX FER NICE QSO ES HPE CU AGN ON 20M = 73 SM5RYC DE ZS6WBK <SK>',
  'CQ CQ CQ DE JA1QRT JA1QRT JA1QRT PSE K',
  'G4ABC DE 9V1NE GM OM TNX FER CALL UR RST 579 579 NAME KENJI QTH TOKYO HW CPY',
];

type Out = { e: RadioEvent; out: number };

function station(ch: number, hz: number, wpm: number, until: number, seed: number): { evs: Out[]; sent: string } {
  const evs: Out[] = [{ e: { type: 'signal', ch, hz, snr: 30, t: 0.2 }, out: 0.2 }];
  let at = 1 + seed * 0.3;
  let out = 0.2;
  const sent: string[] = [];
  for (let k = 0; at < until; k++) {
    const text = TEXTS[(k + seed) % TEXTS.length];
    sent.push(text);
    const marks = keySend({ name: 'X', pitch: hz, wpm, sends: [], seed }, text, k).map((m) => ({ start: m.start + at, end: m.end + at }));
    for (const m of marks) {
      out = Math.max(out, m.start + 0.05);
      evs.push({ e: { type: 'key', ch, down: true, t: m.start }, out });
      out = Math.max(out, m.end + 0.3);
      evs.push({ e: { type: 'key', ch, down: false, t: m.end }, out });
    }
    at = marks[marks.length - 1].end + 2.5;
  }
  return { evs, sent: sent.join('\n') };
}

describe.skipIf(!process.env.AUDIT_FACTOR)('audit: five busy channels, one worker (AUDIT_FACTOR=n, AUDIT_MINUTES=n)', () => {
  it(`keeps up (factor ${FACTOR}, ${MINUTES} minutes)`, async () => {
    // The simulated worker: one search at a time, finished `cost` seconds of input time after it starts.
    let now = 0;
    const queue: { args: Parameters<ChannelRead>; resolve: (o: DecoderOutput[]) => void }[] = [];
    let busyUntil = 0;
    let current: { out: DecoderOutput[]; resolve: (o: DecoderOutput[]) => void } | null = null;
    let searches = 0;
    let workSec = 0;
    let biggest = 0;
    const read: ChannelRead = (model, marks, until, keep, full, prefer) =>
      new Promise((resolve) => queue.push({ args: [model, structuredClone(marks), until, keep, full, prefer], resolve }));
    const step = () => {
      if (current && now >= busyUntil) {
        current.resolve(current.out);
        current = null;
      }
      if (!current && queue.length) {
        const j = queue.shift()!;
        const t0 = performance.now();
        const out = Decoder.redecode(...(j.args as [never, never, never, never, never, never]));
        const cost = ((performance.now() - t0) / 1000) * FACTOR;
        searches++;
        workSec += cost;
        biggest = Math.max(biggest, (j.args[1] as unknown[]).length);
        busyUntil = now + cost;
        current = { out, resolve: j.resolve };
      }
    };
    const join = new SignalJoin({ channel: { read }, clock: () => now * 1000 });
    const stations = [18, 22, 25, 28, 32].map((wpm, i) => station(i, 500 + 100 * i, wpm, MINUTES * 60, i + 1));
    const evs = stations.flatMap((s) => s.evs).sort((a, b) => a.out - b.out);
    const secs = evs[evs.length - 1].out;
    let i = 0;
    let mostBehind = 0;
    type Live = Map<number, { dec: { footprint: { writtenTo: number; marks: number }; idle: boolean } }>;
    const liveOf = (j: SignalJoin) => (j as unknown as { live: Live }).live;
    const sync = new SignalJoin({ channel: { inPlace: true }, clock: () => now * 1000 });
    let mostMarks = 0;
    let mostClosing = 0;
    const hist: Record<number, { want: { w: number; t: number }[]; at: number }> = {};
    const delays: number[] = [];
    const lastShown = new Map<string, string>();
    const missing = new Map<string, { text: string; at: number }>();
    const gaps: number[] = [];
    const drops: Record<string, number> = { worker: 0, 'in place': 0 };
    const screens: Record<string, number> = { worker: 0, 'in place': 0 };
    for (now = 0.05; now < secs + 15; now += 0.05) {
      const batch: RadioEvent[] = [];
      while (i < evs.length && evs[i].out <= now) batch.push(evs[i++].e);
      join.feed(batch, now, 0.35, now * 1000);
      sync.feed(batch, now, 0.35, now * 1000);
      for (let k = 0; k < 3; k++) await Promise.resolve();
      step();
      for (let k = 0; k < 6; k++) await Promise.resolve();
      step();
      // What the screen shows every 250 ms: count the times the newest words leave it (and come back later).
      if (Math.round(now / 0.05) % 5 === 0) {
        for (const [name, j] of [['worker', join], ['in place', sync]] as const) {
          for (const sig of j.list()) {
            const shown = (sig.text + sig.pending).split(/\s+/).filter(Boolean).join(' ');
            const key = `${name}:${sig.id}`;
            const before = lastShown.get(key);
            const gone = missing.get(key);
            if (gone !== undefined && shown.startsWith(gone.text)) {
              const d = now - gone.at;
              if (name === 'worker') gaps.push(d);
              missing.delete(key);
            }
            if (before !== undefined && shown.length < before.length && before.startsWith(shown)) {
              drops[name]++;
              if (!missing.has(key)) missing.set(key, { text: before, at: now });
            }
            lastShown.set(key, shown);
          }
          screens[name]++;
        }
      }
      const s = liveOf(sync);
      for (const [ch, t] of liveOf(join)) {
        const f = t.dec.footprint;
        const g = s.get(ch)?.dec.footprint;
        if (g) {
          const h = (hist[ch] ??= { want: [], at: 0 });
          if (!h.want.length || h.want[h.want.length - 1].w !== g.writtenTo) h.want.push({ w: g.writtenTo, t: now });
          // The oldest in-place write the worker path has not reached yet.
          while (h.want.length && f.writtenTo >= h.want[0].w - 1e-9) h.want.shift();
          if (h.want.length) {
            const d = now - h.want[0].t;
            mostBehind = Math.max(mostBehind, d);
            delays.push(d);
          }
        }
        mostMarks = Math.max(mostMarks, f.marks);
        mostClosing = Math.max(mostClosing, ((t.dec as unknown as { closing: unknown[] }).closing ?? []).length);
      }
    }
    sync.stop();
    join.stop();
    for (let k = 0; k < 100000 && !join.idle; k++) {
      now += 0.05;
      await new Promise((r) => setImmediate(r));
      step();
    }
    const list = join.list().sort((a, b) => a.pitch - b.pitch);
    const cer = list.map((s, k) => {
      return cerOf(stations[k].sent, s.text + s.pending);
    });
    const syncList = sync.list().sort((a, b) => a.pitch - b.pitch);
    const syncCer = syncList.map((s, k) => cerOf(stations[k].sent, s.text + s.pending));
    if (process.env.AUDIT_SHOW) {
      list.forEach((s, k) => {
        console.log(`--- ${s.pitch} worker:\n${s.text + s.pending}\n--- in place:\n${syncList[k].text + syncList[k].pending}\n--- sent:\n${stations[k].sent}`);
      });
    }
    console.log(
      `screen updates where shown words were taken away: worker ${drops.worker}, in place ${drops['in place']} (of ${screens.worker} updates of 5 signals); words back after ${gaps.length ? `median ${[...gaps].sort((x, y) => x - y)[gaps.length >> 1].toFixed(2)} s, longest ${Math.max(...gaps).toFixed(2)} s` : 'none'}\n` +
      `in place CER per station: ${syncCer.map((c) => (c * 100).toFixed(1) + '%').join(' ')}\n` +
      `factor ${FACTOR}: ${searches} searches, worker busy ${((workSec / (secs + 15)) * 100).toFixed(0)}% of the time, largest window ${biggest} marks, most marks held ${mostMarks}, words written up to ${mostBehind.toFixed(1)} s after the in-place decoder wrote them (${delays.length} batch-channels behind at all), at most ${mostClosing} ended overs waiting\n` +
        `CER per station: ${cer.map((c) => (c * 100).toFixed(1) + '%').join(' ')}\n` +
        list.map((s) => `${s.pitch}: ${(s.text + s.pending).slice(0, 300).replaceAll('\n', ' | ')}`).join('\n'),
    );
    // Late or not, the worker path ends with the same text as reading in place.
    expect(list.map((x) => x.text + x.pending)).toEqual(syncList.map((x) => x.text + x.pending));
  }, 3_600_000);
});
