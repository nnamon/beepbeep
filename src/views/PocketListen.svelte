<script lang="ts">
  // Listen only: a character of your lesson plays, then its name is spoken and
  // shown. Nothing to answer, so it works with the phone in a pocket. New and
  // weak characters come up more often, as in the other rounds.
  import { onDestroy } from 'svelte';
  import Button from '../ui/Button.svelte';
  import Display from '../ui/Display.svelte';
  import DrillFrame from '../ui/DrillFrame.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SpeedSteps from '../ui/SpeedSteps.svelte';
  import Readout from '../ui/Readout.svelte';
  import TokenText from '../ui/TokenText.svelte';
  import { engine } from '../lib/audio/engine';
  import { href } from '../lib/state/router.svelte';
  import { say, stopSpeech } from '../lib/audio/speech';
  import { signName } from '../lib/morse/code';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { signal } from '../lib/state/signal.svelte';
  import { currentLevel, playCw, receiveSpeeds, saveSession, stats, wait } from '../lib/train/session';
  import { pickNext, type ItemStat } from '../lib/train/srs';
  import { mulberry32, randomSeed } from '../lib/util/random';
  import { forControl } from '../lib/util/keys';
  import { practiceClock } from '../lib/util/clock';
  import { keepAwake } from '../lib/util/wakelock';

  const rng = mulberry32(randomSeed());
  const level = currentLevel();
  signal.receiving = true;

  let running = $state(false);
  let ch = $state('');
  let named = $state(false);
  let heard = $state(0);
  /** Nothing would name the characters: strict mode does not show them, and the voice is off. */
  const silent = $derived(settings.voice === 'off' && strict());
  const practice = practiceClock(Date.now, Infinity);
  /** Bumped on each start and stop, so an earlier run plays nothing more. */
  let run = 0;

  /** Paused in the middle: Resume starts with the character that was cut off. */
  let paused = $state(false);
  /** The voice could not say a name, and strict mode shows none. */
  let mute = $state(false);
  let map = new Map<string, ItemStat>();
  let last: string[] = [];
  /** Playing time so far, without the pauses. */
  let played = 0;
  let since = 0;

  async function start() {
    if (running || silent) return;
    const me = ++run;
    running = true;
    mute = false;
    heard = 0;
    played = 0;
    last = [];
    practice.start();
    void keepAwake(true);
    map = new Map<string, ItemStat>([...(await stats('rx:'))].map(([k, v]) => [k.slice(3), v]));
    if (me === run) await go(me);
  }

  async function go(me: number, again = false) {
    since = Date.now();
    while (me === run) {
      if (!again) {
        ch = pickNext(rng, level.known, map, last);
        last = [...last, ch].slice(-3);
      }
      again = false;
      named = false;
      await (await playCw(ch)).done;
      if (me !== run) return;
      await wait(settings.listenPause * 1000);
      if (me !== run) return;
      named = true;
      const said = await say(ch);
      if (me !== run) return;
      if (!said && strict()) {
        stop();
        mute = true;
        return;
      }
      heard++;
      await wait(settings.voice === 'off' ? 1500 : 900);
      if (me === run && settings.listenMinutes && played + Date.now() - since >= settings.listenMinutes * 60_000) stop();
    }
  }

  function pause() {
    if (!running || paused) return;
    run++;
    paused = true;
    played += Date.now() - since;
    practice.pause();
    engine.stopAll();
    stopSpeech();
  }

  function resume() {
    if (!paused) return;
    paused = false;
    practice.touch();
    // Cut off after its name was heard: on to the next one.
    void go(++run, !named);
  }

  function stop() {
    if (!running) return;
    run++;
    running = false;
    paused = false;
    engine.stopAll();
    stopSpeech();
    void keepAwake(false);
    if (!heard) return;
    void saveSession({
      mode: 'pocket-listen',
      seconds: practice.seconds(),
      sending: false,
      items: heard,
      accuracy: null,
      wpm: receiveSpeeds().charWpm,
    });
  }

  onDestroy(() => {
    stop();
    signal.receiving = false;
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && running) {
      e.preventDefault();
      stop();
    } else if (e.key === ' ' && running && !forControl(e)) {
      e.preventDefault();
      if (paused) resume();
      else pause();
    } else if (e.key === 'Enter' && !running && !forControl(e)) {
      e.preventDefault();
      void start();
    }
  }}
/>

{#snippet speed()}<div class="speed"><h2>Speed</h2><SpeedSteps overall={false} /></div>{/snippet}

<DrillFrame title="Listen only" eyebrow="{level.name} · {receiveSpeeds().charWpm} wpm" back="pocket" count={running ? `${heard} heard` : ''} {running} setup={!running} side={running ? undefined : speed} sideFirst>
  {#if running}
    <Display label={paused ? 'Paused' : named ? 'It was' : 'Listen'} tone="rx" live={!named && !paused} meta="{receiveSpeeds().charWpm} wpm">
      {#if named && !strict()}
        <TokenText tokens={[{ t: ch }]} size="display" />
        {#if signName(ch)}<p class="muted">{signName(ch)}</p>{/if}
      {:else if paused}<p class="muted">Press Resume to go on.</p>
      {:else}<p class="muted">{named ? 'The voice names it.' : settings.voice === 'off' ? 'Its name appears next.' : 'Listen for its name.'}</p>{/if}
    </Display>
  {:else}
    {#if heard}<Readout big items={[{ label: 'Heard', value: heard, unit: heard === 1 ? 'character' : 'characters' }]} />{/if}
    <p>
      The {level.known.length} characters of your lesson play in a mixed order.
      {silent ? '' : settings.voice === 'off' ? 'After each one there is a short pause, then its name appears on screen.' : 'After each one there is a short pause, then a voice names it.'}
      {settings.listenMinutes ? `The round stops after about ${settings.listenMinutes} minutes.` : 'The round continues until you press Stop.'}
    </p>
    <div class="field">
      <span class="label">Pause before the name</span>
      <Segmented label="Pause before the name" bind:value={settings.listenPause} options={[1, 1.5, 2, 3].map((v) => ({ value: v, label: v === 1 ? '1 second' : `${v} seconds` }))} />
    </div>
    <div class="field">
      <span class="label">Play for</span>
      <Segmented label="Play for" bind:value={settings.listenMinutes} options={[{ value: 0, label: 'No time limit' }, ...[2, 5, 10].map((v) => ({ value: v, label: `${v} minutes` }))]} />
    </div>
    {#if settings.voice === 'off'}
      <p>{silent ? 'Listen only needs spoken answers in strict mode. Turn them on to start.' : "Spoken answers are off. Turn them on to hear each character's name."}</p>
      <div><Button kind={silent ? 'primary' : 'secondary'} onclick={() => (settings.voice = 'builtin')}>Turn on spoken answers</Button></div>
    {/if}
    {#if mute}
      <p role="status">The voice could not play this answer. Check your sound, or choose another voice in Settings.</p>
      <div><Button href={href('settings')}>Open Settings</Button></div>
    {/if}
    <p class="muted">Keep BeepBeep open. Your phone may stop the sound when the screen locks.</p>
  {/if}

  {#snippet footer()}
    {#if running}
      {#if paused}<Button kind="primary" onclick={resume} hint="Space">Resume</Button>{:else}<Button onclick={pause} hint="Space">Pause</Button>{/if}
      <Button onclick={stop} hint="Esc">Stop</Button>
    {:else}<Button kind={silent ? 'secondary' : 'primary'} onclick={start} hint="Enter" disabled={silent}>{heard ? 'Listen again' : 'Start'}</Button>{/if}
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
</style>
