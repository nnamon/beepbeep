<script lang="ts">
  // Sound surfing: a continuous stream with no extra space between characters,
  // typed as it plays. No pauses, no replay, nothing marked until the end. The
  // score is how many characters in a row you missed each time you fell behind.
  // Stopping early scores only what had played.
  import { againKind } from '../../lib/state/today.svelte';
  import { onDestroy } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Readout from '../../ui/Readout.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import Keyboard from '../../ui/Keyboard.svelte';
  import TokenText, { type Tok } from '../../ui/TokenText.svelte';
  import { engine } from '../../lib/audio/engine';
  import { signal } from '../../lib/state/signal.svelte';
  import { currentLevel, maybeTaper, playCw, receiveSpeeds, saveSession } from '../../lib/train/session';
  import { route } from '../../lib/state/router.svelte';
  import { items } from '../../lib/train/generate';
  import { compareCopy, recoveryLength, type CopyResult } from '../../lib/train/scoring';
  import { align, textTokens } from '../../lib/util/text';
  import { scheduleDuration } from '../../lib/morse/schedule';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import type { Playback } from '../../lib/audio/engine';

  const level = currentLevel();
  const rng = mulberry32(randomSeed());
  signal.receiving = true;

  // /practice/ifr/endurance starts with the 3-minute stream.
  let length = $state<'45' | '90' | '180'>(route.path[2] === 'endurance' ? '180' : '90');
  let tapered = $state<number | null>(null);
  let stage = $state<'ready' | 'playing' | 'done'>('ready');
  let typed = $state<string[]>([]);
  let text = '';
  let result = $state<CopyResult | null>(null);
  let startedAt = 0;
  let playback: Playback | null = null;
  /** Bumped on each start and on leaving, so an earlier stream can't finish this one. */
  let run = 0;
  /** How much of the stream has played, 0 to 1. */
  let gone = $state(0);
  let clock: ReturnType<typeof setInterval> | null = null;

  function build(seconds: number): string {
    const known = new Set(level.known);
    const useKnown = known.size >= 26 ? null : known;
    const sp = receiveSpeeds();
    let out = '';
    while (scheduleDuration(out || 'E', { charWpm: sp.charWpm }) < seconds) {
      const kind = useKnown ? (rng() < 0.6 ? 'words' : 'groups') : rng() < 0.5 ? 'phrases' : 'words';
      const w = items(rng, kind, useKnown, 1)[0] ?? items(rng, 'groups', known, 1)[0];
      out = out ? `${out} ${w}` : w;
    }
    return out;
  }

  async function start() {
    if (stage === 'playing') return;
    const me = ++run;
    text = build(Number(length));
    typed = [];
    result = null;
    stage = 'playing';
    gone = 0;
    startedAt = Date.now();
    void keepAwake(true);
    const sp = receiveSpeeds();
    playback = null;
    const pb = await playCw(text, { charWpm: sp.charWpm, effectiveWpm: sp.charWpm });
    if (me !== run) return;
    playback = pb;
    clock = setInterval(() => (gone = Math.max(0, Math.min(1, (engine.now - pb.startTime) / pb.duration))), 250);
    await pb.done;
    if (me === run && stage === 'playing') setTimeout(() => me === run && finish(), 1500);
  }

  /** The part of the stream that has played so far: all of it once it has ended. */
  function heard(): string {
    const pb = playback;
    if (!pb?.schedule) return '';
    const t = engine.now - pb.startTime;
    if (t >= pb.duration) return text;
    return pb.schedule.chars
      .filter((c) => c.start <= t)
      .map((c) => c.token)
      .join('')
      .trim();
  }

  function onkey(k: string) {
    if (stage !== 'playing') return;
    if (k === 'DEL') typed.pop();
    else if (k === 'DONE') finish();
    else typed.push(k);
  }

  function finish() {
    if (stage !== 'playing') return;
    const played = heard();
    if (clock) clearInterval(clock);
    engine.stopAll();
    void keepAwake(false);
    // Stopped before anything much played: nothing to score.
    if (textTokens(played).filter((t) => t !== ' ').length < 5) {
      stage = 'ready';
      return;
    }
    text = played;
    stage = 'done';
    result = compareCopy(text, typed.join(''));
    void saveSession({
      mode: 'ifr',
      seconds: Math.round((Date.now() - startedAt) / 1000),
      sending: false,
      items: result.total,
      accuracy: result.accuracy,
      wpm: receiveSpeeds().charWpm,
      recovery: recoveryLength(result),
    });
    tapered = maybeTaper(result.accuracy);
  }

  onDestroy(() => {
    run++;
    if (clock) clearInterval(clock);
    signal.receiving = false;
    engine.stopAll();
    void keepAwake(false);
  });

  const marked = $derived.by((): Tok[] => {
    if (!result) return [];
    return align(textTokens(text), textTokens(typed.join('')))
      .filter((o) => o.op !== 'ins')
      .map((o) => ({ t: o.op === 'del' || o.op === 'sub' ? o.want : o.want, state: o.op === 'match' ? 'ok' : 'miss' }));
  });
  const rec = $derived(result ? recoveryLength(result) : null);
</script>

<DrillFrame title="Sound surfing" eyebrow="{level.name} · {receiveSpeeds().charWpm} wpm" running={stage === 'playing'} progress={stage === 'playing' ? gone : null}>
  {#if stage === 'ready'}
    <div class="intro">
      <Segmented
        label="Length"
        bind:value={length}
        options={[{ value: '45', label: '45 s' }, { value: '90', label: '90 s' }, { value: '180', label: '3 min' }]}
      />
      <p class="muted">
        A steady stream plays with no extra spacing between characters. Type along as you listen: if you miss a
        character, drop it and catch the next one. Your results appear at the end.
      </p>
    </div>
  {:else if stage === 'playing'}
    <Display label="Receiving" tone="rx" live meta="{receiveSpeeds().charWpm} wpm">
      <p class="typed mono" aria-live="off">{typed.slice(-14).join('')}<span class="caret" aria-hidden="true"></span></p>
    </Display>
    <Keyboard {onkey} />
  {:else if result}
    <Readout
      big
      items={[
        { label: 'Copied', value: `${Math.round(result.accuracy * 100)}%`, tone: result.accuracy >= 0.9 ? 'ok' : '' },
        { label: 'Times you fell behind', value: result.missRuns.length },
        { label: 'Missed in a row', value: rec === null ? 'No misses' : rec.toFixed(1), unit: rec === null ? '' : 'on average' },
      ]}
    />
    <p class="muted">
      Missed in a row measures how many characters you lost each time you fell behind before catching back up (1.0 means
      you dropped only a single character; lower is better).
    </p>
    {#if tapered}<p>Overall speed moved up to {tapered} wpm, with slightly tighter spacing between characters.</p>{/if}
    <TokenText tokens={marked} size="l" graded label="Sent text, misses underlined" />
  {/if}

  {#snippet footer()}
    {#if stage === 'playing'}
      <Button onclick={finish} hint="Esc">Stop</Button>
    {:else}
      <Button kind={stage === 'done' ? againKind() : 'primary'} onclick={start} hint="Enter">{stage === 'done' ? 'Again' : 'Start'}</Button>
    {/if}
  {/snippet}
</DrillFrame>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && stage === 'playing') {
      // Esc presses Stop, as in the other drills with a Stop button.
      e.preventDefault();
      finish();
    } else if (e.key === 'Enter' && stage !== 'playing' && !forControl(e)) {
      e.preventDefault();
      void start();
    }
  }}
/>

<style>
  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    align-items: flex-start;
    max-width: var(--reading);
  }

  /* The newest at the right edge; what no longer fits goes off to the left. */
  .typed {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    align-self: stretch;
    min-height: 1.2em;
    overflow: hidden;
    font-size: var(--size-xl);
    font-weight: var(--weight-strong);
    white-space: pre;
  }

  .caret {
    flex: none;
    width: 3px;
    height: 0.8em;
    margin: 0 50% 0 var(--s-half);
    background: var(--signal);
  }
</style>
