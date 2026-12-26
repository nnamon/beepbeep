// How long a round of practice took: from Start to its last answer. Time spent
// reading the screen before Start is not practice, and nor is a phone left on a
// question: each wait counts for a minute at most.

const LONGEST_WAIT = 60_000;

export interface PracticeClock {
  /** A new round, from nothing. */
  start(): void;
  /** Something happened: an answer, a new question. */
  touch(): void;
  /** Stands still until the next touch or start. */
  pause(): void;
  /** Seconds practised, to now. */
  seconds(): number;
}

export function practiceClock(now: () => number = Date.now, longest = LONGEST_WAIT): PracticeClock {
  let sum = 0;
  let last: number | null = null;
  const add = () => {
    const t = now();
    if (last !== null) sum += Math.max(0, Math.min(longest, t - last));
    last = t;
  };
  return {
    start() {
      sum = 0;
      last = now();
    },
    touch: add,
    pause() {
      add();
      last = null;
    },
    seconds() {
      if (last !== null) add();
      return Math.round(sum / 1000);
    },
  };
}
