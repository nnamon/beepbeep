<script lang="ts">
  // Tell two apart: only two characters play, in random order, and you press
  // the one you heard. After a miss both play one after the other. In LICW
  // strict mode the answers show at the end.
  import { onDestroy, onMount } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import RhythmView from '../../ui/RhythmView.svelte';
  import { engine } from '../../lib/audio/engine';
  import { confusions } from '../../lib/state/db';
  import { route } from '../../lib/state/router.svelte';
  import { strict } from '../../lib/state/settings.svelte';
  import { signal } from '../../lib/state/signal.svelte';
  import { answer, currentLevel, playCw, receiveSpeeds, saveSession, stats, wait } from '../../lib/train/session';
  import { mixedPairs, pairChoices } from '../../lib/train/pairs';
  import type { ItemStat } from '../../lib/train/srs';
  import { buildSchedule } from '../../lib/morse/schedule';
  import { displayToken, isProsign } from '../../lib/morse/code';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { decodePart } from '../../lib/util/path';

  const ROUND = 20;
  const rng = mulberry32(randomSeed());
  const level = currentLevel();
  const asked = [route.path[2], route.path[3]].map((p) => decodePart(p ?? ''));
  const linked = level.known.includes(asked[0]) && level.known.includes(asked[1]) && asked[0] !== asked[1] ? ([asked[0], asked[1]] as [string, string]) : null;
  signal.receiving = true;

  const idOf = (p: [string, string]) => p.join(' ');
  const first = linked ? [linked] : pairChoices([], level.known, level.added);
  let choices = $state.raw<[string, string][]>(first);
  let chosen = $state(idOf(first[0]));
  const pair = $derived(choices.find((p) => idOf(p) === chosen) ?? choices[0]);

  onMount(async () => {
    const mixed = mixedPairs(await confusions().catch(() => []), level.known);
    if (stage !== 'ready') return;
    const mine = pairChoices(mixed, level.known, level.added);
    choices = linked ? [linked, ...mine.filter((p) => !(p.includes(linked[0]) && p.includes(linked[1])))].slice(0, 6) : mine;
    if (!linked) chosen = idOf(choices[0]);
  });

  let stage = $state<'ready' | 'playing' | 'missed' | 'done'>('ready');
  let n = $state(0);
  let item = $state('');
  let right = $state(false);
  let log = $state<{ want: string; got: string; ms: number }[]>([]);
  let map = new Map<string, ItemStat>();
  let endPerf = 0;
  let startedAt = 0;
  let sameRun = 0;
  /** Bumped for each question and on leaving: anything still waiting from before stops. */
  let turn = 0;

  async function start() {
    if (stage === 'playing' || stage === 'missed') return;
    const me = ++turn;
    startedAt = Date.now();
    log = [];
    n = 0;
    stage = 'playing';
    item = '';
    map = await stats('rx:');
    if (me !== turn) return;
    void keepAwake(true);
    await next();
  }

  async function next() {
    const me = ++turn;
    engine.stopAll();
    if (n >= ROUND) return finish();
    // Random, but never the same one more than three times running.
    let i = rng() < 0.5 ? 0 : 1;
    if (sameRun >= 3 && pair[i] === item) i = 1 - i;
    sameRun = pair[i] === item ? sameRun + 1 : 1;
    item = pair[i];
    right = false;
    endPerf = 0;
    stage = 'playing';
    n++;
    await wait(250);
    if (me === turn) await play();
  }

  async function play() {
    engine.stopAll();
    endPerf = Infinity;
    const pb = await playCw(item);
    endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
  }

  async function choose(got: string) {
    // Not before this one has started to play, and only once for each.
    if (stage !== 'playing' || right || !endPerf || !Number.isFinite(endPerf)) return;
    const me = turn;
    const ms = Math.max(1, performance.now() - endPerf);
    log.push({ want: item, got, ms });
    const ok = got === item;
    if (ok) right = true;
    else if (!strict()) stage = 'missed';
    else right = true;
    await answer(map, `rx:${item}`, ok, ms, 1500, ok ? undefined : { want: item, got });
    if (me !== turn) return;
    if (ok || strict()) {
      await wait(350);
      if (me === turn) await next();
      return;
    }
    await (await playCw(item, { plain: true })).done;
    await wait(300);
    if (me !== turn) return;
    await playCw(got, { plain: true });
  }

  function finish() {
    turn++;
    engine.stopAll();
    stage = 'done';
    void keepAwake(false);
    if (!log.length) return;
    void saveSession({
      mode: 'pair',
      seconds: Math.round((Date.now() - startedAt) / 1000),
      sending: false,
      items: log.length,
      accuracy: log.filter((l) => l.want === l.got).length / log.length,
      wpm: receiveSpeeds().charWpm,
      effectiveWpm: receiveSpeeds().effectiveWpm,
    });
  }

  onDestroy(() => {
    turn++;
    signal.receiving = false;
    engine.stopAll();
    void keepAwake(false);
  });

  const total = $derived(log.filter((l) => l.want === l.got).length);
  const of = (t: string) => {
    const mine = log.filter((l) => l.want === t);
    return { n: mine.length, right: mine.filter((l) => l.got === t).length };
  };
  const rows = $derived(
    pair.map((t) => ({ label: displayToken(t), marks: buildSchedule(t, { charWpm: receiveSpeeds().charWpm, leadIn: 0, tail: 0 }).marks })),
  );

  function onKey(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && (stage === 'playing' || stage === 'missed')) {
      e.preventDefault();
      finish();
      return;
    }
    if (e.key === 'Enter') {
      if (forControl(e)) return;
      e.preventDefault();
      if (stage === 'ready' || stage === 'done') void start();
      else if (stage === 'missed') void next();
      return;
    }
    if (stage !== 'playing' || forControl(e)) return;
    const typed = pair.find((t) => t === e.key.toUpperCase());
    const side = e.key === 'ArrowLeft' ? pair[0] : e.key === 'ArrowRight' ? pair[1] : undefined;
    if (typed ?? side) {
      e.preventDefault();
      void choose((typed ?? side)!);
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<DrillFrame title="Tell two apart" eyebrow={level.name} count={stage === 'playing' || stage === 'missed' ? `${n} / ${ROUND}` : ''}>
  {#if stage === 'ready'}
    <p class="lead">
      Two characters play at random across {ROUND} prompts. Press whichever one you heard.
      {strict() ? 'Your score appears at the end.' : 'If you miss one, both play back to back so you can hear the difference.'}
    </p>
    <Segmented label="Characters" bind:value={chosen} options={choices.map((p) => ({ value: idOf(p), label: `${displayToken(p[0])} and ${displayToken(p[1])}` }))} />
    {#if !strict()}<div class="rhythm"><RhythmView {rows} labelWidth={32} /></div>{/if}
  {:else if stage === 'done'}
    {#if log.length}
      <p class="big">{total} of {log.length} right</p>
      <ul class="each">
        {#each pair as t (t)}
          {@const r = of(t)}
          <li><span class="mono ch" class:prosign={isProsign(t)}>{displayToken(t)}</span><span>{r.n ? `${r.right} of ${r.n} right` : 'not played'}</span></li>
        {/each}
      </ul>
    {:else}
      <p>You stopped before answering any prompt, so nothing was saved.</p>
    {/if}
  {:else}
    <p class="says" role="status">
      {#if stage === 'missed'}It was {displayToken(item)}. You pressed {displayToken(log[log.length - 1].got)}.{:else if right && !strict()}Right{:else}Which one did you hear?{/if}
    </p>
    <div class="pads" role="group" aria-label="Answers">
      {#each pair as t (t)}
        <button type="button" class="pad mono" class:it={(stage === 'missed' || (right && !strict())) && t === item} disabled={stage === 'missed'} onclick={() => choose(t)}
          ><span class:prosign={isProsign(t)}>{displayToken(t)}</span></button
        >
      {/each}
    </div>
    {#if stage === 'missed'}<div class="rhythm"><RhythmView {rows} labelWidth={32} /></div>{/if}
  {/if}

  {#snippet footer()}
    {#if stage === 'ready'}
      <Button kind="primary" onclick={start} hint="Enter">Start</Button>
    {:else if stage === 'done'}
      <Button kind="primary" onclick={start} hint="Enter">Another round</Button>
      <Button onclick={() => (stage = 'ready')}>Choose another pair</Button>
    {:else}
      {#if stage === 'missed'}<Button kind="primary" onclick={next} hint="Enter">Next</Button>{:else}<Button onclick={play}>Replay</Button>{/if}
      <Button kind="quiet" onclick={finish} hint="Esc">Stop</Button>
    {/if}
  {/snippet}
</DrillFrame>

<style>
  .lead {
    max-width: var(--reading);
  }

  .rhythm {
    max-width: 360px;
  }

  .big {
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
  }

  .says {
    min-height: 1.45em;
  }

  .pads {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--s-2);
    max-width: 560px;
  }

  .pad {
    min-height: 160px;
    border: 1.5px solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    font-size: var(--size-xl);
    font-weight: var(--weight-strong);
    touch-action: manipulation;
  }

  .pad:active:not(:disabled) {
    background: var(--surface-2);
  }

  .pad:disabled {
    cursor: default;
    color: var(--muted);
  }

  .pad.it {
    border-color: var(--signal);
    background: var(--signal-soft);
    color: var(--ink);
  }

  .each {
    list-style: none;
    margin: 0;
    padding: 0;
    max-width: 360px;
  }

  .each li {
    display: flex;
    align-items: baseline;
    gap: var(--s-3);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .ch {
    font-size: var(--size-l);
    min-width: 2ch;
  }

  @media (orientation: landscape) and (max-height: 500px) {
    .pad {
      min-height: 96px;
    }
  }
</style>
