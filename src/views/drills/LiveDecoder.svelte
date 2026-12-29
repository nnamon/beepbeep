<script lang="ts">
  // Free practice scope: key anything and watch your own sending decoded live,
  // with its rhythm drawn to scale above the standard and a timing note that
  // updates as you go. In LICW strict mode the text shows only when you pause
  // (or press Done sending), and there are no rhythm bars.
  import { onDestroy } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import KeyTape from '../../ui/KeyTape.svelte';
  import Button from '../../ui/Button.svelte';
  import TokenText, { type Tok } from '../../ui/TokenText.svelte';
  import RhythmView, { type RhythmRow } from '../../ui/RhythmView.svelte';
  import FistPanel from '../../ui/FistPanel.svelte';
  import InputHelp from '../../ui/InputHelp.svelte';
  import Inspect from '../../ui/Inspect.svelte';
  import { LiveDecoder } from '../../lib/audio/live';
  import type { DecoderOutput } from '../../lib/decoder/decoder';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import { displayToken } from '../../lib/morse/code';
  import { notify, signal, touchKeyArea, startMic } from '../../lib/state/signal.svelte';
  import { analyseFist, type FistReport } from '../../lib/train/fist';
  import { oneNote } from '../../lib/train/scoring';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';
  import { followInput, keepSend, saveSession, sendInput } from '../../lib/train/session';

  // The touch key pad stays in place while this screen is open.
  $effect(() => touchKeyArea());
  // Switching input while sending (Use the touch key) moves the decoder over at once.
  $effect(() => {
    void settings.input;
    void followInput(live);
  });

  let live: LiveDecoder | null = null;
  let running = $state(false);
  let tokens = $state<Tok[]>([]);
  let rows = $state<RhythmRow[]>([]);
  // Strict mode: tokens before this index are revealed (the finished overs).
  let revealed = $state(0);
  const ROWS_AFTER = 1200;
  let rowTimer: ReturnType<typeof setTimeout> | null = null;
  let overTimer: ReturnType<typeof setTimeout> | null = null;
  let report = $state<FistReport | null>(null);
  let note = $state('');
  let inspecting = $state<{ start: number; end: number }[] | null>(null);
  const practice = practiceClock();
  const shown = $derived(strict() ? tokens.slice(0, revealed) : tokens);

  let starting = false;

  async function start() {
    if (running || starting) return;
    starting = true;
    try {
      await begin();
    } finally {
      starting = false;
    }
  }

  /** Set on leaving: a start still waiting for the microphone gives up. */
  let gone = false;

  async function begin() {
    if (settings.input === 'mic' && !signal.micOn) {
      const ok = await startMic();
      if (!ok || gone) return;
    }
    live = new LiveDecoder({
      source: sendInput(),
      charWpm: settings.sendWpm,
      pitch: settings.pitch,
      // Shown re-decoded with what has been learned so far, so early letters settle as you key.
      onOutput: () => {
        const n = ++req;
        void live?.settled().then((o) => {
          if (n === req && live) tokens = render(o);
        });
        signal.wpm = live?.decoder.wpm ?? 0;
        // Timing feedback as you go, not only when you finish (not in strict mode).
        if (live && !strict()) {
          report = analyseFist(live.outputs);
          note = oneNote(report, [], settings.sendTolerance);
        }
      },
      onKey: (down) => {
        practice.touch();
        if (overTimer) clearTimeout(overTimer);
        overTimer = null;
        if (rowTimer) clearTimeout(rowTimer);
        if (!down && live) {
          // The tape moves as you key; the comparison with standard timing waits for a pause.
          if (!strict()) rowTimer = setTimeout(() => (rows = rhythmRows()), ROWS_AFTER);
          signal.wpm = live.decoder.wpm;
          if (strict()) overTimer = setTimeout(endOver, settings.overTimeout * 1000);
        }
      },
    });
    await live.start();
    if (gone) {
      live.stop();
      return;
    }
    running = true;
    practice.start();
    void keepAwake(true);
  }

  let req = 0;

  async function stop() {
    if (live) {
      const l = live;
      await endOver();
      // Left while the last over was being read: leaving saved it.
      if (live !== l) return;
      live.stop();
      save(live, report);
    }
    live = null;
    running = false;
    void keepAwake(false);
  }

  /** Records the session. Nothing sent: nothing to record. */
  function save(l: LiveDecoder, fist: FistReport | null) {
    if (!l.chars.length) return;
    void saveSession({
      mode: 'live',
      seconds: practice.seconds(),
      sending: true,
      items: l.chars.length,
      accuracy: null,
      wpm: settings.sendWpm,
      sentWpm: fist?.wpm,
      fist,
    });
  }

  function rhythmRows(): RhythmRow[] {
    if (!live) return [];
    const r = live.recentRhythm(20);
    return r.standard.length
      ? [{ label: 'Yours', marks: r.yours, tone: 'tx' }, { label: 'Standard', marks: r.standard, style: 'outline' }]
      : [{ label: 'Yours', marks: r.yours, tone: 'tx' }];
  }

  function render(outs: DecoderOutput[]): Tok[] {
    const toks: Tok[] = outs.map((o) => {
      if (o.kind === 'space') return { t: ' ' };
      if (o.char.token) return { t: o.char.token, state: 'ok' };
      const m = o.char.marks.map((x) => ({ start: x.start, end: x.end }));
      return { t: '⁇', state: 'unknown', onclick: () => (inspecting = m) };
    });
    const out = toks.slice(-400);
    revealed = Math.min(revealed, out.length);
    return out;
  }

  async function endOver() {
    if (overTimer) clearTimeout(overTimer);
    overTimer = null;
    if (!live) return;
    live.flush();
    req++;
    tokens = render(await live.settle());
    if (!live) return;
    report = analyseFist(live.outputs);
    note = oneNote(report, [], settings.sendTolerance);
    revealed = tokens.length;
    if (!strict()) rows = rhythmRows();
    void keepSend(live.text, live.marks);
  }

  let copied = $state(false);
  /** What BeepBeep read, as plain text: ○ where it could not read a character. */
  async function copy() {
    const text = shown.map((t) => (t.state === 'unknown' ? '○' : displayToken(t.t))).join('').trim();
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      notify("The text couldn't be copied. Select it on the screen and copy it from there.");
    }
  }

  function clear() {
    tokens = [];
    rows = [];
    revealed = 0;
    report = null;
    note = '';
    inspecting = null;
    live?.resetOver();
  }

  onDestroy(() => {
    gone = true;
    if (rowTimer) clearTimeout(rowTimer);
    if (overTimer) clearTimeout(overTimer);
    // Left by a link without Stop: the session is saved as Stop saves it.
    if (live) {
      const l = live;
      live = null;
      l.stop();
      l.flush();
      save(l, analyseFist(l.outputs) ?? report);
    }
    void keepAwake(false);
  });
</script>

{#snippet tape()}<KeyTape live={() => live} />{/snippet}

<DrillFrame title="Live decoder" eyebrow={strict() ? 'Text appears after you pause' : 'Text appears as you send'} {running} setup={!running} leave={running ? { label: 'Stop', onclick: stop } : undefined}>
  <Display foot={running && !strict() ? tape : undefined} label={running ? (strict() ? 'Listening to your key' : 'Decoded') : 'Not started'} tone={running ? 'tx' : ''} live={running && signal.keyDown} meta={running && report ? `${report.wpm.toFixed(0)} wpm` : ''} align="start">
  <div class="screen" aria-live="polite">
    {#if shown.length}
      <TokenText tokens={shown} size="xl" label="Decoded sending" />
    {:else}
      <p class="muted placeholder">
        {running ? (strict() ? `Your text appears after ${settings.overTimeout} seconds of silence, or when you press Done sending.` : 'Start sending; decoded text appears here.') : 'Press Start to listen to your key.'}
      </p>
    {/if}
  </div>
  </Display>
  {#if inspecting}<Inspect marks={inspecting} onclose={() => (inspecting = null)} />{/if}
  {#if rows.length && rows[0].marks.length && !strict()}
    <div class="rhythm">
      <span class="label">Rhythm of your last {rows[0].marks.length} dits and dahs</span>
      <RhythmView {rows} />
    </div>
  {/if}
  <InputHelp />

  {#snippet side()}
    <FistPanel {report} {note} />
  {/snippet}

  {#snippet footer()}
    {#if running}
      <Button onclick={endOver}>Done sending</Button>
      {#if !upright.current}<Button kind="quiet" onclick={stop} hint="Esc">Stop</Button>{/if}
    {:else}
      <Button kind="primary" onclick={start} hint="Enter" disabled={signal.starting}>Start</Button>
    {/if}
    {#if shown.length}<Button onclick={copy}>{copied ? 'Copied' : 'Copy text'}</Button>{/if}
    {#if running || tokens.length}<Button kind="quiet" onclick={clear}>Clear</Button>{/if}
  {/snippet}
</DrillFrame>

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

<style>
  .screen {
    min-height: 144px;
  }

  .placeholder {
    font-size: var(--size-l);
  }

  .rhythm {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
</style>
