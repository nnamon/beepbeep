<script lang="ts">
  // Hear it, send it: the app sends a character or word, you send it straight
  // back. Sets alternate your comfortable speed and 4 wpm faster; on the LICW
  // track with lesson speeds on, every set uses the lesson's character speed.
  import { againKind } from '../../lib/state/today.svelte';
  import { onDestroy } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import Stepper from '../../ui/Stepper.svelte';
  import Steppers from '../../ui/Steppers.svelte';
  import Readout from '../../ui/Readout.svelte';
  import { follow, played } from '../../lib/audio/sounding.svelte';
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
  import { compareCopy, keyedMs } from '../../lib/train/scoring';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';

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
  /** After a miss it waits for you: go on, or try the same one again. The first try is the one that counts. */
  let decide: ((what: 'next' | 'again') => void) | null = null;
  /** You pressed Done instead of pausing. */
  let finished = false;
  let i = $state(0);
  let current = $state('');
  let lastResult: { want: string; got: string; ok: boolean; rows: RhythmRow[] } | null = $state(null);
  let results = $state<{ want: string; got: string; ok: boolean; wpm: number; marks: { start: number; end: number }[] }[]>([]);
  let stopFlag = false;
  const rng = mulberry32(randomSeed());
  const practice = practiceClock();

  const course = $derived(courseSpeedsInUse());
  const speedFor = (n: number) => (course ? receiveSpeeds().charWpm : settings.comfortWpm + (Math.floor(n / SET) % 2 === 1 ? 4 : 0));
  const total = SET * 2;
  /** How long you spent keying, in ms: from the first press of each answer to the last, never the waiting. */
  let keyed = 0;
  /** How long it waits for the first press, and the whole seconds left of the last 3. */
  const PATIENCE = 8000;
  let left = $state(0);
  /** Your key has been heard for this one. */
  let started = $state(false);
  /** Set on leaving: a start still waiting for the microphone gives up. */
  let gone = false;

  /** Waiting for the microphone: another Start (or Enter) does nothing until it is on. */
  let starting = false;

  // Pause: the one you were on plays again when you go on.
  let hold = $state(false);
  let release: (() => void) | null = null;
  function pause() {
    if (!running || hold) return;
    hold = true;
    practice.pause();
    engine.stopAll();
  }
  function resume() {
    if (!hold) return;
    hold = false;
    practice.touch();
    release?.();
    release = null;
  }
  /** Plays the one you are on; again from the start if you paused in it. */
  async function present(wpm: number) {
    do {
      if (hold) await new Promise<void>((r) => (release = r));
      if (stopFlag) return;
      phase = 'listen';
      const pb = await engine.playText(current, { charWpm: wpm, pitch: settings.pitch });
      if (hold) engine.stopAll();
      await pb.done;
    } while (hold && !stopFlag);
  }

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
    keyed = 0;
    practice.start();
    void keepAwake(true);
    const known = new Set(currentLevel().known);
    for (i = 0; i < total && !stopFlag; i++) {
      const wpm = speedFor(i);
      current = material === 'characters'
        ? items(rng, 'characters', known, 1)[0]
        : (items(rng, 'words', known, 1)[0] ?? items(rng, 'groups', known, 1)[0]);
      await present(wpm);
      if (stopFlag) break;
      let what: 'next' | 'again' = 'next';
      let first = true;
      do {
      phase = 'send';
      let got = await listen(wpm);
      while (hold && !stopFlag) {
        await present(wpm);
        if (stopFlag) break;
        phase = 'send';
        got = await listen(wpm);
      }
      keyed += got.keyed;
      if (stopFlag) break;
      practice.touch();
      const r = compareCopy(current, got.text);
      const ok = r.accuracy === 1 && textTokens(got.text).length === textTokens(current).length;
      if (first) {
        results.push({ want: current, got: got.text, ok, wpm, marks: got.marks });
        // No keying heard says nothing about how you send the character.
        if (got.text.trim()) void recordSend(current, got.text, [], got.chars);
      }
      first = false;
      const std = buildSchedule(current, { charWpm: wpm, leadIn: 0, tail: 0 });
      lastResult = {
        want: current,
        got: got.text,
        ok,
        rows: [
          { label: 'Yours', marks: got.marks, tone: 'tx' },
          { label: 'Standard', marks: std.marks, style: 'outline' },
        ],
      };
      phase = 'shown';
      if (ok || strict()) await wait(700);
      what = ok || strict() || stopFlag ? 'next' : await new Promise((r) => (decide = r));
      decide = null;
      } while (what === 'again' && !stopFlag);
      if (stopFlag) break;
    }
    finish();
  }

  function go(what: 'next' | 'again') {
    engine.stopAll();
    decide?.(what);
  }

  /** The one just played, again: its standard rhythm is underlined as it sounds. */
  async function hearAgain() {
    if (!lastResult) return;
    engine.stopAll();
    follow('std', await engine.playText(lastResult.want, { charWpm: speedFor(i), pitch: settings.pitch }));
  }

  function hearSpeed() {
    engine.stopAll();
    void engine.playText('PARIS', { charWpm: speedFor(0), pitch: settings.pitch });
  }

  /** Listens until a pause after your sending. If nothing is sent for 8 seconds it stops waiting. Once you start, only a pause or Done ends it. */
  async function listen(wpm: number): Promise<{ text: string; marks: { start: number; end: number }[]; chars: DecodedChar[]; keyed: number }> {
    let from = 0;
    let last = 0;
    finished = false;
    started = false;
    let began = Infinity;
    const live = new LiveDecoder({
      source: sendInput(),
      charWpm: wpm,
      pitch: settings.pitch,
      onKey: () => {
        last = performance.now();
        from ||= last;
        started = true;
        left = 0;
      },
    });
    await live.start();
    listening = live;
    // The time to start sending runs from when BeepBeep can hear it.
    began = performance.now();
    await waitUntil(
      () => {
        if (stopFlag || finished || hold) return true;
        if (last) return performance.now() - last > gapMs(wpm);
        const wait = PATIENCE - (performance.now() - began);
        left = wait <= 3000 ? Math.max(0, Math.ceil(wait / 1000)) : 0;
        return wait <= 0;
      },
    );
    left = 0;
    live.flush();
    await live.settle();
    live.stop();
    listening = null;
    return { text: live.text, marks: live.marks, chars: live.chars, keyed: keyedMs(from, last) };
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
        seconds: practice.seconds(),
        partial: results.length < total,
        sendSeconds: Math.round(keyed / 1000),
        sending: true,
        items: results.length,
        accuracy: results.filter((r) => r.ok).length / results.length,
        wpm: speedFor(0),
      });
    }
  }

  function stop() {
    stopFlag = true;
    hold = false;
    release?.();
    release = null;
    decide?.('next');
    engine.stopAll();
  }

  onDestroy(() => {
    gone = true;
    stopFlag = true;
    release?.();
    decide?.('next');
    engine.stopAll();
    void keepAwake(false);
  });

  const hasWords = $derived(items(mulberry32(1), 'words', new Set(currentLevel().known), 1).length > 0);
  const toks = (s: string): Tok[] => textTokens(s).map((t) => ({ t }));
  const done = $derived(!running && results.length > 0);
</script>

{#snippet speed()}
  <div class="speed">
    <h2>Speed</h2>
    <Steppers onhear={hearSpeed}><Stepper label={course ? 'Character speed' : 'Comfort speed'} name="comfort" value={speedFor(0)} min={5} max={45} locked={course} onstep={(d) => (settings.comfortWpm += d)} /></Steppers>
    <p class="muted small">{course ? 'Your lesson sets this speed.' : 'Comfort session uses this speed too.'}</p>
  </div>
{/snippet}

<DrillFrame
  title="Hear it, send it"
  eyebrow={running && upright.current ? currentLevel().name : course ? `${currentLevel().name} · ${speedFor(0)} wpm` : `${currentLevel().name} · ${running ? speedFor(i) : `${settings.comfortWpm}, then ${settings.comfortWpm + 4}`} wpm`}
  count={running ? `${Math.min(i + 1, total)} / ${total}` : ''}
  {running}
  answers={running || done ? results.map((r) => (strict() && running ? 'in' : r.ok ? 'ok' : 'miss')) : undefined}
  {total}
  setup={!running && !done}
  chars={material === 'characters' ? currentLevel().known : undefined}
  waiting={running && phase !== 'shown'}
  leave={running ? { label: 'Stop', onclick: stop } : undefined}
  review={running && phase === 'shown' && !!lastResult && !lastResult.ok && !strict()}
  side={!running && !done ? speed : undefined}
  sideFirst
>
  {#if !running && !done}
    <div class="intro">
      <Segmented label="Material" bind:value={material} options={[{ value: 'characters', label: 'Characters' }, { value: 'words', label: 'Words' }]} />
      <p class="muted">
        Listen to each character or word, then send it back. Start within 8 seconds. When you finish, stop sending or press Done.
        {strict() ? 'In strict mode you see what BeepBeep read at the end of the round.' : 'BeepBeep then shows what it read.'} {course ? '' : `The first ${SET} play at ${settings.comfortWpm} wpm and the next ${SET} at ${settings.comfortWpm + 4} wpm.`}
      </p>
      {#if material === 'words' && !hasWords}<p class="muted">No words use only your lesson's characters yet. You will hear groups of characters instead.</p>{/if}
      <InputHelp />
    </div>
  {:else if running}
    <div class="stage" aria-live="polite">
      {#if hold}
        <Display label="Paused"><p class="cue">Paused</p><p class="muted">Press Resume to hear the same sound and start this answer again.</p></Display>
      {:else if phase === 'listen'}
        <Display label="Receiving" tone="rx" live meta="{speedFor(i)} wpm"><p class="cue rx">Listen</p></Display>
      {:else if phase === 'send'}
        {#snippet tape()}<KeyTape live={() => listening} />{/snippet}
        <Display foot={strict() ? undefined : tape} label={started ? 'Sending' : 'Start sending'} tone="tx" live={signal.keyDown} meta={left ? `${left} ${left === 1 ? 'second' : 'seconds'} left` : `${speedFor(i)} wpm`}><p class="cue tx">{started ? 'Sending' : 'Send it back'}</p><p class="muted small">BeepBeep checks your answer after {(gapMs(speedFor(i)) / 1000).toFixed(1)} seconds of silence.</p></Display>
      {:else if lastResult}
        {#if strict()}
          <Display><p class="cue muted">Next</p></Display>
        {:else}
          {#snippet rhythm()}<RhythmView rows={lastResult!.rows.map((r, k) => (k ? { ...r, played: played('std') } : r))} />{/snippet}
          <Display foot={lastResult.ok ? undefined : rhythm} label={lastResult.ok ? 'Right' : 'BeepBeep read'} tone={lastResult.ok ? 'ok' : 'miss'}>
            {#if lastResult.got}<Compare want={lastResult.want} got={lastResult.got} how="sent" />
              {#if !lastResult.ok}<p class="muted small">Your first answer is the one that counts.</p>{/if}
            {:else}
              <p>BeepBeep didn't read any Morse.</p>
              <p class="muted">It was <span class="mono">{toks(lastResult.want).map((t) => displayToken(t.t)).join('')}</span></p>
            {/if}
          </Display>
        {/if}
      {/if}
    </div>
  {:else}
    <div class="summary">
      <Readout big items={[{ label: 'Read as sent', value: `${results.filter((r) => r.ok).length} of ${results.length}`, tone: results.every((r) => r.ok) ? 'ok' : '' }]} />
      <p>BeepBeep read {results.filter((r) => r.ok).length} of your {results.length} {results.length === 1 ? 'reply' : 'replies'} correctly.</p>
      <ul class="list">
        {#each results as r, k (k)}
          <li>
            <span class="num muted">{r.wpm}</span>
            <TokenText tokens={toks(r.want)} size="m" />
            <span class={r.ok ? 'right' : 'wrong'}>{r.ok ? 'Right' : r.got ? `BeepBeep read ${toks(r.got).map((t) => displayToken(t.t)).join('')}` : 'BeepBeep heard no Morse'}</span>
            <span class="replays">
              {#if r.marks.length}<button type="button" onclick={() => playMarks(r.marks)}>Replay mine</button>{/if}
              <button type="button" onclick={() => engine.playText(r.want, { charWpm: r.wpm, pitch: settings.pitch })}>Play standard</button>
            </span>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  {#snippet footer()}
    {#if running}
      {#if phase === 'shown' && lastResult && !lastResult.ok && !strict()}
        <Button kind="primary" onclick={() => go('next')} hint="Enter">Next</Button>
        <Button onclick={() => go('again')} hint="A">Send it again</Button>
        <Button onclick={hearAgain} hint="R">Hear it again</Button>
      {:else if hold}<Button kind="primary" onclick={resume}>Resume</Button>
      {:else}
        {#if phase === 'send'}<Button kind="primary" onclick={() => (finished = true)} hint="Enter">Done</Button>{/if}
        {#if phase !== 'shown'}<Button onclick={pause}>Pause</Button>{/if}
      {/if}
      {#if !upright.current}<Button kind="quiet" onclick={stop} hint="Esc">Stop</Button>{/if}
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
    } else if (e.key === 'Enter' && running && phase === 'send' && !hold && !e.repeat && !forControl(e)) {
      e.preventDefault();
      finished = true;
    } else if (decide && lastResult && !forControl(e) && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === 'Enter') {
        e.preventDefault();
        go('next');
      } else if (e.key.toLowerCase() === 'a') go('again');
      else if (e.key.toLowerCase() === 'r') void hearAgain();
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

  .speed {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .speed h2 {
    font-size: var(--size-m);
  }

  .small {
    font-size: var(--size-s);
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
