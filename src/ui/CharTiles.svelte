<script lang="ts">
  // A lesson's characters, a row for each: the character, its rhythm drawn to
  // one scale, and play. The bars light as they sound. LICW strict mode shows
  // no rhythm, only the character.
  import { onDestroy } from 'svelte';
  import Icon from './Icon.svelte';
  import RhythmView from './RhythmView.svelte';
  import TokenText from './TokenText.svelte';
  import { engine } from '../lib/audio/engine';
  import { displayToken, signName } from '../lib/morse/code';
  import { buildSchedule } from '../lib/morse/schedule';
  import { strict } from '../lib/state/settings.svelte';
  import { playCw } from '../lib/train/session';

  let { tokens }: { tokens: string[] } = $props();

  const marks = $derived(tokens.map((t) => buildSchedule(t, { charWpm: 20, leadIn: 0, tail: 0 }).marks));
  const long = (m: { start: number; end: number }[]) => m[m.length - 1].end - m[0].start;
  /** One scale for every lesson, as wide as a zero: an E is a dot in its place, not a bar the size of a T. */
  const FULL = long(buildSchedule('0', { charWpm: 20, leadIn: 0, tail: 0 }).marks);
  const span = $derived(Math.max(FULL, ...marks.map(long)));

  let playing = $state(-1);
  let lit = $state(0);
  let raf = 0;
  let turn = 0;

  async function play(i: number) {
    const me = ++turn;
    cancelAnimationFrame(raf);
    engine.stopAll();
    playing = i;
    lit = 0;
    const pb = await playCw(tokens[i], { plain: true });
    if (me !== turn) return;
    const m = pb.schedule?.marks ?? [];
    const tick = () => {
      if (me !== turn) return;
      const t = engine.now - pb.startTime;
      lit = m.filter((x) => x.start <= t).length;
      if (t > pb.duration) playing = -1;
      else raf = requestAnimationFrame(tick);
    };
    tick();
  }

  onDestroy(() => {
    turn++;
    cancelAnimationFrame(raf);
  });
</script>

<ul class="chars">
  {#each tokens as t, i (t)}
    <li>
      <button type="button" class:playing={playing === i} onclick={() => play(i)} aria-label="Play {displayToken(t)}{signName(t) ? `, ${signName(t)}` : ''}">
        <span class="glyph"><TokenText tokens={[{ t }]} size="xl" /></span>
        <span class="bars"
          >{#if signName(t)}<span class="sign muted">{signName(t)}</span>{/if}{#if !strict()}<RhythmView rows={[{ label: '', marks: marks[i], lit: playing === i ? lit : 0 }]} labelWidth={0} height={12} fixedSpan={span} />{/if}</span
        >
        <span class="icon"><Icon name="play" size={18} /></span>
      </button>
    </li>
  {/each}
</ul>

<style>
  .chars {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow: hidden;
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
  }

  li + li {
    border-top: var(--hairline) solid var(--line);
  }

  button {
    display: grid;
    grid-template-columns: minmax(1.4em, auto) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--s-2);
    width: 100%;
    min-height: 60px;
    padding: 0 var(--s-2);
    border: 0;
    background: none;
    text-align: left;
  }

  button:hover {
    background: var(--surface-2);
  }

  button:focus-visible {
    outline-offset: -2px;
  }

  .glyph {
    min-width: 56px;
    font-weight: var(--weight-strong);
  }

  .sign {
    display: block;
    margin-bottom: var(--s-half);
    font-size: var(--size-s);
    line-height: 1.3;
  }

  .bars {
    max-width: 260px;
  }

  .icon {
    display: inline-flex;
    color: var(--muted);
  }

  .playing .icon {
    color: var(--rx);
  }
</style>
