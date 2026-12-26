// Audit: what the join lists while listening to static and a busy band.

import { describe, it } from 'vitest';
import { renderBand } from './band';
import { SCENARIOS } from './scenarios';
import { listenApp } from './listen';

const FS = 48000;

// Runs only with AUDIT_LIST=1; prints, checks nothing.
describe.skipIf(!process.env.AUDIT_LIST)('audit: signals listed while listening', () => {
  for (const name of ['noise and QRN only', 'noise and voice only', 'heavy QRN', 'busy band']) {
    it(name, () => {
      const sc = SCENARIOS.find((s) => s.name === name)!;
      const band = renderBand(sc.band, FS);
      let batches = 0;
      let withEmpty = 0;
      let emptyFirst = 0;
      const ids = new Set<number>();
      const emptyIds = new Set<number>();
      listenApp(band.samples, FS, {
        onBatch: (join) => {
          const list = join.list();
          batches++;
          const empty = list.filter((s) => !(s.text + s.pending).trim());
          for (const s of list) ids.add(s.id);
          for (const s of empty) emptyIds.add(s.id);
          if (empty.length) withEmpty++;
          if (list.length && !(list[0].text + list[0].pending).trim()) emptyFirst++;
        },
      });
      console.log(`${name}: ${band.seconds.toFixed(0)} s, ${ids.size} signals listed, ${emptyIds.size} of them with no text at some point; ${withEmpty} of ${batches} batches list a signal with no text, ${emptyFirst} have it first (newest activity)`);
    }, 600_000);
  }
});
