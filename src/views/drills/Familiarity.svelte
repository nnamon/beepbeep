<script lang="ts">
  // Spot the new character: one of the lesson's new characters plays alone
  // three times, unnamed, then mixed in with others; tap each time it plays.
  // Its name is revealed once the taps land reliably.
  import { onDestroy } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Button from '../../ui/Button.svelte';
  import RoundEnd from '../../ui/RoundEnd.svelte';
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
  let stage = $state<'ready' | 'intro' | 'playing' | 'tried' | 'scored' | 'revealed' | 'done'>('ready');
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
  /** Trying it out: 5 sounds, each answer named at once, and nothing saved. */
  let trial = $state(false);
  let said = $state<'' | 'yes' | 'twice' | 'no'>('');
  /** While you try it out: which of the sounds you have already tapped for. */
  let caught = new Set<number>();
  /** Taps so far, and a short change of colour for each one: it says the tap was heard, not whether it was right. */
  let count = $state(0);
  let pulse = $state(false);
  let pulseTimer: ReturnType<typeof setTimeout> | null = null;
  let heardChars: { token: string; start: number; end: number }[] = [];
  /** Bumped on each play and on leaving, so a stream still to come doesn't start. */
  let run = 0;
  /** Of the 20 sounds, how many are the new one, and how many of those to catch. */
  const TIMES = 7;
  const NEED = 6;
  const RULE = `A full round plays 20 sounds, including ${TIMES} of the new one. Catch at least ${NEED} of them, with no more than 2 extra taps, to reveal the character.`;
  /** Seconds after a sound ends in which a tap still counts for it. */
  const LATE = 1.2;
  const target = $derived(targets[idx]);

  function stream(t: string, n: number, want: number): string[] {
    const others = [...new Set([...level.known.filter((k) => k !== t)])];
    const pool = others.length ? others : ['E', 'T', 'M', 'I'];
    const seq: string[] = [];
    const slots = shuffle(rng, Array.from({ length: n }, (_, k) => k)).slice(0, want);
    for (let k = 0; k < n; k++) seq.push(slots.includes(k) ? t : pick(rng, pool));
    return seq;
  }

  /** The same characters again, from the first. */
  function repeat() {
    idx = 0;
    rounds = 0;
    all = { hits: 0, of: 0, extra: 0 };
    stage = 'ready';
  }

  async function play(tryOut = false) {
    settings.spotTried = true;
    if (stage === 'intro' || stage === 'playing') return;
    const me = ++run;
    trial = tryOut;
    if (!tryOut) {
      if (!rounds) practice.start();
      else practice.touch();
    }
    const seq = tryOut ? stream(target, 5, 2) : stream(target, 20, TIMES);
    taps = [];
    count = 0;
    said = '';
    caught = new Set();
    heardChars = [];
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
    const pb = await playCw(seq.join(' '), { charWpm: sp.charWpm, effectiveWpm: sp.effectiveWpm, plain: true, asks: true });
    startTime = pb.startTime;
    heardChars = pb.schedule!.chars.filter((c) => c.token !== ' ');
    await pb.done;
    if (me !== run) return;
    // The last sound has as long to be caught as the others.
    await wait(LATE * 1000);
    if (me !== run) return;
    score(heardChars);
  }

  function tap() {
    if (stage !== 'playing') return;
    const t = engine.now - startTime;
    taps.push(t);
    count++;
    pulse = true;
    if (pulseTimer) clearTimeout(pulseTimer);
    pulseTimer = setTimeout(() => (pulse = false), 140);
    if (!trial) return;
    const c = heardChars.findIndex((x) => x.token === target && t >= x.start && t <= x.end + LATE);
    said = c < 0 ? 'no' : caught.has(c) ? 'twice' : 'yes';
    if (c >= 0) caught.add(c);
  }

  // A screen reader or a switch presses the button without a pointer: that is a tap too, but not one twice.
  let pointed = 0;
  function press() {
    pointed = performance.now();
    tap();
  }
  function click(e: MouseEvent) {
    if (e.detail === 0 && performance.now() - pointed > 700) tap();
  }

  function score(chars: { token: string; start: number; end: number }[]) {
    if (!trial) rounds++;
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
    if (trial) {
      stage = 'tried';
      return;
    }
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
      if (!e.repeat) press();
    } else if (e.key === 'Enter') {
      if (!targets.length || stage === 'done') return;
      e.preventDefault();
      if (stage === 'ready') void play(!settings.spotTried);
      else if (stage === 'scored' || stage === 'tried') void play();
      else if (stage === 'revealed') nextTarget();
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<DrillFrame title="Spot the new character" eyebrow={targets.length ? `${level.name} · new character ${idx + 1} of ${targets.length}` : level.name} running={stage !== 'ready' && stage !== 'done'} setup={stage === 'ready' && targets.length > 0}>
  {#if !targets.length}
    <p class="lead">{level.name} doesn't add any new characters, so there is nothing to spot here.</p>
  {:else if stage === 'ready'}
    <p class="lead">Hear a new sound 3 times, then tap whenever it comes up among other sounds.</p>
    {#if settings.spotTried}<p class="muted lead">{RULE}</p>
    {:else}<p class="muted lead">Try 5 sounds first. This doesn't count towards your results.</p>{/if}
  {:else if stage === 'intro' || stage === 'playing'}
    <Display label="Receiving" tone="rx" live>
      <p class="big">{stage === 'intro' ? 'Listen for this sound.' : 'Tap whenever you hear it.'}</p>
      {#if stage === 'intro'}
        <p class="three"><span class="visually-hidden">Playing {Math.min(example, 3)} of 3</span>{#each [1, 2, 3] as k (k)}<span aria-hidden="true" class:past={example >= k}>{k}</span>{/each}</p>
      {:else}<p class="muted" role="status">{said === 'yes' ? 'Yes, that was it.' : said === 'twice' ? 'You had already caught that one.' : said === 'no' ? 'That was another sound.' : 'Other characters are playing too.'}</p>{/if}
    </Display>
    <button type="button" class="tap" class:pulse aria-disabled={stage === 'intro'} onpointerdown={press} onclick={click}>{stage === 'intro' ? 'Listen first' : 'Tap'}<span class="muted">{stage === 'intro' ? 'Tap here when the round starts.' : count ? `${count} ${count === 1 ? 'tap' : 'taps'}` : 'You can also press Space.'}</span></button>
  {:else if stage === 'tried'}
    <p class="big">You caught {hits} of {occurrences}{extra ? `, with ${extra} extra ${extra === 1 ? 'tap' : 'taps'}` : ''}.</p>
    <p class="muted lead">This try doesn't change your results. {RULE}</p>
  {:else if stage === 'scored'}
    <p class="big">You caught {hits} of {occurrences}{extra ? `, with ${extra} extra ${extra === 1 ? 'tap' : 'taps'}` : ''}.</p>
    <p class="muted lead">You need at least {NEED} right taps and no more than 2 extra taps to reveal the character. The next round plays the new sound 3 times first.</p>
  {:else if stage === 'revealed'}
    <Display label="It was" tone="ok">
      <TokenText tokens={[{ t: target }]} size="display" />
      <p class="muted">You caught {hits} of {occurrences}.</p>
    </Display>
  {:else}
    {#snippet notes()}<p>You spotted {targets.length === 1 ? 'the new character' : targets.length === 2 ? 'both new characters' : `all ${targets.length} new characters`}{all.extra ? `, with ${all.extra} extra ${all.extra === 1 ? 'tap' : 'taps'}` : ''}.</p>{/snippet}
    <RoundEnd
      items={[{ label: 'Sounds caught', value: `${all.hits} of ${all.of}` }]}
      lesson={{ label: 'Copy drill', href: '#/practice/copy' }}
      again={{ label: 'Another round', onclick: repeat }}
      more={[{ label: 'Time to recognise (TTR)', href: '#/practice/ttr' }]}
      {notes}
    />
  {/if}

  {#snippet footer()}
    {#if !targets.length}
      <Button kind="primary" href="#/practice">Back to Practice</Button>
    {:else if stage === 'ready'}
      {#if settings.spotTried}
        <Button kind="primary" onclick={() => play()} hint="Enter">Start</Button>
        <Button onclick={() => play(true)}>Try 5 sounds first</Button>
      {:else}
        <Button kind="primary" onclick={() => play(true)} hint="Enter">Try 5 sounds</Button>
        <Button onclick={() => play()}>Start the full round</Button>
      {/if}
    {:else if stage === 'tried'}
      <Button kind="primary" onclick={() => play()} hint="Enter">Start the round</Button>
      <Button onclick={() => play(true)}>Try 5 sounds again</Button>
    {:else if stage === 'intro' || stage === 'playing'}
      <Button onclick={stop} hint="Esc">Stop</Button>
    {:else if stage === 'scored'}
      <Button kind="primary" onclick={() => play()} hint="Enter">Try again</Button>
    {:else if stage === 'revealed'}
      <Button kind="primary" onclick={nextTarget} hint="Enter">{idx < targets.length - 1 ? 'Next character' : 'Finish'}</Button>
      {#if settings.voice !== 'off'}<Button onclick={() => say(target)}>Say it again</Button>{/if}
      <Button onclick={() => (engine.stopAll(), void playCw(target, { charWpm: receiveSpeeds().charWpm, effectiveWpm: receiveSpeeds().effectiveWpm, plain: true }))}>Hear the Morse again</Button>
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
    transition: background-color var(--transition), border-color var(--transition);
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

  /* Each tap answers at once, from a finger, the mouse or Space. */
  .tap.pulse {
    border-color: var(--signal);
    background: var(--signal-soft);
    transition: none;
  }

  /* The 3 plays of the sound to catch, filled as they come. */
  .three {
    display: flex;
    gap: var(--s-1);
  }

  .three > span[aria-hidden] {
    display: grid;
    place-content: center;
    width: var(--s-4);
    height: var(--s-4);
    border: 1.5px solid var(--line-strong);
    border-radius: 50%;
    color: var(--muted);
    font-size: var(--size-s);
  }

  .three > .past {
    border-color: var(--rx);
    background: var(--rx-soft);
    color: var(--rx);
  }

  .big {
    font-size: var(--size-big);
    line-height: 1.25;
    font-weight: var(--weight-strong);
  }
</style>
