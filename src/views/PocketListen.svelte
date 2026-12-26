<script lang="ts">
  // Listen only: a character of your lesson plays, then its name is spoken and
  // shown. Nothing to answer, so it works with the phone in a pocket. New and
  // weak characters come up more often, as in the other rounds.
  import { onDestroy } from 'svelte';
  import Button from '../ui/Button.svelte';
  import Display from '../ui/Display.svelte';
  import DrillFrame from '../ui/DrillFrame.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Readout from '../ui/Readout.svelte';
  import TokenText from '../ui/TokenText.svelte';
  import { engine } from '../lib/audio/engine';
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

  async function start() {
    if (running || silent) return;
    const me = ++run;
    const until = settings.listenMinutes ? Date.now() + settings.listenMinutes * 60_000 : Infinity;
    running = true;
    heard = 0;
    practice.start();
    void keepAwake(true);
    const map = new Map<string, ItemStat>([...(await stats('rx:'))].map(([k, v]) => [k.slice(3), v]));
    let last: string[] = [];
    while (me === run) {
      named = false;
      ch = pickNext(rng, level.known, map, last);
      last = [...last, ch].slice(-3);
      await (await playCw(ch)).done;
      if (me !== run) return;
      await wait(settings.listenPause * 1000);
      if (me !== run) return;
      named = true;
      heard++;
      await say(ch);
      await wait(settings.voice === 'off' ? 1500 : 900);
      if (me === run && Date.now() >= until) stop();
    }
  }

  function stop() {
    if (!running) return;
    run++;
    running = false;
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
    } else if (e.key === 'Enter' && !running && !forControl(e)) {
      e.preventDefault();
      void start();
    }
  }}
/>

<DrillFrame title="Listen only" eyebrow="{level.name} · {receiveSpeeds().charWpm} wpm" back="pocket" count={running ? `${heard} heard` : ''} {running}>
  {#if running}
    <Display label={named ? 'It was' : 'Listen'} tone="rx" live={!named} meta="{receiveSpeeds().charWpm} wpm">
      {#if named && !strict()}
        <TokenText tokens={[{ t: ch }]} size="display" />
        {#if signName(ch)}<p class="muted">{signName(ch)}</p>{/if}
      {:else}<p class="muted">{named ? 'The voice names it.' : settings.voice === 'off' ? 'Its name appears next.' : 'The voice names it next.'}</p>{/if}
    </Display>
  {:else}
    {#if heard}<Readout big items={[{ label: 'Heard', value: heard, unit: heard === 1 ? 'character' : 'characters' }]} />{/if}
    <p>
      The {level.known.length} characters of your lesson play in a mixed order. After each one there is a short pause, then
      {settings.voice === 'off' ? 'its name appears on screen' : 'a voice names it'}. {settings.listenMinutes ? `It stops after ${settings.listenMinutes} minutes.` : 'It goes on until you press Stop.'}
    </p>
    <div class="field">
      <span class="label">Pause before the name</span>
      <Segmented label="Pause before the name" bind:value={settings.listenPause} options={[1, 1.5, 2, 3].map((v) => ({ value: v, label: v === 1 ? '1 second' : `${v} seconds` }))} />
    </div>
    <div class="field">
      <span class="label">Play for</span>
      <Segmented label="Play for" bind:value={settings.listenMinutes} options={[{ value: 0, label: 'Until I stop' }, ...[2, 5, 10].map((v) => ({ value: v, label: `${v} minutes` }))]} />
    </div>
    {#if settings.voice === 'off'}
      <p>{silent ? "Turn on spoken answers to hear each character's name in strict mode." : "Spoken answers are off. Turn them on to hear each character's name."}</p>
      <div><Button kind={silent ? 'primary' : 'secondary'} onclick={() => (settings.voice = 'builtin')}>Turn on spoken answers</Button></div>
    {/if}
    <p class="muted">Keep BeepBeep open. Your phone may stop the sound when the screen locks.</p>
  {/if}

  {#snippet footer()}
    {#if running}<Button onclick={stop} hint="Esc">Stop</Button>{:else}<Button kind={silent ? 'secondary' : 'primary'} onclick={start} hint="Enter" disabled={silent}>{heard ? 'Listen again' : 'Start'}</Button>{/if}
  {/snippet}
</DrillFrame>
