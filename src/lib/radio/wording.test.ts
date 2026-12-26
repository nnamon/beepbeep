// What the Radio screen, the Guide, the README and the words table say about
// the detector's limits, checked against the code: a false claim is a bug.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RadioDetector, findTuning } from './detector';
import { KEEP_ENDED, SAME_HZ } from './join';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');

describe('Radio wording', () => {
  const channels = (new RadioDetector(48000) as unknown as { maxChannels: number }).maxChannels;

  it('says how many signals are read at the same time', () => {
    expect(channels).toBe(8);
    expect(read('src/views/Radio.svelte')).toContain(`BeepBeep reads up to ${channels} signals at the same time.`);
    expect(read('src/views/Guide.svelte')).toContain(`It reads up to ${channels} signals at the same time.`);
    expect(read('README.md')).toContain(`up to ${channels} signals at the same time`);
    expect(read('README.md')).toContain(`At most ${channels} channels run at once.`);
  });

  it('says how close two stations can be before they are read as one signal', () => {
    expect(findTuning.mergeHz).toBe(25);
    expect(SAME_HZ).toBe(findTuning.mergeHz);
    expect(read('src/views/Radio.svelte')).toContain(`BeepBeep treats signals less than ${findTuning.mergeHz} Hz apart as one signal.`);
    expect(read('AGENTS.md')).toContain(`Two stations less than ${findTuning.mergeHz} Hz apart are one signal.`);
    expect(read('README.md')).toContain(`Tones closer than ${findTuning.mergeHz} Hz share a channel.`);
  });

  it('says how many signals that stopped stay listed', () => {
    expect(read('README.md')).toContain(`the ${KEEP_ENDED} most recently heard stay listed until Clear`);
  });
});
