<script lang="ts">
  // The band as Radio hears it: the sound's spectrum, with a marker at the
  // pitch of each signal. Press a marker to follow that signal. The list beside
  // the text does the same for the keyboard and screen readers.
  import { onMount } from 'svelte';
  import { engine } from '../lib/audio/engine';
  import type { RadioSignal } from '../lib/radio/source';

  let {
    signals,
    followed,
    quiet,
    onfollow,
  }: { signals: RadioSignal[]; followed: number | null; quiet: (s: RadioSignal) => boolean; onfollow: (id: number) => void } = $props();

  const LO = 200;
  const HI = 3000;
  let canvas: HTMLCanvasElement;
  let width = $state(0);
  const pct = (hz: number) => ((hz - LO) / (HI - LO)) * 100;

  /** The marker nearest the press, within a finger's width. */
  function press(e: MouseEvent) {
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left;
    let best: RadioSignal | null = null;
    let d = 24;
    for (const s of signals) {
      const away = Math.abs((pct(s.pitch) / 100) * box.width - x);
      if (away < d) [best, d] = [s, away];
    }
    if (best) onfollow(best.id);
  }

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
        >{#if s.id === followed}<span class="tag num" class:left={pct(s.pitch) > 82}>{Math.round(s.pitch)}</span>{/if}</span
      >
    {/each}
  </div>
  <div class="ticks" aria-hidden="true">
    {#each [500, 1000, 1500, 2000, 2500] as f (f)}<span class="num" style:left="{pct(f)}%">{f}{f === 2500 ? ' Hz' : ''}</span>{/each}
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

  /* The pitch you follow, beside its line. */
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
      height: var(--target-min);
    }

    /* The figures sit inside the plot, so the text below keeps its room. */
    .ticks {
      position: absolute;
      right: 0;
      bottom: 0;
      left: 0;
      height: 15px;
      border-top: 0;
      line-height: 15px;
      pointer-events: none;
    }
  }

  @media (orientation: landscape) and (max-height: 500px) {
    .scope {
      display: none;
    }
  }
</style>
