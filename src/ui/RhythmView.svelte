<script lang="ts" module>
  export interface RhythmRow {
    label: string;
    marks: { start: number; end: number }[];
    /** The characters they spell, on the same clock: written above their bars. */
    chars?: { token: string; start: number; end: number }[];
    style?: 'filled' | 'outline';
    note?: string;
    /** How many of the marks have sounded so far while it plays: drawn in the receiving colour. */
    lit?: number;
    /** While it plays again: how many of the marks have sounded. Those are underlined. */
    played?: number;
    /** Marks from one time to another that belong to a character missed, drawn in the colour for a miss. */
    missed?: { start: number; end: number }[];
    /** Whose it is: received or yours, right or missed. */
    tone?: 'rx' | 'tx' | 'ok' | 'miss';
  }
</script>

<script lang="ts">
  import { displayToken, isProsign } from '../lib/morse/code';

  // Morse drawn to scale: each mark is a bar as long as it lasted. Rows share
  // one time scale so "yours" and "standard" line up. Labels are real text, so
  // they stay legible at any width; only the bars stretch.
  let {
    rows,
    height = 12,
    labelWidth = 72,
    fixedSpan,
    unit = 0,
    center = false,
  }: {
    rows: RhythmRow[];
    height?: number;
    labelWidth?: number;
    fixedSpan?: number;
    /** Seconds in a dit. Given, a dit is drawn at most 14 px wide, so a short rhythm is not stretched out of shape. */
    unit?: number;
    /** Each row in the middle of its space, for one drawn under something centred. */
    center?: boolean;
  } = $props();

  const span = $derived(
    fixedSpan ??
      // Never so close up that one dah fills the row: a lone T is still drawn as a dah.
      Math.max(0.05, ...rows.flatMap((r) => (r.marks.length ? [r.marks[r.marks.length - 1].end - r.marks[0].start, ...(unit > 0 ? [] : r.marks.map((m) => (m.end - m.start) * 5))] : [0]))),
  );
  const most = $derived(unit > 0 ? `${Math.max(14, Math.round((span / unit) * 14))}px` : undefined);
  const W = 1000;
  const inset = (r: RhythmRow) => (center && r.marks.length ? (span - (r.marks[r.marks.length - 1].end - r.marks[0].start)) / 2 : 0);
  const x = (r: RhythmRow, t: number) => ((t - (r.marks[0]?.start ?? 0) + inset(r)) / span) * W;
  const desc = $derived(rows.map((r) => `${r.label || 'rhythm'}: ${r.marks.length} dits and dahs${r.note ? `, ${r.note}` : ''}`).join('; '));
  const hasNotes = $derived(rows.some((r) => r.note));
</script>

<div class="rhythm" role="img" aria-label="Rhythm drawn to scale. {desc}" style:--lw="{labelWidth}px">
  {#each rows as r, i (i)}
    {#if r.chars?.length}
      <div class="row" class:notes={hasNotes} class:bare={labelWidth === 0}>
        {#if labelWidth > 0}<span></span>{/if}
        <span class="over mono" style:max-width={most} aria-hidden="true"
          >{#each r.chars as c, k (k)}{#if c.token !== ' '}<span class:prosign={isProsign(c.token)} class:off={r.missed?.some((m) => m.start === c.start)} style:left="{x(r, (c.start + c.end) / 2) / 10}%">{displayToken(c.token)}</span>{/if}{/each}</span
        >
      </div>
    {/if}
    <div class="row" class:notes={hasNotes} class:bare={labelWidth === 0}>
      {#if labelWidth > 0}<span class="label">{r.label}</span>{/if}
      <svg viewBox="0 0 {W} {height}" preserveAspectRatio="none" style:height="{height}px" style:max-width={most} aria-hidden="true">
        {#each r.marks as m, j (j)}
          <rect
            x={x(r, m.start)}
            y={r.style === 'outline' ? 0.5 : 0}
            width={Math.max(2, x(r, m.end) - x(r, m.start))}
            height={r.style === 'outline' ? height - 1 : height}
            class="{r.style === 'outline' ? 'outline' : 'filled'} {j < (r.lit ?? 0) ? 'rx' : r.missed?.some((c) => m.start >= c.start && m.end <= c.end) ? 'miss' : (r.tone ?? '')}"
            vector-effect="non-scaling-stroke"
          />
          {#if r.played !== undefined && j < r.played}<rect class="sounded" x={x(r, m.start)} y={height - 4} width={Math.max(2, x(r, m.end) - x(r, m.start))} height="4" />{/if}
        {/each}
      </svg>
      {#if hasNotes}<span class="note">{r.note ?? ''}</span>{/if}
    </div>
  {/each}
</div>

<style>
  .rhythm {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    width: 100%;
  }

  .row {
    display: grid;
    grid-template-columns: var(--lw) minmax(0, 1fr);
    align-items: center;
    gap: var(--s-1);
  }

  .row.notes {
    grid-template-columns: var(--lw) minmax(0, 1fr) auto;
  }

  .row.bare {
    grid-template-columns: minmax(0, 1fr);
  }

  .row.bare.notes {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .label,
  .note {
    font-size: var(--size-s);
    color: var(--muted);
    white-space: nowrap;
  }

  /* Each character over the middle of its bars. */
  .over {
    position: relative;
    display: block;
    height: 1.3em;
    color: var(--muted);
    font-size: var(--size-s);
    line-height: 1.3;
  }

  .over > span {
    position: absolute;
    transform: translateX(-50%);
  }

  .over > .off {
    color: var(--fault);
    font-weight: var(--weight-strong);
    text-decoration: underline;
  }

  svg {
    width: 100%;
    display: block;
    overflow: hidden;
  }

  .filled {
    fill: var(--ink);
  }

  .filled.rx {
    fill: var(--rx);
  }

  .filled.tx {
    fill: var(--signal);
  }

  .filled.ok {
    fill: var(--ok);
  }

  .filled.miss {
    fill: var(--fault);
  }

  /* As each one sounds: a band along its foot. The bars themselves keep their full contrast. */
  .sounded {
    fill: var(--ink);
  }

  .outline {
    fill: none;
    stroke: var(--muted);
    stroke-width: 1;
  }
</style>
