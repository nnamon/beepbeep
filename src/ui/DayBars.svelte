<script lang="ts">
  // Minutes practised on each day, sending on top of copying. The figures are
  // in the table too, and the arrow keys step through the days.
  import type { DayMinutes } from '../lib/train/daily';

  let { days, title, goal = 0 }: { days: DayMinutes[]; title: string; /** The session length set in Settings: a line across the chart. */ goal?: number } = $props();

  let table = $state(false);
  let active = $state<number | null>(null);
  let width = $state(0);
  const W = $derived(Math.max(240, width || 600));
  const H = 150;
  const L = 36;
  const B = 24;
  const T = 8;
  const total = (d: DayMinutes) => d.receive + d.send;
  const top = $derived.by(() => {
    const most = Math.max(10, goal, ...days.map(total));
    const step = [5, 10, 15, 30, 60, 120, 240].find((s) => most / s <= 4) ?? 480;
    return { step, hi: Math.ceil(most / step) * step };
  });
  const ticks = $derived(Array.from({ length: top.hi / top.step + 1 }, (_, i) => i * top.step));
  const slot = $derived((W - L) / days.length);
  const y = (m: number) => T + (1 - m / top.hi) * (H - T - B);
  const date = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const says = (d: DayMinutes) => `${date(d.t)}: ${Math.round(d.receive)} min copying, ${Math.round(d.send)} min sending`;
  const shown = $derived(days[active ?? days.length - 1]);

  function key(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const at = active ?? days.length - 1;
    active = Math.min(days.length - 1, Math.max(0, at + (e.key === 'ArrowRight' ? 1 : -1)));
  }
</script>

<figure>
  <figcaption>
    <span class="title">{title}</span>
    <button type="button" class="tbtn" onclick={() => (table = !table)}>{table ? 'Chart' : 'Table'}</button>
  </figcaption>
  {#if table}
    <table>
      <thead><tr><th>Date</th><th>Copying, min</th><th>Sending, min</th></tr></thead>
      <tbody>
        {#each days.filter((d) => total(d) > 0).reverse() as d (d.t)}
          <tr><td>{date(d.t)}</td><td class="num">{Math.round(d.receive)}</td><td class="num">{Math.round(d.send)}</td></tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <div class="plot" bind:clientWidth={width}>
      <svg
        viewBox="0 0 {W} {H}"
        width={W}
        height={H}
        role="slider"
        aria-label="{title}. Arrow keys step through the days."
        aria-valuemin={0}
        aria-valuemax={days.length - 1}
        aria-valuenow={active ?? days.length - 1}
        aria-valuetext={says(shown)}
        tabindex="0"
        onkeydown={key}
        onpointermove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.floor((((e.clientX - r.left) / r.width) * W - L) / slot);
          active = i >= 0 && i < days.length ? i : null;
        }}
        onpointerleave={() => (active = null)}
        onblur={() => (active = null)}
      >
        {#each ticks as v (v)}
          <line x1={L} x2={W} y1={y(v)} y2={y(v)} class="grid" />
          <text x={L - 6} y={y(v) + 4} text-anchor="end" class="tick">{v}</text>
        {/each}
        {#each days as d, i (d.t)}
          {@const w = Math.max(3, Math.min(24, slot - 2))}
          {@const x = L + i * slot + (slot - w) / 2}
          {#if i === active}<rect x={L + i * slot} y={T} width={slot} height={H - T - B} class="hover" />{/if}
          {#if d.receive > 0}<rect {x} y={y(d.receive)} width={w} height={y(0) - y(d.receive)} class="receive" />{/if}
          {#if d.send > 0}<rect {x} y={y(total(d))} width={w} height={Math.max(1, y(d.receive) - y(total(d)) - (d.receive > 0 ? 2 : 0))} class="send" />{/if}
        {/each}
        {#if goal}<line x1={L} x2={W} y1={y(goal)} y2={y(goal)} class="goal" />{/if}
        <text x={L} y={H - 6} class="tick">{date(days[0].t)}</text>
        <text x={W} y={H - 6} text-anchor="end" class="tick">{date(days[days.length - 1].t)}</text>
      </svg>
    </div>
    <p class="key" aria-hidden="true">
      <span><span class="swatch receive-s"></span>Copying</span><span><span class="swatch send-s"></span>Sending</span>{#if goal}<span><span class="swatch goal-s"></span>Your session length, {goal} min</span>{/if}
      <span class="muted">{active === null ? '' : says(shown)}</span>
    </p>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  figcaption {
    display: flex;
    align-items: baseline;
    gap: var(--s-1);
  }

  .title {
    font-weight: var(--weight-strong);
  }

  .tbtn {
    margin-left: auto;
    border: 0;
    background: none;
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
    min-height: var(--target-min);
    min-width: var(--target-min);
  }

  .plot {
    width: 100%;
    min-width: 0;
  }

  svg {
    display: block;
    max-width: 100%;
    touch-action: pan-y;
  }

  .grid {
    stroke: var(--line);
    stroke-width: 1;
  }

  .tick {
    font-size: var(--size-s);
    fill: var(--muted);
    font-family: var(--font-mono);
  }

  .goal {
    stroke: var(--muted);
    stroke-width: 1;
    stroke-dasharray: 5 4;
  }

  .receive {
    fill: var(--rx);
  }

  .send {
    fill: var(--signal);
  }

  .hover {
    fill: var(--surface-2);
  }

  .key {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s-2);
    font-size: var(--size-s);
    min-height: 1.45em;
  }

  .swatch {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 1px;
  }

  .receive-s {
    background: var(--rx);
  }

  .send-s {
    background: var(--signal);
  }

  .goal-s {
    height: 0;
    border-top: 1px dashed var(--muted);
    vertical-align: middle;
  }

  table {
    border-collapse: collapse;
    font-size: var(--size-s);
    align-self: flex-start;
  }

  th,
  td {
    text-align: left;
    padding: 2px var(--s-3) 2px 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  th {
    color: var(--muted);
  }
</style>
