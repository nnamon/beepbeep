<script lang="ts">
  // The band as Radio hears it: the sound's spectrum, with a marker at the
  // pitch of each signal. Press a marker to follow that signal. The list beside
  // the text does the same for the keyboard and screen readers.
  import { onMount } from 'svelte';
  import { engine } from '../lib/audio/engine';
  import type { RadioSignal } from '../lib/radio/source';

  let {
    signals,
    idle = false,
    followed,
    quiet,
    onfollow,
    onchoose,
  }: {
    signals: RadioSignal[];
    /** Not listening yet: the empty band says what will show there. */
    idle?: boolean;
    followed: number | null;
    quiet: (s: RadioSignal) => boolean;
    onfollow: (id: number) => void;
    /** Two or more markers are too close together to press one: these were near the press. */
    onchoose: (ids: number[]) => void;
  } = $props();

  // Most Morse sits between 400 and 1100 Hz, so that part fills the width; it
  // widens to everything Radio reads when a signal is outside it.
  const wide = $derived(signals.some((s) => s.pitch < 320 || s.pitch > 1360));
  const LO = $derived(wide ? 200 : 300);
  const HI = $derived(wide ? 3000 : 1400);
  const TICKS = $derived(wide ? [500, 1000, 1500, 2000, 2500] : [400, 600, 800, 1000, 1200]);
  let canvas: HTMLCanvasElement;
  let width = $state(0);
  const pct = (hz: number) => ((hz - LO) / (HI - LO)) * 100;

  /** Follows the marker pressed, or asks which when others are too near it. */
  function press(e: MouseEvent) {
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left;
    const at = (s: RadioSignal) => (pct(s.pitch) / 100) * box.width;
    const hit = signals.filter((s) => Math.abs(at(s) - x) <= 24).sort((a, b) => Math.abs(at(a) - x) - Math.abs(at(b) - x));
    if (!hit.length) return;
    // A finger can't pick one of two markers less than a tap target apart.
    const close = signals.filter((s) => Math.abs(at(s) - at(hit[0])) < 44);
    if (close.length > 1) onchoose(close.map((s) => s.id));
    else onfollow(hit[0].id);
  }

  /** The signals with their pitch written beside them: the one you follow, then the strongest that have room for it. */
  const tagged = $derived.by(() => {
    const at = (s: RadioSignal) => (pct(s.pitch) / 100) * width;
    // Two rows: a pitch with no room beside its neighbour's goes on the row below.
    const rows: RadioSignal[][] = [[], []];
    const out = new Map<number, number>();
    for (const s of [...signals].sort((a, b) => Number(b.id === followed) - Number(a.id === followed) || b.snr - a.snr)) {
      const row = rows.findIndex((r) => r.every((o) => Math.abs(at(o) - at(s)) >= 56));
      if (row < 0) continue;
      rows[row].push(s);
      out.set(s.id, row);
    }
    return out;
  });

  onMount(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let busy = false;
    const timer = setInterval(
      async () => {
        if (busy || document.hidden) return;
        busy = true;
        const s = await engine.radioSpectrum().catch(() => ({ hz: [], db: [] }));
        busy = false;
        draw(s.hz, s.db);
      },
      still ? 500 : 80,
    );
    return () => clearInterval(timer);
  });

  function draw(hz: number[], db: number[]) {
    const ctx = canvas?.getContext('2d');
    if (!ctx || !width) return;
    const dpr = window.devicePixelRatio || 1;
    const H = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.scale(dpr, dpr);
    if (!hz.length) return;
    // The noise sits near the bottom; 45 dB above it reaches the top.
    const floor = [...db].sort((a, b) => a - b)[db.length >> 1] - 4;
    const css = getComputedStyle(canvas);
    ctx.beginPath();
    hz.forEach((f, i) => {
      const x = (pct(f) / 100) * width;
      const y = H - 1 - Math.max(0, Math.min(1, (db[i] - floor) / 45)) * (H - 6);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.strokeStyle = css.color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
</script>

<div class="scope" bind:clientWidth={width}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="plot" onclick={press}>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
    {#each signals as s (s.id)}
      <span class="mark" class:on={s.id === followed} class:quiet={quiet(s)} class:keying={s.keying} style:left="{pct(s.pitch)}%" aria-hidden="true"
        >{#if tagged.has(s.id)}<span class="tag num" class:left={pct(s.pitch) > 82} class:low={tagged.get(s.id) === 1}>{Math.round(s.pitch)}</span>{/if}</span
      >
    {/each}
    {#if idle}<p class="idle">Signals appear here while Radio is listening.</p>{/if}
  </div>
  <div class="ticks" aria-hidden="true">
    {#each TICKS as f, i (f)}<span class="num" style:left="{pct(f)}%">{f}{i === TICKS.length - 1 ? ' Hz' : ''}</span>{/each}
  </div>
</div>

<style>
  .scope {
    position: relative;
    overflow: hidden;
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--well);
  }

  .plot {
    position: relative;
    height: 72px;
    overflow: hidden;
    cursor: pointer;
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    color: var(--rx);
  }

  .mark {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--muted);
  }

  .mark::before {
    content: '';
    position: absolute;
    top: 0;
    left: -4px;
    width: 9px;
    height: 5px;
    background: var(--muted);
  }

  .mark.keying::before {
    background: var(--rx);
  }

  /* The signal you are reading: a brighter line with a taller flag. */
  .mark.on {
    width: 2px;
    background: var(--ink);
  }

  .mark.on::before {
    height: 12px;
  }

  .mark.on:not(.keying)::before {
    background: var(--ink);
  }

  /* The pitch, beside its line. */
  .tag {
    position: absolute;
    top: 0;
    left: 8px;
    padding: 0 3px;
    background: var(--well);
    color: var(--ink);
    font-size: var(--size-xs);
    line-height: 1.3;
  }

  .mark:not(.on) .tag {
    top: 6px;
    left: 5px;
    color: var(--muted);
  }

  .mark .tag.low {
    top: 26px;
  }

  .mark:not(.on) .tag.left {
    right: 5px;
    left: auto;
  }

  .idle {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    margin: 0;
    color: var(--muted);
    font-size: var(--size-s);
    text-align: center;
  }

  .tag.left {
    right: 8px;
    left: auto;
  }

  .mark.quiet {
    opacity: 0.4;
  }

  .ticks {
    position: relative;
    height: 20px;
    border-top: var(--hairline) solid var(--line);
    font-size: var(--size-xs);
    color: var(--muted);
  }

  .ticks span {
    position: absolute;
    transform: translateX(-50%);
    white-space: nowrap;
  }

  @media (max-width: 760px) and (min-height: 501px) {
    .plot {
      height: 60px;
    }

    .ticks {
      height: 15px;
      line-height: 15px;
    }
  }

  @media (orientation: landscape) and (max-height: 500px) {
    .plot {
      height: 32px;
    }

    .ticks,
    .tag.low {
      display: none;
    }
  }
</style>
