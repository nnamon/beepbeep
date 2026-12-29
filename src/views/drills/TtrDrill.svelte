<script lang="ts">
  // Time to recognise: a character plays, then its name is spoken after a
  // delay. Type it before the voice. The delay tightens or relaxes to keep you
  // recognising about two-thirds, down to 0.3 s.
  import RoundEnd from '../../ui/RoundEnd.svelte';
  import { onDestroy } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import RoundLog from '../../ui/RoundLog.svelte';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import Button from '../../ui/Button.svelte';
  import Keyboard, { keysDrawn } from '../../ui/Keyboard.svelte';
  import TokenText from '../../ui/TokenText.svelte';
  import { engine } from '../../lib/audio/engine';
  import { say } from '../../lib/audio/speech';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import { signal } from '../../lib/state/signal.svelte';
  import { answer, currentLevel, playCw, receiveSpeeds, saveSession, stats, wait } from '../../lib/train/session';
  import { pickNext, type ItemStat } from '../../lib/train/srs';
  import { mulberry32, randomSeed, shuffle } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { href } from '../../lib/state/router.svelte';
  import { encodePart } from '../../lib/util/path';
  import { nameOf } from '../../lib/train/compare';
  import { displayToken } from '../../lib/morse/code';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';

  const MAX = 40;
  /** With spoken answers off there is no voice to beat, only the time. */
  const voiced = $derived(settings.voice !== 'off');
  const level = currentLevel();
  const rng = mulberry32(randomSeed());
  const practice = practiceClock();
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
  /** Your answer is in: until the last tone, and in strict mode until the next character. */
  let entered = $state('');
  /** The time each character was given, for the figure that is saved. */
  let times: number[] = [];
  let recent: number[] = [];
  let got = 0;
  let stopFlag = false;
  /** Bumped as each one starts and is answered, so the clock of an earlier one can't start the bar of the next. */
  let asked = 0;
  let pending: ((k: string) => void) | null = null;
  let map = new Map<string, ItemStat>();
  let last: string[] = [];

  // Pause: the one you were on plays again when you go on.
  let hold = $state(false);
  let release: (() => void) | null = null;
  function pause() {
    if (!running || hold) return;
    hold = true;
    practice.pause();
    engine.stopAll();
    pending?.('');
  }
  function resume() {
    if (!hold) return;
    hold = false;
    practice.touch();
    release?.();
    release = null;
  }

  // Find the keys: 5 characters to look for on the answer keys, with no sound and no time. Nothing is recorded.
  let finding = $state<string[]>([]);
  let foundWrong = $state('');
  function findKeys() {
    finding = Array.from({ length: Math.ceil(5 / level.known.length) }, () => shuffle(rng, level.known)).flat().slice(0, 5);
    foundWrong = '';
  }
  function find(k: string) {
    if (!k || k === 'DEL' || k === 'DONE') return;
    if (k !== finding[0]) return void (foundWrong = k);
    foundWrong = '';
    finding = finding.slice(1);
  }

  /** In LICW strict mode a change in the time would say how you did, so it shows only at the end. */
  let begun = $state(0);
  /** The time allowed now. In strict mode a new time starts with the next round, so the figure on screen is always the real one. */
  const allowed = $derived(running && strict() ? begun : delay);

  async function run() {
    if (running) return;
    finding = [];
    begun = delay;
    let redo = '';
    running = true;
    stopFlag = false;
    results = [];
    times = [];
    recent = [];
    practice.start();
    got = 0;
    map = await stats('rx:');
    if (stopFlag) return finish();
    void keepAwake(true);
    for (n = 0; n < MAX && !stopFlag; n++) {
      if (hold) await new Promise<void>((r) => (release = r));
      if (stopFlag) break;
      const ch = redo || pickNext(rng, level.known, new Map([...map].map(([k, v]) => [k.slice(3), v])), last);
      redo = '';
      last = [...last, ch].slice(-3);
      shown = '';
      outcome = '';
      entered = '';
      const sp = receiveSpeeds();
      const pb = await playCw(ch, { charWpm: sp.charWpm, plain: false });
      if (hold) {
        engine.stopAll();
        redo = ch;
        n--;
        continue;
      }
      const mine = ++asked;
      const time = allowed;
      const endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
      const key = await Promise.race([
        new Promise<string>((r) => (pending = r)),
        (async () => {
          // The time to answer, and the bar that shows it, start as the last tone ends.
          await wait(Math.max(0, endPerf - performance.now()));
          if (mine === asked && !stopFlag) counting = true;
          await wait(Math.max(0, endPerf + time * 1000 - performance.now()));
          return '';
        })(),
      ]);
      pending = null;
      asked++;
      counting = false;
      entered = hold ? '' : key;
      // Stopped or left: this one wasn't answered, so it isn't scored.
      if (stopFlag) break;
      if (hold) {
        redo = ch;
        n--;
        continue;
      }
      const ms = key ? Math.max(0, performance.now() - endPerf) : time * 1000;
      // Pressed while it was still sounding: the answer shows after the last tone.
      await wait(Math.max(0, endPerf - performance.now()));
      if (stopFlag) break;
      // Paused between the answer and the last tone: it plays again, and nothing is marked.
      if (hold) {
        redo = ch;
        n--;
        continue;
      }
      const right = key === ch;
      times.push(time);
      outcome = !key ? 'late' : right ? 'before' : 'wrong';
      pressed = key;
      practice.touch();
      results.push({ ch, outcome, pressed: key });
      // Strict mode: the voice names it, but nothing is shown until the end.
      if (!strict()) shown = ch;
      if (right) got++;
      await answer(map, `rx:${ch}`, right, ms, time * 1000, key && !right ? { want: ch, got: key } : undefined);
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
    entered = '';
    void keepAwake(false);
    settings.ttrDelay = delay;
    if (!n) return;
    void saveSession({
      mode: 'ttr',
      seconds: practice.seconds(),
      partial: results.length < MAX,
      sending: false,
      items: n,
      accuracy: n ? got / n : null,
      wpm: receiveSpeeds().charWpm,
      // What you had to answer in, not the time the next round starts with.
      ttrDelay: [...times].sort((a, b) => a - b)[times.length >> 1] ?? delay,
    });
  }

  const missed = $derived(running ? [] : [...new Set(results.filter((r) => r.outcome !== 'before').map((r) => r.ch))]);

  /** On a computer that types its answers, Pause and Stop sit in one row with Show on-screen keyboard. */
  const inline = $derived(!keysDrawn());

  function onkey(k: string) {
    if (pending && k.length && k !== 'DEL' && k !== 'DONE') pending(k);
  }

  function stop() {
    stopFlag = true;
    hold = false;
    release?.();
    release = null;
    pending?.('');
    engine.stopAll();
  }

  onDestroy(() => {
    stopFlag = true;
    release?.();
    pending?.('');
    engine.stopAll();
    signal.receiving = false;
    void keepAwake(false);
  });
</script>

{#snippet controls()}
  {#if hold}<Button kind="primary" onclick={resume}>Resume</Button>{:else}<Button onclick={pause}>Pause</Button>{/if}
  {#if !upright.current}<Button kind="quiet" onclick={stop} hint="Esc">Stop</Button>{/if}
{/snippet}

{#snippet beside()}
  {#if running}<RoundLog rows={results.map((r) => ({ sent: [{ t: r.ch, state: r.outcome === 'before' ? 'ok' : 'miss' }], got: r.pressed, says: r.outcome === 'late' ? 'too late' : undefined, ok: r.outcome === 'before' }))} />
  {:else}<div class="speed"><h2>Speed</h2><SpeedSteps overall={false} /></div>{/if}
{/snippet}

<DrillFrame
  title="Time to recognise (TTR)"
  eyebrow={running && upright.current ? level.name : `${level.name} · ${receiveSpeeds().charWpm} wpm characters`}
  count={running ? `${shown ? results.length : n + 1} / ${MAX}` : ''}
  running={running || finding.length > 0}
  answers={running || results.length ? results.map((r) => (strict() && running ? 'in' : r.outcome === 'before' ? 'ok' : 'miss')) : undefined}
  total={MAX}
  side={finding.length ? undefined : running ? (strict() ? undefined : beside) : results.length ? undefined : beside}
  sideFirst={!running}
  setup={!running && !results.length && !finding.length}
  chars={level.known}
  waiting={running && !shown}
  leave={running ? { label: 'Stop', onclick: stop } : finding.length ? { label: 'Stop', onclick: () => (finding = []) } : undefined}
>
  {#if finding.length}
    <div class="grow" aria-live="polite">
      <Display label="Find the keys" meta="{6 - finding.length} of 5">
        <TokenText tokens={[{ t: finding[0] }]} size="display" />
        <p class="muted">{foundWrong ? `You pressed ${nameOf(foundWrong)}. Press ${nameOf(finding[0])}.` : `Press ${nameOf(finding[0])} on ${keysDrawn() ? 'the keys below' : 'your keyboard'}.`}</p>
      </Display>
    </div>
    <Keyboard onkey={find} showDone={false} showSpace={false} showDel={false} keys={level.known} />
  {:else}
  <div class="row grow">
    <div class="delay">
      <span class="label">{voiced ? 'Time before the voice' : 'Time to answer'}</span>
      <p class="figure"><span class="num">{allowed.toFixed(2)}</span> s</p>
      <!-- Before a round, where the delay sits between 0.3 and 3 seconds. In one, it empties from the end of the character to the voice. -->
      <span class="scale" class:running aria-hidden="true"
        >{#if running}<span class:counting style:animation-duration="{allowed}s"></span>{:else}<span style:width="{((delay - 0.3) / 2.7) * 100}%"></span>{/if}</span
      >
    </div>
    {#if !running && !results.length}
      <div class="how">
        <p>Type each character before time runs out. {voiced ? 'A voice names it afterwards.' : strict() ? 'Your results appear at the end.' : 'Its name appears on screen afterwards.'}</p>
        <p class="muted">Your answer time includes finding the key, so you can try Find the keys first with no sound or timer.</p>
        <details>
          <summary>How the time changes</summary>
          <p class="muted">{strict() ? 'In strict mode the time stays fixed for the whole round, and adjusts for your next round once you have answered at least 8 characters (shorter above 80%, longer below 55%).' : 'After 8 answers, the time shortens if you get more than 80% of recent characters right, and lengthens below 55%.'}</p>
        </details>
      </div>
    {:else if !running}
      {#snippet review()}
        <ul class="list">
          {#each results as r, k (k)}
            <li><span class="mono {r.outcome === 'before' ? 'right' : 'wrong'}">{displayToken(r.ch)}</span><span class="muted">{r.outcome === 'before' ? 'In time' : r.outcome === 'late' ? 'Too late' : `You typed ${displayToken(r.pressed)}`}</span></li>
          {/each}
        </ul>
      {/snippet}
      <RoundEnd
        items={[{ label: 'Answered in time', value: `${results.filter((r) => r.outcome === 'before').length} of ${results.length}` }]}
        partial={results.length < MAX}
        again={{ label: 'Another round', onclick: () => void run() }}
        more={missed.length ? [{ label: missed.length === 1 ? 'Practise the missed character' : 'Practise the missed characters', href: href('practice', 'copy', 'only', ...missed.map(encodePart)) }] : []}
        {review}
        missed={missed.length > 0}
      />
    {:else}
    <div class="answer" aria-live="polite">
    <Display label={shown ? (outcome === 'before' ? 'Right' : outcome === 'late' ? 'Too late' : 'Missed') : hold ? 'Paused' : running ? entered ? 'Answer entered' : (counting ? 'Your answer' : 'Receiving') : ''} tone={shown ? (outcome === 'before' ? 'ok' : 'miss') : running ? 'rx' : ''} live={running && !shown && !hold && !counting} meta={running ? `${receiveSpeeds().charWpm} wpm` : ''}>
      {#if shown}
        <TokenText tokens={[{ t: shown, state: outcome === 'before' ? 'ok' : 'miss' }]} size="display" graded />
        <span class="muted">{outcome === 'before' ? 'You answered in time.' : outcome === 'late' ? 'Time ran out.' : `You typed ${displayToken(pressed)}.`}</span>
      {:else if hold}
        <span class="big">Paused</span>
        <span class="muted">If you haven't answered yet, the same character plays again when you resume.</span>
      {:else if entered}
        <TokenText tokens={[{ t: entered }]} size="display" />
        <span class="muted">{strict() ? 'Your results appear at the end.' : 'Your answer will be checked when the sound ends.'}</span>
      {:else if running}
        <span class="big">{counting ? 'Type the character' : 'Listen'}</span>
      {/if}
    </Display>
    </div>
    {/if}
  </div>
  {#if running}<Keyboard {onkey} showDone={false} showSpace={false} showDel={false} keys={level.known} disabled={hold} actions={inline ? controls : undefined} />{/if}
  {/if}

  {#snippet footer()}
    {#if finding.length}
      {#if !upright.current}<Button onclick={() => (finding = [])}>Stop</Button>{/if}
    {:else if running}
      {#if !inline}{@render controls()}{/if}
    {:else}
      {#if !results.length}<Button kind="primary" onclick={run} hint="Enter">Start</Button><Button onclick={findKeys}>Find the keys</Button>{/if}
    {/if}
  {/snippet}
</DrillFrame>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && running) {
      e.preventDefault();
      stop();
    } else if (e.key === 'Enter' && !running && !results.length && !finding.length && !forControl(e)) {
      e.preventDefault();
      void run();
    }
  }}
/>

<style>
  .speed {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .speed h2 {
    font-size: var(--size-m);
  }

  .list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr));
    gap: 0 var(--s-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .list li {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: var(--target-min);
    border-bottom: var(--hairline) solid var(--line);
  }

  .right,
  .wrong {
    min-width: 2ch;
    font-weight: var(--weight-strong);
  }

  .right {
    color: var(--ok);
  }

  .wrong {
    color: var(--fault);
  }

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

  /* An upright phone: the display takes the height left above the keys. */
  @media (max-width: 760px) and (min-height: 501px) {
    .answer {
      display: flex;
      flex: 1;
      flex-direction: column;
    }

    .answer :global(.display) {
      flex: 1;
    }
  }

  .how p {
    max-width: 56ch;
  }

  .how {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  summary {
    display: flex;
    align-items: center;
    min-height: var(--target);
    color: var(--muted);
    text-decoration: underline;
  }

  .big {
    color: var(--rx);
    font-size: var(--size-xl);
    font-weight: var(--weight-strong);
  }
</style>
