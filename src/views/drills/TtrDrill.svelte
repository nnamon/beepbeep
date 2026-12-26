<script lang="ts">
  // Time to recognise: a character plays, then its name is spoken after a
  // delay. Type it before the voice. The delay tightens or relaxes to keep you
  // recognising about two-thirds, down to 0.3 s.
  import { againKind } from '../../lib/state/today.svelte';
  import { onDestroy } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import Button from '../../ui/Button.svelte';
  import Keyboard from '../../ui/Keyboard.svelte';
  import TokenText from '../../ui/TokenText.svelte';
  import { engine } from '../../lib/audio/engine';
  import { say } from '../../lib/audio/speech';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import { signal } from '../../lib/state/signal.svelte';
  import { answer, currentLevel, playCw, receiveSpeeds, saveSession, stats, wait } from '../../lib/train/session';
  import { pickNext, type ItemStat } from '../../lib/train/srs';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';

  const MAX = 40;
  const level = currentLevel();
  const rng = mulberry32(randomSeed());
  const startedAt = Date.now();
  signal.receiving = true;

  let running = $state(false);
  let n = $state(0);
  let delay = $state(Math.min(3, Math.max(0.3, settings.ttrDelay)));
  let shown = $state('');
  let outcome = $state<'' | 'before' | 'late' | 'wrong'>('');
  let pressed = $state('');
  /** Every answer this run, for the summary at the end (the only answers shown in LICW strict mode). */
  let results = $state<{ ch: string; outcome: 'before' | 'late' | 'wrong'; pressed: string }[]>([]);
  /** The character has played: the time left before the voice runs down. */
  let counting = $state(false);
  let recent: number[] = [];
  let got = 0;
  let stopFlag = false;
  let pending: ((k: string) => void) | null = null;
  let map = new Map<string, ItemStat>();
  let last: string[] = [];

  async function run() {
    if (running) return;
    running = true;
    stopFlag = false;
    results = [];
    got = 0;
    map = await stats('rx:');
    if (stopFlag) return finish();
    void keepAwake(true);
    for (n = 0; n < MAX && !stopFlag; n++) {
      const ch = pickNext(rng, level.known, new Map([...map].map(([k, v]) => [k.slice(3), v])), last);
      last = [...last, ch].slice(-3);
      shown = '';
      outcome = '';
      const sp = receiveSpeeds();
      const pb = await playCw(ch, { charWpm: sp.charWpm, plain: false });
      const endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
      const key = await Promise.race([
        new Promise<string>((r) => (pending = r)),
        (async () => {
          await pb.done;
          const left = endPerf + delay * 1000 - performance.now();
          counting = !stopFlag && !!pending && left > 0;
          if (left > 0) await wait(left);
          return '';
        })(),
      ]);
      pending = null;
      counting = false;
      // Stopped or left: this one wasn't answered, so it isn't scored.
      if (stopFlag) break;
      const ms = key ? Math.max(0, performance.now() - endPerf) : delay * 1000;
      const right = key === ch;
      outcome = !key ? 'late' : right ? 'before' : 'wrong';
      pressed = key;
      results.push({ ch, outcome, pressed: key });
      // Strict mode: the voice names it, but nothing is shown until the end.
      if (!strict()) shown = ch;
      if (right) got++;
      await answer(map, `rx:${ch}`, right, ms, delay * 1000, key && !right ? { want: ch, got: key } : undefined);
      recent = [...recent, right ? 1 : 0].slice(-12);
      adapt();
      await say(ch);
      await wait(350);
    }
    finish();
  }

  function adapt() {
    if (recent.length < 8) return;
    const rate = recent.reduce((a, b) => a + b, 0) / recent.length;
    if (rate > 0.8) delay = Math.max(0.3, +(delay - 0.05).toFixed(2));
    else if (rate < 0.55) delay = Math.min(3, +(delay + 0.1).toFixed(2));
  }

  function finish() {
    running = false;
    shown = '';
    void keepAwake(false);
    settings.ttrDelay = delay;
    if (!n) return;
    void saveSession({
      mode: 'ttr',
      seconds: Math.round((Date.now() - startedAt) / 1000),
      sending: false,
      items: n,
      accuracy: n ? got / n : null,
      wpm: receiveSpeeds().charWpm,
      ttrDelay: delay,
    });
  }

  function onkey(k: string) {
    if (pending && k.length && k !== 'DEL' && k !== 'DONE') pending(k);
  }

  function stop() {
    stopFlag = true;
    pending?.('');
    engine.stopAll();
  }

  onDestroy(() => {
    stopFlag = true;
    pending?.('');
    engine.stopAll();
    signal.receiving = false;
    void keepAwake(false);
  });
</script>

<DrillFrame
  title="Time to recognise (TTR)"
  eyebrow="{level.name} · {receiveSpeeds().charWpm} wpm characters"
  count={running ? `${n + 1} / ${MAX}` : ''}
  {running}
  answers={running || results.length ? results.map((r) => (strict() && running ? 'in' : r.outcome === 'before' ? 'ok' : 'miss')) : undefined}
  total={MAX}
>
  {#if !running && !results.length}<SpeedSteps overall={false} />{/if}
  <div class="row">
    <div class="delay">
      <span class="label">Time before the voice</span>
      <p class="figure"><span class="num">{delay.toFixed(2)}</span> s</p>
      <!-- Before a round, where the delay sits between 0.3 and 3 seconds. In one, it empties from the end of the character to the voice. -->
      <span class="scale" class:running aria-hidden="true"
        >{#if running}<span class:counting style:animation-duration="{delay}s"></span>{:else}<span style:width="{((delay - 0.3) / 2.7) * 100}%"></span>{/if}</span
      >
    </div>
    <div class="answer" aria-live="polite">
    <Display label={shown ? (outcome === 'before' ? 'Right' : outcome === 'late' ? 'Too late' : 'Missed') : running ? 'Receiving' : results.length ? 'Your round' : ''} tone={shown ? (outcome === 'before' ? 'ok' : 'miss') : running ? 'rx' : ''} live={running && !shown}>
      {#if shown}
        <TokenText tokens={[{ t: shown, state: outcome === 'before' ? 'ok' : 'miss' }]} size="display" graded />
        <span class="muted">{outcome === 'before' ? 'Before the voice' : outcome === 'late' ? 'After the voice' : `You typed ${pressed}`}</span>
      {:else if running}
        <span class="big">Listen</span>
      {:else if results.length}
        <p>You beat the voice on {results.filter((r) => r.outcome === 'before').length} of {results.length}.</p>
        {#if results.some((r) => r.outcome !== 'before')}
          <p class="muted">
            Missed:
            {results
              .filter((r) => r.outcome !== 'before')
              .map((r) => (r.outcome === 'late' ? `${r.ch} (too late)` : `${r.ch} (you typed ${r.pressed})`))
              .join(', ')}
          </p>
        {/if}
      {:else}
        <p class="muted">Each character plays, then a voice names it. Type the character before you hear the voice; as you speed up, the delay tightens to keep you beating it about 2 times in 3.</p>
      {/if}
    </Display>
    </div>
  </div>
  {#if running}<Keyboard {onkey} showDone={false} showSpace={false} keys={level.known} />{/if}

  {#snippet footer()}
    {#if running}
      <Button onclick={stop} hint="Esc">Stop</Button>
    {:else}
      <Button kind={n ? againKind() : 'primary'} onclick={run} hint="Enter">{n ? 'Again' : 'Start'}</Button>
    {/if}
  {/snippet}
</DrillFrame>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && running) {
      e.preventDefault();
      stop();
    } else if (e.key === 'Enter' && !running && !forControl(e)) {
      e.preventDefault();
      void run();
    }
  }}
/>

<style>
  .row {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .delay {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: baseline;
    gap: var(--s-half) var(--s-2);
  }

  .figure {
    font-size: var(--size-m);
    color: var(--muted);
  }

  .figure .num {
    font-size: var(--size-big);
    font-weight: var(--weight-strong);
    color: var(--ink);
    line-height: 1;
  }

  .scale {
    grid-column: 1 / -1;
    height: 4px;
    background: var(--line);
  }

  .scale span {
    display: block;
    height: 100%;
    background: var(--ink);
    transition: width var(--transition);
  }

  .scale.running span {
    background: var(--rx);
  }

  .scale .counting {
    transform-origin: left;
    animation: drain linear forwards;
  }

  @keyframes drain {
    from {
      transform: scaleX(1);
    }

    to {
      transform: scaleX(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .scale .counting {
      animation: none;
    }
  }

  .answer p {
    max-width: 56ch;
  }

  .big {
    color: var(--rx);
    font-size: var(--size-xl);
    font-weight: var(--weight-strong);
  }
</style>
