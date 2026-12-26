<script lang="ts">
  // Spot the new character: one of the lesson's new characters plays alone
  // three times, unnamed, then mixed in with others; tap each time it plays.
  // Its name is revealed once the taps land reliably.
  import { onDestroy } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Button from '../../ui/Button.svelte';
  import TokenText from '../../ui/TokenText.svelte';
  import { engine } from '../../lib/audio/engine';
  import { say } from '../../lib/audio/speech';
  import { settings } from '../../lib/state/settings.svelte';
  import { signal } from '../../lib/state/signal.svelte';
  import { currentLevel, playCw, receiveSpeeds, saveSession, wait } from '../../lib/train/session';
  import { mulberry32, pick, randomSeed, shuffle } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';

  const level = currentLevel();
  const targets = level.added;
  const rng = mulberry32(randomSeed());
  const practice = practiceClock(Date.now, 90_000);
  signal.receiving = true;

  let idx = $state(0);
  let stage = $state<'ready' | 'intro' | 'playing' | 'scored' | 'revealed' | 'done'>('ready');
  let hits = $state(0);
  let occurrences = $state(0);
  let extra = $state(0);
  /** Every attempt of the session, for both characters: what is saved, and shown at the end. */
  let all = $state({ hits: 0, of: 0, extra: 0 });
  let taps: number[] = [];
  let startTime = 0;
  /** Which of the three it is on, while it plays alone. */
  let example = $state(0);
  let rounds = 0;
  /** Bumped on each play and on leaving, so a stream still to come doesn't start. */
  let run = 0;
  /** Of the 20 sounds, how many are the new one, and how many of those to catch. */
  const TIMES = 7;
  const NEED = 6;
  /** Seconds after a sound ends in which a tap still counts for it. */
  const LATE = 1.2;
  const target = $derived(targets[idx]);

  function stream(t: string): string[] {
    const others = [...new Set([...level.known.filter((k) => k !== t)])];
    const pool = others.length ? others : ['E', 'T', 'M', 'I'];
    const seq: string[] = [];
    const n = 20;
    const want = TIMES;
    const slots = shuffle(rng, Array.from({ length: n }, (_, k) => k)).slice(0, want);
    for (let k = 0; k < n; k++) seq.push(slots.includes(k) ? t : pick(rng, pool));
    return seq;
  }

  async function play() {
    if (stage === 'intro' || stage === 'playing') return;
    const me = ++run;
    if (!rounds) practice.start();
    else practice.touch();
    const seq = stream(target);
    taps = [];
    void keepAwake(true);
    const sp = receiveSpeeds();
    // The one to catch, on its own first.
    stage = 'intro';
    for (example = 1; example <= 3; example++) {
      await (await playCw(target, { charWpm: sp.charWpm, effectiveWpm: sp.effectiveWpm, plain: true })).done;
      if (me !== run) return;
      await wait(example < 3 ? 700 : 1500);
      if (me !== run) return;
    }
    stage = 'playing';
    const pb = await playCw(seq.join(' '), { charWpm: sp.charWpm, effectiveWpm: sp.effectiveWpm, plain: true });
    startTime = pb.startTime;
    await pb.done;
    if (me !== run) return;
    // The last sound has as long to be caught as the others.
    await wait(LATE * 1000);
    if (me !== run) return;
    score(pb.schedule!.chars.filter((c) => c.token !== ' '));
  }

  function tap() {
    if (stage === 'playing') taps.push(engine.now - startTime);
  }

  function score(chars: { token: string; start: number; end: number }[]) {
    rounds++;
    const windows = chars.filter((c) => c.token === target).map((c) => ({ a: c.start, b: c.end + LATE, hit: false }));
    let falseTaps = 0;
    for (const t of taps) {
      const w = windows.find((x) => !x.hit && t >= x.a && t <= x.b);
      if (w) w.hit = true;
      else falseTaps++;
    }
    occurrences = windows.length;
    hits = windows.filter((w) => w.hit).length;
    extra = falseTaps;
    all = { hits: all.hits + hits, of: all.of + occurrences, extra: all.extra + falseTaps };
    if (hits >= NEED && falseTaps <= 2) {
      stage = 'revealed';
      void say(target);
    } else stage = 'scored';
  }

  function nextTarget() {
    if (idx < targets.length - 1) {
      idx++;
      stage = 'ready';
    } else finish();
  }

  /** Leaves the round without a score; Play starts it afresh. */
  function stop() {
    run++;
    engine.stopAll();
    void keepAwake(false);
    stage = 'ready';
  }

  function finish() {
    stage = 'done';
    void keepAwake(false);
    void saveSession({
      mode: 'familiarity',
      seconds: practice.seconds(),
      sending: false,
      items: rounds,
      accuracy: all.of ? all.hits / all.of : null,
      wpm: receiveSpeeds().charWpm,
      effectiveWpm: receiveSpeeds().effectiveWpm,
    });
  }

  onDestroy(() => {
    run++;
    signal.receiving = false;
    engine.stopAll();
    void keepAwake(false);
  });

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && (stage === 'intro' || stage === 'playing')) {
      e.preventDefault();
      stop();
      return;
    }
    // Space on the Tap button itself is a tap too.
    if (forControl(e) && !(e.target as HTMLElement).classList.contains('tap')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      // Held down, Space repeats: that is still one tap.
      if (!e.repeat) tap();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!targets.length) return;
      if (stage === 'ready' || stage === 'scored') void play();
      else if (stage === 'revealed') nextTarget();
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<DrillFrame title="Spot the new character" eyebrow={targets.length ? `${level.name} · new character ${idx + 1} of ${targets.length}` : level.name} running={stage !== 'ready' && stage !== 'done'} setup={stage === 'ready' && targets.length > 0}>
  {#if !targets.length}
    <p class="lead">{level.name} doesn't add any new characters, so there is nothing to spot here.</p>
  {:else if stage === 'ready'}
    <p class="lead">Listen to the same sound 3 times. Then tap whenever you hear it among the other sounds.</p>
    <p class="muted lead">It is one of your lesson's new characters, and it plays {TIMES} times. Catch at least {NEED} of them and make no more than 2 extra taps to see its name.</p>
  {:else if stage === 'intro' || stage === 'playing'}
    <Display label="Receiving" tone="rx" live>
      <p class="big">{stage === 'intro' ? 'Listen for this sound.' : 'Tap whenever you hear it.'}</p>
      <p class="muted">{stage === 'intro' ? `Playing ${Math.min(example, 3)} of 3` : 'Other characters are playing too.'}</p>
    </Display>
    <button type="button" class="tap" aria-disabled={stage === 'intro'} onpointerdown={tap}>Tap<span class="muted">{stage === 'intro' ? 'Listen first' : 'Space'}</span></button>
  {:else if stage === 'scored'}
    <p class="big">You caught {hits} of {occurrences}{extra ? `, with ${extra} extra ${extra === 1 ? 'tap' : 'taps'}` : ''}.</p>
    <p class="muted">Catch at least {NEED} of the {occurrences} sounds, with no more than 2 extra taps, to learn its name. Press Again to hear the sound on its own first.</p>
  {:else if stage === 'revealed'}
    <Display label="It was" tone="ok">
      <TokenText tokens={[{ t: target }]} size="display" />
      <p class="muted">You caught {hits} of {occurrences}.</p>
    </Display>
  {:else}
    <p class="big">You spotted {targets.length === 1 ? 'the new character' : `all ${targets.length} new characters`}.</p>
    <p>You caught {all.hits} of {all.of} sounds.{all.extra ? ` You tapped ${all.extra} extra ${all.extra === 1 ? 'time' : 'times'}.` : ''}</p>
  {/if}

  {#snippet footer()}
    {#if !targets.length}
      <Button kind="primary" href="#/practice">Back to Practice</Button>
    {:else if stage === 'ready'}
      <Button kind="primary" onclick={play} hint="Enter">Play</Button>
    {:else if stage === 'intro' || stage === 'playing'}
      <Button onclick={stop} hint="Esc">Stop</Button>
    {:else if stage === 'scored'}
      <Button kind="primary" onclick={play} hint="Enter">Again</Button>
    {:else if stage === 'revealed'}
      <Button kind="primary" onclick={nextTarget} hint="Enter">{idx < targets.length - 1 ? 'Next character' : 'Finish'}</Button>
      {#if settings.voice !== 'off'}<Button onclick={() => say(target)}>Say it again</Button>{/if}
      <Button onclick={() => (engine.stopAll(), void playCw(target, { charWpm: receiveSpeeds().charWpm, effectiveWpm: receiveSpeeds().effectiveWpm, plain: true }))}>Hear the Morse again</Button>
    {:else if stage === 'done'}
      <Button kind="primary" href="#/practice/copy">Copy drill</Button>
      <Button href="#/practice/ttr">Time to recognise (TTR)</Button>
    {/if}
  {/snippet}
</DrillFrame>

<style>
  .lead {
    max-width: var(--reading);
  }

  .tap {
    width: 100%;
    min-height: 260px;
    border: 1.5px solid var(--muted);
    background: var(--surface);
    border-radius: var(--radius);
    font-size: var(--size-xl);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--s-1);
    touch-action: manipulation;
  }

  .tap[aria-disabled='true'] {
    border-style: dashed;
    color: var(--muted);
    cursor: default;
  }

  .tap span {
    font-size: var(--size-s);
  }

  .tap:hover {
    border-color: var(--ink);
  }

  .tap:active {
    background: var(--surface-2);
  }

  .big {
    font-size: var(--size-big);
    line-height: 1.25;
    font-weight: var(--weight-strong);
  }
</style>
