// A new station's text starts with its own first mark. Key clicks of stations
// nearby, heard through its filter before it starts, are far weaker than its
// marks, but the channel can't know that until it has heard some of them. And
// a channel that starts partway through the input must let its filter fill, or
// the filter's own start comes out as a mark and upsets the marks after it.

import { expect, it } from 'vitest';
import { renderBand, REF_AMP, type Band } from './band';
import { listenApp } from './listen';

const FS = 48000;

it.each([1, 3, 5, 7, 12])("reads a new station from its first letter, with two others sending (noise %i)", (seed) => {
  const texts = ['CQ CQ DE 9V1NE 9V1NE K', 'VK2BHF DE G4ABC UR 599 599 K', 'CQ CQ CQ DE JA1XYZ JA1XYZ K'];
  const band: Band = {
    stations: [
      { name: 'A', pitch: 600, wpm: 20, sends: [{ text: texts[0], at: 1 }] },
      { name: 'B', pitch: 780, wpm: 24, sends: [{ text: texts[1], at: 1.8 }] },
      { name: 'C', pitch: 500, wpm: 18, sends: [{ text: texts[2], at: 2.6 }] },
    ],
    noise: { snrDb: 30 },
    passband: [300, 2700],
    seed,
    seconds: 24,
  };
  const { samples } = renderBand(band, FS);
  const read = listenApp(samples.map((x) => (x * 0.25) / REF_AMP), FS).signals.sort((a, b) => a.pitch - b.pitch).map((s) => `${s.text}${s.pending}`.trim());
  expect(read).toEqual([texts[2], texts[0], texts[1]]);
});
