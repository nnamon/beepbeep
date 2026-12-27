<script lang="ts">
  // Sound surfing: a continuous stream with no extra space between characters,
  // typed as it plays. No pauses, no replay, nothing marked until the end. The
  // score is how many characters in a row you missed each time you fell behind.
  // Stopping early scores only what had played.
  import { onDestroy } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Typed from '../../ui/Typed.svelte';
  import RoundEnd from '../../ui/RoundEnd.svelte';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import Keyboard, { keysDrawn } from '../../ui/Keyboard.svelte';
  import TokenText, { type Tok } from '../../ui/TokenText.svelte';
  import { engine } from '../../lib/audio/engine';
  import { signal } from '../../lib/state/signal.svelte';
  import { currentLevel, maybeTaper, playCw, receiveSpeeds, saveSession } from '../../lib/train/session';
  import { route } from '../../lib/state/router.svelte';
  import { surfStream } from '../../lib/train/generate';
  import { missWindows } from '../../lib/train/compare';
  import Misses from '../../ui/Misses.svelte';
  import { compareCopy, recoveryLength, type CopyResult } from '../../lib/train/scoring';
  import { align, textTokens } from '../../lib/util/text';
  import { scheduleDuration } from '../../lib/morse/schedule';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';
  import { href } from '../../lib/state/router.svelte';
  import { encodePart } from '../../lib/util/path';
  import { listed } from '../../lib/util/list';
  import { nameOf } from '../../lib/train/compare';
  import type { Playback } from '../../lib/audio/engine';

  const level = currentLevel();
  const rng = mulberry32(randomSeed());
  signal.receiving = true;

  // /practice/ifr/endurance starts with the 3-minute stream.
  let length = $state<'45' | '90' | '180'>(route.path[2] === 'endurance' ? '180' : '90');
  let tapered = $state<number | null>(null);
  let stage = $state<'ready' | 'playing' | 'done'>('ready');
  let typed = $state<string[]>([]);
  let text = $state('');
  /** The speed this stream played at: its misses play again at the same one. */
  let at = $state(0);
  let result = $state<CopyResult | null>(null);
  const practice = practiceClock(Date.now, Infinity);
  let playback: Playback | null = null;
  /** Bumped on each start and on leaving, so an earlier stream can't finish this one. */
  let run = 0;
  /** How much of the stream has played, 0 to 1. */
  let gone = $state(0);
  /** Whole seconds of the stream left. */
  let left = $state(0);
  let clock: ReturnType<typeof setInterval> | null = null;

  function build(seconds: number): string {
    const sp = receiveSpeeds();
    return surfStream(rng, new Set(level.known), (text) => scheduleDuration(text, { charWpm: sp.charWpm }) >= seconds);
  }

  async function start() {
    if (stage === 'playing') return;
    const me = ++run;
    text = build(Number(length));
    typed = [];
    result = null;
    stage = 'playing';
    gone = 0;
    left = Number(length);
    practice.start();
    void keepAwake(true);
    const sp = receiveSpeeds();
    at = sp.charWpm;
    playback = null;
    const pb = await playCw(text, { charWpm: sp.charWpm, effectiveWpm: sp.charWpm });
    if (me !== run) return;
    playback = pb;
    clock = setInterval(() => {
      gone = Math.max(0, Math.min(1, (engine.now - pb.startTime) / pb.duration));
      left = Math.max(0, Math.ceil(pb.startTime + pb.duration - engine.now));
    }, 250);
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
      .filter((c) => c.token === ' ' ? c.start <= t : c.end <= t)
      .map((c) => c.token)
      .join('')
      .trim();
  }

  function onkey(k: string) {
    if (stage !== 'playing') return;
    if (k === 'DEL') typed.pop();
    else if (k !== 'DONE') typed.push(k);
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
    const whole = played === text;
    cut = !whole;
    text = played;
    stage = 'done';
    result = compareCopy(text, typed.join(''));
    void saveSession({
      mode: 'ifr',
      seconds: practice.seconds(),
      partial: !whole,
      sending: false,
      items: result.total,
      accuracy: result.accuracy,
      wpm: receiveSpeeds().charWpm,
      recovery: recoveryLength(result),
    });
    // Only a whole stream says you are ready for a faster one.
    tapered = whole ? maybeTaper(result.accuracy) : null;
  }

  /** Stopped before the end. */
  let cut = $state(false);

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
  /** The characters missed, most often first, up to 5: a Copy drill practises them. */
  const missed = $derived.by(() => {
    if (!result) return [];
    const m = new Map<string, number>();
    for (const o of align(textTokens(text), textTokens(typed.join('')))) if ((o.op === 'sub' || o.op === 'del') && level.known.includes(o.want)) m.set(o.want, (m.get(o.want) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 5);
  });
  const rec = $derived(result ? recoveryLength(result) : null);
</script>

{#snippet stopper()}<Button onclick={finish} hint="Esc">Stop</Button>{/snippet}
{#snippet speed()}<div class="speed"><h2>Speed</h2><SpeedSteps overall={false} /></div>{/snippet}

<DrillFrame title="Sound surfing" eyebrow="{level.name} · {receiveSpeeds().charWpm} wpm" running={stage === 'playing'} leave={stage === 'playing' ? { label: 'Stop', onclick: finish } : undefined} side={stage === 'ready' ? speed : undefined} sideFirst setup={stage === 'ready'} chars={level.known} progress={stage === 'playing' ? gone : null}>
  {#if stage === 'ready'}
    <div class="intro">
      <Segmented
        label="Length"
        bind:value={length}
        options={[{ value: '45', label: '45 s' }, { value: '90', label: '90 s' }, { value: '180', label: '3 min' }]}
      />
      <p class="muted">
        Listen and type as the Morse plays. There is no extra space between characters. If you miss a character, continue
        with the next one. Your results appear at the end.
      </p>
    </div>
  {:else if stage === 'playing'}
    <div class="grow">
      <Display label={gone >= 1 ? 'Finish typing' : 'Receiving'} tone="rx" live={gone < 1} meta={gone >= 1 ? '' : `${left} ${left === 1 ? 'second' : 'seconds'} left`}>
        <div aria-live="off"><Typed typed={typed.slice(-14)} /></div>
      </Display>
    </div>
    <Keyboard {onkey} showDone={false} keys={level.known} actions={keysDrawn() ? undefined : stopper} />
  {:else if result}
    {#snippet notes()}
      {#if rec !== null && result!.missRuns.length}<p>After a mistake, you missed an average of {rec.toFixed(1)} {rec === 1 ? 'character' : 'characters'} before you caught up.</p>{/if}
      {#if result!.unrecovered}<p>You missed the last {result!.unrecovered === 1 ? 'character' : `${result!.unrecovered} characters`}.</p>{/if}
      {#if result!.extra}<p>You also typed {result!.extra} extra {result!.extra === 1 ? 'character' : 'characters'}.</p>{/if}
      {#if tapered}<p>Your overall speed for drills with extra spacing went up to {tapered} wpm.</p>{/if}
    {/snippet}
    {#snippet review()}
      <div class="intro">
        <TokenText tokens={marked} size="l" graded label="Sent text, misses underlined" />
        <Misses misses={missWindows(text, typed.join('')).map((m) => ({ ...m, charWpm: at }))} />
      </div>
    {/snippet}
    <RoundEnd
      items={[
        { label: 'Copied', value: `${Math.round(result.accuracy * 100)}%`, tone: result.accuracy >= 0.9 ? 'ok' : '' },
        { label: 'Times you fell behind', value: result.missRuns.length },
      ]}
      partial={cut}
      again={{ label: 'Another round', onclick: () => void start() }}
      more={missed.length ? [{ label: `Practise ${listed(missed.map(nameOf))}`, href: href('practice', 'copy', 'only', ...missed.map(encodePart)) }] : []}
      {notes}
      {review}
      missed={result.missRuns.length > 0}
    />
  {/if}

  {#snippet footer()}
    {#if stage === 'playing'}
      {#if !upright.current && keysDrawn()}{@render stopper()}{/if}
    {:else if stage === 'ready'}
      <Button kind="primary" onclick={start} hint="Enter">Start</Button>
    {/if}
  {/snippet}
</DrillFrame>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && stage === 'playing') {
      // Esc presses Stop, as in the other drills with a Stop button.
      e.preventDefault();
      finish();
    } else if (e.key === 'Enter' && stage === 'ready' && !forControl(e)) {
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

  .speed {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .speed h2 {
    font-size: var(--size-m);
  }

</style>
