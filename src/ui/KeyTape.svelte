<script lang="ts">
  // Paper tape of your own keying: each dit and dah is drawn as you key it and
  // moves left as time passes. With reduced motion it stays still and is
  // redrawn when a mark ends. Only ever your sending: what the app plays is
  // not drawn while you copy it, since that would give the answer away.
  import { onMount } from 'svelte';
  import { settings } from '../lib/state/settings.svelte';
  import { keyClock, type LiveDecoder } from '../lib/audio/live';

  let { live, seconds = 6 }: { live: () => LiveDecoder | null; seconds?: number } = $props();

  let canvas: HTMLCanvasElement;
  let width = $state(0);
  const H = 40;

  onMount(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let drawn = '';
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const d = live();
      const ctx = canvas?.getContext('2d');
      if (!ctx || !width) return;
      const marks = d?.marks ?? [];
      const open = d?.downSince ?? null;
      const last = marks[marks.length - 1];
      const now = still.matches ? (last?.end ?? 0) + 0.2 : keyClock();
      const css = getComputedStyle(canvas);
      const dpr = window.devicePixelRatio || 1;
      // Nothing moved: the last mark has left the tape, or motion is reduced and no mark ended.
      const key = `${width} ${dpr} ${css.color} ${marks.length} ${last?.end ?? ''} ${!still.matches && (open !== null || (last && now - last.end < seconds)) ? now : ''}`;
      if (key === drawn) return;
      drawn = key;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.scale(dpr, dpr);
      const x = (t: number) => width - ((now - t) / seconds) * width;
      ctx.fillStyle = css.borderTopColor;
      ctx.fillRect(0, H - 1, width, 1);
      // A ruler to key against: the ticks are one dah apart at your sending speed.
      const dah = 3.6 / settings.sendWpm;
      if (!still.matches) for (let s = Math.ceil((now - seconds) / dah) * dah; s <= now; s += dah) ctx.fillRect(x(s), H - 6, 1, 5);
      ctx.fillStyle = css.color;
      for (let i = marks.length - 1; i >= 0; i--) {
        const m = marks[i];
        if (m.end < now - seconds) break;
        ctx.fillRect(x(m.start), 10, Math.max(2, x(m.end) - x(m.start)), 14);
      }
      // Where the newest sound is written.
      if (!still.matches) ctx.fillRect(width - 1, 5, 1, 24);
      if (open !== null && !still.matches) ctx.fillRect(x(open), 10, Math.max(2, width - x(open)), 14);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });
</script>

<div class="tape" bind:clientWidth={width}><canvas bind:this={canvas} aria-hidden="true"></canvas></div>

<style>
  .tape {
    height: 40px;
    overflow: hidden;
  }

  canvas {
    display: block;
    width: 100%;
    height: 40px;
    color: var(--signal);
    border: 0 solid var(--line);
  }
</style>
