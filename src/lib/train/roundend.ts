// What to do after a round: one thing to press, chosen here, so every drill
// ends the same way and the first button is the one that makes sense.

export type Move =
  /** This step of Today has another round to go. */
  | 'todayRound'
  /** This step of Today is done, and another one is waiting. */
  | 'todayNext'
  /** Today is done. */
  | 'home'
  /** This round was for a mistake made in another drill: back to that drill. */
  | 'back'
  /** The score opened the next lesson. */
  | 'lesson'
  /** The same mistake more than once: the drill for it. */
  | 'fix'
  /** The round was ended early. */
  | 'full'
  | 'again';

export interface RoundFacts {
  /** The step of Today this round belongs to, or null outside Today. */
  step: { done: boolean; rounds: number } | null;
  /** A later step of Today is still to do. */
  next: boolean;
  /** Opened from another drill's result. */
  back: boolean;
  lesson: boolean;
  /** How many times the mistake worth practising was made; 0 for none. */
  slips: number;
  partial: boolean;
}

export function firstMove(f: RoundFacts): Move {
  if (f.step?.done) return f.next ? 'todayNext' : f.lesson ? 'lesson' : 'home';
  if (f.step && f.step.rounds > 1) return 'todayRound';
  if (f.back && !f.partial) return 'back';
  if (f.lesson) return 'lesson';
  if (f.slips > 1) return 'fix';
  return f.partial ? 'full' : 'again';
}
