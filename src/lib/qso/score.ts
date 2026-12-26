// What a QSO on the simulator comes to: how much of your exchange the station
// copied, and how long is left before a pause ends your turn.

import type { Copied, Format, Operator } from './bot';

const HAS_NAME: Format[] = ['ragchew', 'licw', 'skcc', 'sst'];
const HAS_REGION: Format[] = ['skcc', 'sst', 'pota', 'sota'];
/** Formats where you send no signal report of your own, or needn't. */
const NO_REPORT: Format[] = ['sst', 'pileup'];

/** The share of your exchange the station copied, 0 to 1: every part it reports, each checked once. */
export function sendScore(format: Format, copied: Copied, you: Partial<Operator>): number {
  const checks: boolean[] = [];
  const same = (got: string | null, want: string) => (got ?? '').toUpperCase() === want.trim().toUpperCase();
  checks.push(you.call?.trim() ? same(copied.call, you.call) : !!copied.call);
  if (you.name?.trim() && HAS_NAME.includes(format)) checks.push(same(copied.name, you.name));
  if (you.state?.trim() && HAS_REGION.includes(format)) checks.push(same(copied.state, you.state));
  if (you.skcc?.trim() && format === 'skcc') checks.push(same(copied.skcc, you.skcc));
  // You choose the report and the number, so any the station read counts.
  if (!NO_REPORT.includes(format)) checks.push(!!copied.rst);
  if (format === 'contest') checks.push(!!copied.serial);
  return checks.filter(Boolean).length / checks.length;
}

/**
 * How much of the pause that ends your turn is left, 1 to 0, or null while you
 * may only be between words. It starts full when it appears.
 */
export function pauseLeft(quiet: number, limit: number): number | null {
  const grace = Math.min(700, limit / 2);
  return quiet > grace ? Math.max(0, 1 - (quiet - grace) / Math.max(1, limit - grace)) : null;
}
