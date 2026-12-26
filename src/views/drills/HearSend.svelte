<script lang="ts">
  // Hear it, send it: the app sends a character or word, you send it straight
  // back. Sets alternate your comfortable speed and 4 wpm faster; on the LICW
  // track with lesson speeds on, every set uses the lesson's character speed.
  import { againKind } from '../../lib/state/today.svelte';
  import { onDestroy } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Compare from '../../ui/Compare.svelte';
  import KeyTape from '../../ui/KeyTape.svelte';
  import { displayToken } from '../../lib/morse/code';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import TokenText, { type Tok } from '../../ui/TokenText.svelte';
  import RhythmView, { type RhythmRow } from '../../ui/RhythmView.svelte';
  import InputHelp from '../../ui/InputHelp.svelte';
  import { LiveDecoder } from '../../lib/audio/live';
  import type { DecodedChar } from '../../lib/decoder/decoder';
  import { engine } from '../../lib/audio/engine';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import { signal, touchKeyArea, startMic } from '../../lib/state/signal.svelte';
  import { courseSpeedsInUse, currentLevel, followInput, playMarks, receiveSpeeds, recordSend, saveSession, sendInput, wait } from '../../lib/train/session';
  import { items } from '../../lib/train/generate';
  import { buildSchedule } from '../../lib/morse/schedule';
  import { textTokens } from '../../lib/util/text';
  import { compareCopy } from '../../lib/train/scoring';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';

  // The touch key pad stays in place while this screen is open.
  $effect(() => touchKeyArea());
  // The decoder listening now (one per item); switching input moves it over at once.
  let listening: LiveDecoder | null = null;
  $effect(() => {
    void settings.input;
    void followInput(listening);
  });

  const SET = 10;
  let material = $state<'characters' | 'words'>('characters');
  let running = $state(false);
  let phase = $state<'listen' | 'send' | 'shown'>('listen');
  let i = $state(0);
  let current = $state('');
  let lastResult: { want: string; got: string; ok: boolean; rows: RhythmRow[] } | null = $state(null);
  let results = $state<{ want: string; got: string; ok: boolean; wpm: number; marks: { start: number; end: number }[] }[]>([]);
  let stopFlag = false;
  const rng = mulberry32(randomSeed());
  const startedAt = Date.now();

  const course = $derived(courseSpeedsInUse());
  const speedFor = (n: number) => (course ? receiveSpeeds().charWpm : settings.comfortWpm + (Math.floor(n / SET) % 2 === 1 ? 4 : 0));
  const total = SET * 2;
  /** Set on leaving: a start still waiting for the microphone gives up. */
  let gone = false;

  /** Waiting for the microphone: another Start (or Enter) does nothing until it is on. */
  let starting = false;

  async function run() {
    if (running || starting) return;
    if (settings.input === 'mic' && !signal.micOn) {
      starting = true;
      try {
        if (!(await startMic()) || gone) return;
      } finally {
        starting = false;
      }
    }
    if (running || gone) return;
    running = true;
    stopFlag = false;
    results = [];
    void keepAwake(true);
    const known = new Set(currentLevel().known);
    for (i = 0; i < total && !stopFlag; i++) {
      const wpm = speedFor(i);
      current = material === 'characters'
        ? items(rng, 'characters', known, 1)[0]
        : (items(rng, 'words', known.size >= 26 ? null : known, 1)[0] ?? items(rng, 'groups', known, 1)[0]);
      phase = 'listen';
      const pb = await engine.playText(current, { charWpm: wpm, pitch: settings.pitch });
      await pb.done;
      if (stopFlag) break;
      phase = 'send';
      const got = await listen(wpm);
      if (stopFlag) break;
      const r = compareCopy(current, got.text);
      const ok = r.accuracy === 1 && textTokens(got.text).length === textTokens(current).length;
      results.push({ want: current, got: got.text, ok, wpm, marks: got.marks });
      void recordSend(current, got.text, [], got.chars);
      const std = buildSchedule(current, { charWpm: wpm, leadIn: 0, tail: 0 });
      lastResult = {
        want: current,
        got: got.text,
        ok,
        rows: [
          { label: 'yours', marks: got.marks },
          { label: 'standard', marks: std.marks, style: 'outline' },
        ],
      };
      phase = 'shown';
      await wait(ok ? 700 : 2600);
    }
    finish();
  }

  /** Listens until a pause after your sending, or up to 8 seconds. */
  async function listen(wpm: number): Promise<{ text: string; marks: { start: number; end: number }[]; chars: DecodedChar[] }> {
    let last = 0;
    const began = performance.now();
    const live = new LiveDecoder({
      source: sendInput(),
      charWpm: wpm,
      pitch: settings.pitch,
      onKey: () => (last = performance.now()),
    });
    await live.start();
    listening = live;
    await waitUntil(
      () => stopFlag || (last > 0 && performance.now() - last > gapMs(wpm)) || performance.now() - began > 8000,
    );
    live.flush();
    await live.settle();
    live.stop();
    listening = null;
    return { text: live.text, marks: live.marks, chars: live.chars };
  }

  const gapMs = (wpm: number) => Math.max(1100, (1.2 / wpm) * 10 * 1000);

  function waitUntil(cond: () => boolean): Promise<void> {
    return new Promise((resolve) => {
      const t = setInterval(() => {
        if (cond()) {
          clearInterval(t);
          resolve();
        }
      }, 50);
    });
  }

  function finish() {
    running = false;
    void keepAwake(false);
    if (results.length) {
      void saveSession({
        mode: 'hear-send',
        seconds: Math.round((Date.now() - startedAt) / 1000),
        sending: true,
        items: results.length,
        accuracy: results.filter((r) => r.ok).length / results.length,
        wpm: speedFor(0),
      });
    }
  }

  function stop() {
    stopFlag = true;
    engine.stopAll();
  }

  onDestroy(() => {
    gone = true;
    stopFlag = true;
    engine.stopAll();
    void keepAwake(false);
  });

  const toks = (s: string): Tok[] => textTokens(s).map((t) => ({ t }));
  const done = $derived(!running && results.length > 0);
</script>

<DrillFrame
  title="Hear it, send it"
  eyebrow={course ? `${currentLevel().name} · ${speedFor(0)} wpm` : `${currentLevel().name} · ${settings.comfortWpm} and ${settings.comfortWpm + 4} wpm, alternating sets`}
  count={running ? `${Math.min(i + 1, total)} / ${total}` : ''}
  {running}
  answers={running || done ? results.map((r) => (strict() && running ? 'in' : r.ok ? 'ok' : 'miss')) : undefined}
  {total}
>
  {#if !running && !done}
    <div class="intro">
      <Segmented label="Material" bind:value={material} options={[{ value: 'characters', label: 'Characters' }, { value: 'words', label: 'Words' }]} />
      <p class="muted">
        Listen to each character or word, then key it straight back. Pause for about a second when you finish sending (up
        to 8 seconds max) to see what was decoded and move to the next one.
      </p>
      {#if settings.input === 'mic'}<p class="muted">Wear headphones so the microphone picks up only your key.</p>{/if}
      <InputHelp />
    </div>
  {:else if running}
    <div class="stage" aria-live="polite">
      {#if phase === 'listen'}
        <Display label="Receiving" tone="rx" live meta="{speedFor(i)} wpm"><p class="cue rx">Listen</p></Display>
      {:else if phase === 'send'}
        {#snippet tape()}<KeyTape live={() => listening} />{/snippet}
        <Display foot={strict() ? undefined : tape} label="Your key" tone="tx" live meta="{speedFor(i)} wpm"><p class="cue tx">Send</p></Display>
      {:else if lastResult}
        {#if strict()}
          <Display><p class="cue muted">Next</p></Display>
        {:else}
          {#snippet rhythm()}<RhythmView rows={lastResult!.rows} />{/snippet}
          <Display foot={lastResult.ok ? undefined : rhythm} label="Received" tone={lastResult.ok ? 'ok' : 'miss'}>
            {#if lastResult.got}<Compare want={lastResult.want} got={lastResult.got} how="sent" />
            {:else}
              <p>Nothing was decoded.</p>
              <p class="muted">It was <span class="mono">{toks(lastResult.want).map((t) => displayToken(t.t)).join('')}</span></p>
            {/if}
          </Display>
        {/if}
      {/if}
    </div>
  {:else}
    <div class="summary">
      <p class="big">You sent {results.filter((r) => r.ok).length} of {results.length} right.</p>
      <ul class="list">
        {#each results as r, k (k)}
          <li>
            <span class="num muted">{r.wpm}</span>
            <TokenText tokens={toks(r.want)} size="m" />
            <span class={r.ok ? 'right' : 'wrong'}>{r.ok ? 'Right' : r.got ? `Decoded as ${r.got}` : 'Nothing decoded'}</span>
            <span class="replays">
              {#if r.marks.length}<button type="button" onclick={() => playMarks(r.marks)}>Mine</button>{/if}
              <button type="button" onclick={() => engine.playText(r.want, { charWpm: r.wpm, pitch: settings.pitch })}>Standard</button>
            </span>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  {#snippet footer()}
    {#if running}
      <Button onclick={stop} hint="Esc">Stop</Button>
    {:else}
      <Button kind={done ? againKind() : 'primary'} onclick={run} hint="Enter">{done ? 'Another set' : 'Start'}</Button>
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
  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    align-items: flex-start;
    max-width: var(--reading);
  }

  .stage {
    min-height: 220px;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .cue {
    font-size: var(--size-display);
    font-weight: var(--weight-strong);
    line-height: 1.15;
  }

  .rx {
    color: var(--rx);
  }

  .tx {
    color: var(--signal);
  }

  .right {
    color: var(--ok);
  }

  .wrong {
    color: var(--fault);
  }

  .big {
    line-height: 1.1;
  }

  .summary .big {
    font-size: var(--size-big);
    font-weight: var(--weight-strong);
  }

  .list {
    list-style: none;
    padding: 0;
    margin: var(--s-2) 0 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
  }

  .replays {
    display: flex;
    gap: var(--s-half);
  }

  .replays button {
    min-height: var(--target-min);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: transparent;
    padding: 0 var(--s-1);
    font-size: var(--size-s);
  }

  .list li {
    display: grid;
    grid-template-columns: 3ch 8ch 1fr auto;
    gap: var(--s-2);
    align-items: baseline;
    border-bottom: var(--hairline) solid var(--line);
    padding: var(--s-half) 0;
  }
</style>
