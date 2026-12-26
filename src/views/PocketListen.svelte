<script lang="ts">
  // Listen only: a character of your lesson plays, then its name is spoken and
  // shown. Nothing to answer, so it works with the phone in a pocket. New and
  // weak characters come up more often, as in the other rounds.
  import { onDestroy } from 'svelte';
  import Button from '../ui/Button.svelte';
  import Display from '../ui/Display.svelte';
  import DrillFrame from '../ui/DrillFrame.svelte';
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
  import { keepAwake } from '../lib/util/wakelock';

  const rng = mulberry32(randomSeed());
  const level = currentLevel();
  signal.receiving = true;

  let running = $state(false);
  let ch = $state('');
  let named = $state(false);
  let heard = $state(0);
  let startedAt = 0;
  /** Bumped on each start and stop, so an earlier run plays nothing more. */
  let run = 0;

  async function start() {
    if (running) return;
    const me = ++run;
    running = true;
    heard = 0;
    startedAt = Date.now();
    void keepAwake(true);
    const map = new Map<string, ItemStat>([...(await stats('rx:'))].map(([k, v]) => [k.slice(3), v]));
    let last: string[] = [];
    while (me === run) {
      named = false;
      ch = pickNext(rng, level.known, map, last);
      last = [...last, ch].slice(-3);
      await (await playCw(ch)).done;
      if (me !== run) return;
      await wait(1200);
      if (me !== run) return;
      named = true;
      heard++;
      await say(ch);
      await wait(settings.voice === 'off' ? 1500 : 900);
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
      seconds: Math.round((Date.now() - startedAt) / 1000),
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
      {:else}<p class="muted">{named ? 'The voice names it.' : 'Say it to yourself before the voice does.'}</p>{/if}
    </Display>
  {:else}
    {#if heard}<Readout big items={[{ label: 'Heard', value: heard, unit: heard === 1 ? 'character' : 'characters' }]} />{/if}
    <p>
      The {level.known.length} characters of your lesson play in a mixed order. After each one there is a short pause, then a
      voice names it. It goes on until you press Stop.
    </p>
    {#if settings.voice === 'off'}<p class="muted">Spoken answers are off in Settings, so the name only appears on screen.</p>{/if}
    <p class="muted">Keep BeepBeep open on the screen: phones stop the sound when the screen locks.</p>
  {/if}

  {#snippet footer()}
    {#if running}<Button onclick={stop} hint="Esc">Stop</Button>{:else}<Button kind="primary" onclick={start} hint="Enter">{heard ? 'Listen again' : 'Start'}</Button>{/if}
  {/snippet}
</DrillFrame>
