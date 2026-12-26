// Which rhythm drawing is playing, and how much of it has sounded, so the bars
// light in time with a replay. Only for what is already answered or your own
// sending: nothing is drawn while you copy. Off in LICW strict mode and with
// reduced motion.

import { engine, type Playback } from './engine';
import { strict } from '../state/settings.svelte';

export const sounding = $state({ id: '', n: 0 });

let turn = 0;

function clear() {
  turn++;
  sounding.id = '';
  sounding.n = 0;
}
engine.onStopAll(clear);

/** Lights the drawing called `id` as this playback sounds. */
export function follow(id: string, pb: Playback): Playback {
  clear();
  const marks = pb.schedule?.marks ?? [];
  if (!marks.length || strict() || matchMedia('(prefers-reduced-motion: reduce)').matches) return pb;
  const me = turn;
  sounding.id = id;
  const tick = () => {
    if (me !== turn) return;
    const t = engine.now - pb.startTime;
    if (t > marks[marks.length - 1].end + 0.15) return clear();
    const n = marks.filter((m) => m.start <= t).length;
    if (n !== sounding.n) sounding.n = n;
    requestAnimationFrame(tick);
  };
  tick();
  return pb;
}

/** For a RhythmView row: how many of its marks have sounded, or undefined while it is not playing. */
export const played = (id: string) => (sounding.id === id ? sounding.n : undefined);
