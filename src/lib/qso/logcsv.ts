// The QSO log as a file a spreadsheet or another logging program opens.

import type { QsoRecord } from '../state/db';

/** Always quoted: names and places may hold commas. A cell that starts like a formula gets a leading space, so a spreadsheet reads it as text. */
const cell = (v: string | number) => {
  const s = String(v ?? '');
  return `"${(/^[=+\-@]/.test(s) ? ` ${s}` : s).replaceAll('"', '""')}"`;
};

export function logCsv(log: readonly QsoRecord[], formatName: (id: string) => string): string {
  const head = ['Date (UTC)', 'Time (UTC)', 'Format', 'Callsign', 'Name', 'Location', 'Region', 'Report sent', 'Report received', 'Seconds', 'You copied %', 'They copied %', 'Station wpm'];
  const rows = log.map((q) => {
    const at = new Date(q.at).toISOString();
    return [at.slice(0, 10), at.slice(11, 16), formatName(q.format), q.call, q.name, q.qth, q.state, q.rstSent, q.rstRcvd, q.seconds, Math.round(q.copyScore * 100), Math.round(q.sendScore * 100), q.wpm];
  });
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
