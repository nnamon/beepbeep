<script lang="ts">
  // Tell two apart: only two characters play, in random order, and you press
  // the one you heard. After a miss both play one after the other. In LICW
  // strict mode the answers show at the end.
  import { onDestroy, onMount } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import RoundEnd from '../../ui/RoundEnd.svelte';
  import Icon from '../../ui/Icon.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import Select from '../../ui/Select.svelte';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import RhythmView from '../../ui/RhythmView.svelte';
  import { follow, played, sounding } from '../../lib/audio/sounding.svelte';
  import { engine } from '../../lib/audio/engine';
  import { confusions } from '../../lib/state/db';
  import { route } from '../../lib/state/router.svelte';
  import { strict } from '../../lib/state/settings.svelte';
  import { signal } from '../../lib/state/signal.svelte';
  import { answer, currentLevel, playCw, receiveSpeeds, saveSession, stats, wait } from '../../lib/train/session';
  import { mixedPairs, pairChoices } from '../../lib/train/pairs';
  import type { ItemStat } from '../../lib/train/srs';
  import { buildSchedule } from '../../lib/morse/schedule';
  import { displayToken, isProsign, prosignKey } from '../../lib/morse/code';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';
  import { onDetour } from '../../lib/state/today.svelte';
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
    // A pair from the link, or already chosen while this was loading, stays chosen.
    const keep = linked ?? (chosen === idOf(first[0]) ? null : pair);
    choices = keep ? [keep, ...mine.filter((p) => !(p.includes(keep[0]) && p.includes(keep[1])))].slice(0, 6) : mine;
    if (!keep) chosen = idOf(choices[0]);
  });

  onMount(() => onDetour(() => void start()));

  /** Any two characters of the lesson, chosen by name. */
  function choosePair(a: string, b: string) {
    const same = choices.find((p) => p.includes(a) && p.includes(b));
    if (!same) choices = [[a, b], ...choices].slice(0, 6) as [string, string][];
    chosen = idOf(same ?? [a, b]);
  }

  let stage = $state<'ready' | 'playing' | 'missed' | 'done'>('ready');
  let n = $state(0);
  let item = $state('');
  let right = $state(false);
  let log = $state<{ want: string; got: string; ms: number }[]>([]);
  let map = new Map<string, ItemStat>();
  let endPerf = 0;
  /** The sound has started: the pads take an answer. */
  let open = $state(false);
  /** Your answer is in; it is checked after the last tone. */
  let early = $state(false);
  const practice = practiceClock();
  let sameRun = 0;
  /** Bumped for each press before the last tone, and on Replay: only the newest press counts. */
  let held = 0;
  /** Bumped for each question and on leaving: anything still waiting from before stops. */
  let turn = 0;
  /** Bumped for each press of a pad after a miss, so only the newest plays on. */
  let hearing = 0;

  async function start() {
    if (stage === 'playing' || stage === 'missed') return;
    const me = ++turn;
    practice.start();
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
    open = false;
    early = false;
    stage = 'playing';
    n++;
    await wait(250);
    if (me === turn) await play();
  }

  async function play() {
    held++;
    early = false;
    engine.stopAll();
    endPerf = Infinity;
    const pb = await playCw(item, { asks: true });
    endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
    open = true;
  }

  async function choose(got: string) {
    // Not before this one has started to play, and only once for each.
    if (stage !== 'playing' || right || !endPerf || !Number.isFinite(endPerf)) return;
    const me = turn;
    const ms = Math.max(1, performance.now() - endPerf);
    // Pressed while it was still sounding: the answer shows after the last tone. Replay takes the press back.
    if (performance.now() < endPerf) {
      const mine = ++held;
      early = true;
      await wait(endPerf - performance.now());
      if (me !== turn || mine !== held || right || stage !== 'playing') return;
      early = false;
    }
    log.push({ want: item, got, ms });
    practice.touch();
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
    await hear(item, got);
  }

  /** After a miss: one of the two again, or one after the other, as often as you like. */
  async function hear(...both: string[]) {
    const me = turn;
    const mine = ++hearing;
    engine.stopAll();
    for (const [k, t] of both.entries()) {
      if (k) await wait(300);
      if (me !== turn || mine !== hearing) return;
      await follow(`pair ${t}`, await playCw(t, { plain: true })).done;
    }
  }

  function finish() {
    turn++;
    engine.stopAll();
    stage = 'done';
    void keepAwake(false);
    if (!log.length) return;
    void saveSession({
      mode: 'pair',
      seconds: practice.seconds(),
      partial: log.length < ROUND,
      chars: [...pair],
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

  /** Both drawn to one scale, so their lengths compare. */
  const span = $derived(Math.max(...rows.map((r) => r.marks[r.marks.length - 1].end - r.marks[0].start)));

  function onKey(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && (stage === 'playing' || stage === 'missed')) {
      e.preventDefault();
      finish();
      return;
    }
    if (e.key === 'Enter') {
      // With a result on screen, Enter presses its first button.
      if (forControl(e) || (stage === 'done' && log.length)) return;
      e.preventDefault();
      if (stage === 'ready' || stage === 'done') void start();
      else if (stage === 'missed') void next();
      return;
    }
    if (stage !== 'playing' || forControl(e)) return;
    const typed = pair.find((t) => t === e.key.toUpperCase() || t === prosignKey(e.key));
    const side = e.key === 'ArrowLeft' ? pair[0] : e.key === 'ArrowRight' ? pair[1] : undefined;
    if (typed ?? side) {
      e.preventDefault();
      void choose((typed ?? side)!);
    }
  }
</script>

<svelte:window onkeydown={onKey} />

{#snippet speed()}<div class="speed"><h2>Speed</h2><SpeedSteps overall={false} /></div>{/snippet}

<DrillFrame title="Tell two apart" eyebrow={level.name} count={stage === 'playing' || stage === 'missed' ? `${n} / ${ROUND}` : ''}
  running={stage === 'playing' || stage === 'missed'}
  answers={stage !== 'ready' ? log.map((l) => (strict() && stage !== 'done' ? 'in' : l.want === l.got ? 'ok' : 'miss')) : undefined}
  total={ROUND}
  waiting={stage === 'playing' && !right}
  review={stage === 'missed'}
  side={stage === 'ready' ? speed : undefined}
  sideFirst
  setup={stage === 'ready'}
  dock={stage === 'playing' || stage === 'missed'}
  leave={upright.current && (stage === 'playing' || stage === 'missed') ? { label: 'Stop', onclick: finish } : undefined}
>
  {#if stage === 'ready'}
    <p class="lead">
      Choose which of the 2 characters played, for {ROUND} prompts.
      {strict() ? 'Your score appears at the end.' : 'After a miss, both play back to back.'}
    </p>
    {#if level.known.length > 2}
      <div class="any">
        <Select label="First character" value={pair[0]} options={level.known.filter((c) => c !== pair[1]).map((c) => ({ value: c, label: displayToken(c) }))} onchange={(v) => choosePair(v, pair[1])} />
        <Select label="Second character" value={pair[1]} options={level.known.filter((c) => c !== pair[0]).map((c) => ({ value: c, label: displayToken(c) }))} onchange={(v) => choosePair(pair[0], v)} />
      </div>
    {/if}
    {#if choices.length > 1}<Segmented label="Characters" bind:value={chosen} options={choices.map((p) => ({ value: idOf(p), label: `${displayToken(p[0])} and ${displayToken(p[1])}` }))} />{/if}
    <div class="pads preview">
      {#each pair as t, k (t)}
        <button type="button" class="pad mono" onclick={() => hear(t)} aria-label="Hear {displayToken(t)}"
          ><span class:prosign={isProsign(t)}>{displayToken(t)}</span>
          {#if !strict()}<span class="bars"><RhythmView rows={[{ label: '', marks: rows[k].marks, tone: 'rx', played: played(`pair ${t}`) }]} labelWidth={0} fixedSpan={span} center /></span>{/if}</button
        >
      {/each}
    </div>
    <p class="muted">Press either one to hear it before you start.</p>
  {:else if stage === 'done'}
    {#if log.length}
      <RoundEnd
        items={[
          { label: 'Right', value: `${total} of ${log.length}`, tone: total / log.length >= 0.9 ? 'ok' : '' },
          ...pair.map((t) => ({ label: displayToken(t), value: of(t).n ? `${of(t).right} of ${of(t).n}` : 'not played' })),
        ]}
        partial={log.length < ROUND}
        again={{ label: 'Another round', onclick: () => void start() }}
        more={[{ label: 'Choose another pair', onclick: () => (stage = 'ready') }]}
      />
    {:else}
      <p>You stopped before answering, so nothing was saved.</p>
    {/if}
  {:else}
    <p class="says" role="status">
      {#if stage === 'missed'}It was {displayToken(item)}. You pressed {displayToken(log[log.length - 1].got)}.{:else if right && !strict()}Right{:else if early}Answer entered{:else}Choose the character you heard.{/if}
    </p>
    <div class="pads" role="group" aria-label="Answers">
      {#each pair as t, k (t)}
        <button
          type="button"
          class="pad mono"
          class:sounds={stage === 'missed' && sounding.id === `pair ${t}`}
          class:waits={stage === 'playing' && !open}
          aria-disabled={(stage === 'playing' && !open) || undefined}
          class:it={(stage === 'missed' || (right && !strict())) && t === item}
          class:not={stage === 'missed' && t !== item}
          aria-label={stage === 'missed' ? `Hear ${displayToken(t)} again` : undefined}
          onclick={() => (stage === 'missed' ? hear(t) : choose(t))}
          ><span class:prosign={isProsign(t)}>{displayToken(t)}</span>{#if stage === 'missed'}<span class="bars"
              ><RhythmView rows={[{ label: '', marks: rows[k].marks, tone: t === item ? 'ok' : 'miss', played: played(`pair ${t}`) }]} labelWidth={0} fixedSpan={span} center /></span
            ><span class="again" aria-hidden="true"><Icon name="play" size={14} /> Hear it</span>{:else}<span class="key" aria-hidden="true">{k ? '→' : '←'}</span>{/if}</button
        >
      {/each}
    </div>
  {/if}

  {#snippet footer()}
    {#if stage === 'ready'}
      <Button kind="primary" onclick={start} hint="Enter">Start</Button>
    {:else if stage === 'done'}
      {#if !log.length}<Button kind="primary" onclick={start} hint="Enter">Start again</Button><Button onclick={() => (stage = 'ready')}>Choose another pair</Button>{/if}
    {:else}
      {#if stage === 'missed'}<Button kind="primary" onclick={next} hint="Enter">Next</Button><Button onclick={() => hear(item, log[log.length - 1].got)}>Play both</Button>{:else}<Button onclick={play}>Replay</Button>{/if}
      {#if !upright.current}<Button kind="quiet" onclick={finish} hint="Esc">Stop</Button>{/if}
    {/if}
  {/snippet}
</DrillFrame>

<style>
  .speed {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .speed h2 {
    font-size: var(--size-m);
  }

  .again {
    display: inline-flex;
    align-items: center;
    gap: var(--s-half);
    color: var(--muted);
    font-family: var(--font-ui);
    font-size: var(--size-s);
    font-weight: var(--weight-regular);
  }

  .lead {
    max-width: var(--reading);
  }

  .any {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 160px));
    gap: var(--s-2);
  }

  .says {
    min-height: 1.35em;
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
    text-align: center;
  }

  .pads {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--s-2);
  }

  .pad {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--s-2);
    min-width: 0;
    min-height: 240px;
    padding: var(--s-2);
    border: 1.5px solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    font-size: var(--size-display);
    font-weight: var(--weight-strong);
    line-height: 1.1;
    touch-action: manipulation;
  }

  .preview .pad {
    min-height: 168px;
    border-color: var(--line);
  }

  .pad:hover {
    border-color: var(--ink);
  }

  /* Pressed: it answers at once, before the result is known. */
  .pad:active {
    border-color: var(--ink);
    background: var(--surface-2);
  }

  /* Before the first tone an answer would be a guess, so the pads don't take one yet. */
  .pad.waits {
    border-color: var(--line);
    color: var(--muted);
  }

  /* After a miss: the one you are hearing now. */
  .pad.sounds {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .pad.it {
    border-color: var(--ok);
    background: var(--ok-soft);
  }

  .pad.not {
    border-color: var(--fault);
    background: var(--fault-soft);
  }

  .bars {
    width: min(100%, 200px);
  }

  .key {
    color: var(--muted);
    font-size: var(--size-l);
  }

  @media (pointer: coarse) {
    .key {
      display: none;
    }
  }

  @media (max-width: 600px) {
    .pads {
      gap: var(--s-1);
    }

    .pad {
      min-height: 200px;
    }

    .preview .pad {
      min-height: 128px;
    }
  }

  @media (orientation: landscape) and (max-height: 500px) {
    .pad,
    .preview .pad {
      min-height: 96px;
    }
  }
</style>
