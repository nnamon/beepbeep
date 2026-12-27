<script module lang="ts">
  import { createRadioSource } from '../lib/radio/create';
  import { Transcript } from '../lib/radio/transcript';
  import type { RadioSignal } from '../lib/radio/source';
  import { holdReload } from '../lib/state/update';

  // One source for the page: what was heard stays while you visit other
  // screens, until the page reloads. Leaving the screen stops the listening.
  const source = createRadioSource();
  const transcript = new Transcript();
  let latest: RadioSignal[] = [];
  const watchers = new Set<(list: RadioSignal[], added: Map<number, string>) => void>();
  source.subscribe((list) => {
    latest = list;
    const added = transcript.update(list, Date.now());
    // The text lives only in this page's memory: an app update must not reload it away.
    holdReload('radio', transcript.size > 0);
    for (const w of watchers) w(list, added);
  });

  /** The signal you chose to follow (null: the one sending), and the one followed for you. Kept while you are elsewhere. */
  let keptChoice: number | null = null;
  let keptAuto: number | null = null;
</script>

<script lang="ts">
  // Leave the app listening to a radio: every signal it decodes, one followed
  // in large text, the others listed by pitch. Nothing here keys or plays.
  import { onDestroy, tick } from 'svelte';
  import BandScope from '../ui/BandScope.svelte';
  import Button from '../ui/Button.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Select from '../ui/Select.svelte';
  import { engine } from '../lib/audio/engine';
  import { settings } from '../lib/state/settings.svelte';
  import { micError, signal, stopMic } from '../lib/state/signal.svelte';
  import { ending, fileName, parts, readable } from '../lib/radio/transcript';
  import { keepAwake } from '../lib/util/wakelock';
  import { forControl, inField } from '../lib/util/keys';

  /** Not heard for this long: shown as quiet, ms. */
  const QUIET_MS = 30_000;
  /** The signal followed for you stays followed this long after its last sound, ms (an over ends after 3 seconds of silence). */
  const STAY_MS = 5_000;
  /** Clear asks first when there is at least this much text. */
  const ASK_CHARS = 200;
  /** Lines kept in the screen readers' log of new words. */
  const SAID_KEEP = 20;
  /** A saved file's link is let go this long after Save, ms: Safari on an iPhone may still be asking whether to download it. */
  const SAVE_URL_MS = 5 * 60_000;

  let signals = $state.raw<RadioSignal[]>(latest);
  let total = $state(transcript.size);
  /** Signals whose text Save would write: those listed, and those no longer listed. */
  let inSave = $state(transcript.signals);
  let chosen = $state<number | null>(keptChoice);
  let auto = $state<number | null>(keptAuto);
  let listening = $state(false);
  let starting = $state(false);
  let error = $state('');
  let notice = $state('');
  let now = $state(performance.now());

  // The text box: newest at the bottom, kept in view unless you scroll up to read.
  let box = $state<HTMLElement | null>(null);
  let stick = $state(true);

  // On a phone the advice is to move the phone; on a computer, the computer.
  const device = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer';
  const secure = engine.micSupported;

  /**
   * The followed signal stays while it sends and a few seconds after; then the one heard last.
   * While you are scrolled up to read, it stays: the text you are reading doesn't change under you.
   */
  function pickAuto(list: RadioSignal[], t: number) {
    const cur = list.find((s) => s.id === auto);
    if (cur && (!stick || cur.keying || t - cur.lastHeard < STAY_MS)) return;
    auto = (list.find((s) => s.keying) ?? list[0])?.id ?? null;
  }

  // New words of the followed signal, for screen readers: a line each time some are written, so a
  // word that repeats is said again. The pitch is said when the followed signal changes.
  let said = $state<{ n: number; text: string }[]>([]);
  let saidCount = 0;
  let saidId: number | null = null;
  /** Decoded text as a screen reader should say it: prosigns as their letters, an unreadable sound in words, on one line. */
  const spoken = (text: string) =>
    text
      .replace(/<([A-Z0-9]{2,})>/g, '$1')
      .replaceAll('⁇', ' unreadable character ')
      .replace(/\s+/g, ' ')
      .trim();
  function say(text: string) {
    said = [...said.slice(1 - SAID_KEEP), { n: ++saidCount, text }];
  }

  /** The id of the listed signal whose row has keyboard focus, if any. */
  function focusedRow(): number | null {
    const id = (document.activeElement as HTMLElement | null)?.dataset?.signal;
    return id === undefined ? null : Number(id);
  }

  /** Focus on a row that went from the list: to the text box if its signal is followed now, else to the list. */
  function keepFocus(row: number) {
    void tick().then(() => {
      const a = document.activeElement;
      if (a && a !== document.body) return;
      const next = document.querySelector(`[data-signal="${tabStop}"]`) as HTMLElement | null;
      if (followed?.id === row || !next) box?.focus();
      else next.focus();
    });
  }

  function onSignals(list: RadioSignal[], added: Map<number, string>) {
    const t = performance.now();
    const row = focusedRow();
    now = t;
    signals = list;
    total = transcript.size;
    inSave = transcript.signals;
    if (chosen !== null && !list.some((s) => s.id === chosen)) chosen = null;
    pickAuto(list, t);
    const id = chosen ?? auto;
    const f = list.find((s) => s.id === id);
    const more = id === null ? '' : spoken(added.get(id) ?? '');
    if (more && f) {
      say(id === saidId ? more : `Following the signal at ${Math.round(f.pitch)} Hz: ${more}`);
      saidId = id;
    }
    if (row !== null) keepFocus(row);
  }
  watchers.add(onSignals);
  pickAuto(latest, performance.now());

  const followed = $derived(signals.find((s) => s.id === (chosen ?? auto)) ?? null);
  /** Signals whose markers were too close together when one was pressed. */
  let near = $state<number[]>([]);
  const choices = $derived(signals.filter((s) => near.includes(s.id)).sort((a, b) => a.pitch - b.pitch));
  // Listed by pitch, low to high, so rows stay put as signals come and go.
  const others = $derived(signals.filter((s) => s.id !== followed?.id).sort((a, b) => a.pitch - b.pitch));
  /** Signals whose text is kept for Save but which are no longer listed (only the 20 that stopped last are). */
  const unlisted = $derived(Math.max(0, inSave - signals.filter((s) => s.text || s.pending).length));
  // The followed signal's text and the words still being read, in lines. The last of those words
  // may still change, so it is shown fainter. The words still being read start with their own
  // space or line break.
  const view = $derived.by(() => {
    if (!followed) return { lines: [] as string[], last: '' };
    const p = followed.pending;
    const cut = Math.max(p.lastIndexOf(' '), p.lastIndexOf('\n')) + 1;
    return { lines: `${followed.text}${p.slice(0, cut)}`.split('\n'), last: p.slice(cut) };
  });

  const quiet = (s: RadioSignal) => !s.keying && now - s.lastHeard >= QUIET_MS;
  const speed = (s: RadioSignal) => (s.wpm ? `${Math.round(s.wpm)} wpm` : 'speed not known yet');
  const strength = (s: RadioSignal) => (s.snr <= 0 ? '' : `strength: ${s.snr >= 35 ? 'strong' : s.snr >= 20 ? 'fair' : 'weak'}`);

  const tickTimer = setInterval(() => {
    now = performance.now();
    // iOS pauses all audio for a call, or for another app taking the sound: listening has stopped, so say so.
    if (listening && engine.ctx && engine.ctx.state !== 'running') {
      stop();
      error =
        'Audio was interrupted (by a call, another app or screen lock), so listening stopped. Press Start to listen again.';
    }
  }, 1000);
  // A microphone unplugged while listening is off (signal.micOn): listening has stopped, so say so.
  $effect(() => {
    if (listening && !signal.micOn) {
      stop();
      error = 'The microphone disconnected, so listening stopped. Press Start to listen again.';
    }
  });

  // Radio uses the microphone only while it listens. One left on by another screen (Setup, or a
  // start the browser answered late) is let go at once: the signal bar then shows no pitch from
  // the detector for your own key, and Start opens the device chosen here.
  $effect(() => {
    if (signal.micOn && !listening && !starting) stopMic();
  });

  /** Set on leaving: a start still waiting for the microphone gives up. */
  let gone = false;

  async function start() {
    if (listening || starting) return;
    starting = true;
    error = '';
    notice = '';
    try {
      // Radio's own audio first: if it doesn't load, the microphone isn't the problem.
      try {
        await engine.prepareRadio();
      } catch {
        error = "Radio couldn't start listening. Reload the page and press Start again.";
        return;
      }
      if (signal.micOn) stopMic();
      await source.start();
      if (gone) {
        source.stop();
        return;
      }
      listening = true;
      void keepAwake(true);
      void listDevices();
    } catch (err) {
      error = micError(err);
    } finally {
      starting = false;
    }
  }

  // A cable from the radio may come in on another device than the browser's choice. The browser
  // names its devices only once the microphone has been allowed, so unnamed ones are not offered.
  // Chrome also lists the usual device a second time, as "Default - …" (and on Windows as
  // "Communications - …"): the first option stands for it.
  let devices = $state<{ value: string; label: string }[]>([]);
  /** While listening, the device list shows only after Change device. */
  let changing = $state(false);
  let sizing = $state(false);
  async function listDevices() {
    const all = await engine.inputDevices().catch(() => []);
    if (!gone)
      devices = all
        .filter((d) => d.label && d.deviceId !== 'default' && d.deviceId !== 'communications')
        .map((d) => ({ value: d.deviceId, label: d.label }));
  }
  void listDevices();

  async function changeDevice(id: string) {
    settings.micDeviceId = id;
    changing = false;
    if (!listening) return;
    stop();
    await start();
  }

  function stop() {
    if (!listening) return;
    source.stop();
    // The radio may have been on for hours: the microphone is let go at once.
    stopMic();
    listening = false;
    void keepAwake(false);
  }

  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  function tell(text: string) {
    notice = text;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice = ''), 6000);
  }

  /** Copy text says so on the button itself for 2 seconds. */
  let copied = $state(false);
  async function copy() {
    if (!followed) return;
    const pitch = Math.round(followed.pitch);
    try {
      await navigator.clipboard.writeText(readable(`${followed.text}${followed.pending}`.trim()));
      copied = true;
      setTimeout(() => (copied = false), 2000);
      tell(`Copied the text of the signal at ${pitch} Hz.`);
    } catch {
      tell('The text could not be copied to the clipboard. Select it manually, or use Save all signals.');
    }
  }

  /** The last saved file's link: let go at the next Save, or a few minutes later. */
  let savedUrl: string | null = null;
  function save() {
    const when = new Date();
    const name = fileName(when);
    const url = URL.createObjectURL(new Blob([transcript.file(when)], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    if (savedUrl) URL.revokeObjectURL(savedUrl);
    savedUrl = url;
    setTimeout(() => {
      if (savedUrl !== url) return;
      URL.revokeObjectURL(url);
      savedUrl = null;
    }, SAVE_URL_MS);
    // The browser may still ask where to save it, or the person may say no: it is handed over, not known to be saved.
    tell(`BeepBeep has prepared ${name}, with the time of every line. Check your downloads.`);
  }

  /** What Clear will remove, in a question for the browser's confirm box. */
  function clearQuestion(): string {
    const listed = signals.length;
    const chars = `${total.toLocaleString('en-GB')} characters will be lost (use Save all signals first if you want to keep them).`;
    if (!unlisted) return listed === 1 ? `Clear this signal and its text? ${chars}` : `Clear all ${listed} signals and their text? ${chars}`;
    const old = unlisted === 1 ? '1 earlier signal is no longer listed, but its text is still in Save all signals.' : `${unlisted} earlier signals are no longer listed, but their text is still in Save all signals.`;
    return `Clear all ${listed + unlisted} signals (${listed} listed)? ${old} ${chars}`;
  }

  function clear() {
    if (total >= ASK_CHARS && !confirm(clearQuestion())) return;
    // The text kept for Save first: when the source then tells the screen, nothing is left to hold an app update off.
    transcript.clear();
    source.clear();
    total = 0;
    inSave = 0;
    chosen = null;
    auto = null;
    said = [];
    saidId = null;
    tell('All decoded text has been cleared.');
    // Clear and the signals go from the screen: the keyboard goes on from Start or Stop.
    void tick().then(() => {
      const a = document.activeElement as HTMLButtonElement | null;
      if (!a || a === document.body || a.disabled) (topRow?.querySelector('button') as HTMLElement | null)?.focus();
    });
  }
  let topRow = $state<HTMLElement | null>(null);

  /** Follows a signal you chose; the text box takes focus, since the row you pressed moves up into it. */
  function follow(id: number) {
    chosen = id;
    void tick().then(() => box?.focus());
  }

  /** Back to the signal that is sending; the button goes, and the text box takes focus. */
  function followSending() {
    chosen = null;
    pickAuto(signals, performance.now());
    void tick().then(() => box?.focus());
  }

  let lastTop = 0;
  function onScroll() {
    if (!box) return;
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 24;
    if (atEnd && !stick) {
      stick = true;
      pickAuto(signals, performance.now());
    } else if (!atEnd && box.scrollTop < lastTop) stick = false;
    lastTop = box.scrollTop;
  }
  let shownId: number | null = null;
  $effect(() => {
    const id = followed?.id ?? null;
    if (id !== shownId) {
      shownId = id;
      stick = true;
    }
  });
  $effect(() => {
    void followed?.text;
    void followed?.pending;
    if (stick && box) box.scrollTop = box.scrollHeight;
  });
  // The box changes size (a phone turned on its side, Show newest coming or going): the newest line stays in view.
  $effect(() => {
    const b = box;
    if (!b || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => {
      if (stick) b.scrollTop = b.scrollHeight;
    });
    watch.observe(b);
    return () => watch.disconnect();
  });
  function toNewest() {
    stick = true;
    pickAuto(signals, performance.now());
    box?.focus();
  }

  // Arrow keys move through the list; Enter or Space on a row follows it.
  let focusId = $state<number | null>(null);
  const tabStop = $derived(others.some((s) => s.id === focusId) ? focusId : (others[0]?.id ?? null));
  function onListKey(e: KeyboardEvent) {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(e.key) || !others.length) return;
    e.preventDefault();
    const at = Math.max(0, others.findIndex((s) => s.id === tabStop));
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? others.length - 1 : Math.min(others.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)));
    focusId = others[to].id;
    void tick().then(() => (document.querySelector(`[data-signal="${focusId}"]`) as HTMLElement | null)?.focus());
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && listening && !inField(e)) {
      e.preventDefault();
      stop();
    } else if (e.key === 'Enter' && !listening && !forControl(e) && secure) {
      e.preventDefault();
      void start();
    }
  }

  onDestroy(() => {
    gone = true;
    watchers.delete(onSignals);
    clearInterval(tickTimer);
    if (noticeTimer) clearTimeout(noticeTimer);
    keptChoice = chosen;
    keptAuto = auto;
    // Left by a link: listening stops. The app lets the microphone go about 10 seconds later.
    if (listening) source.stop();
    void keepAwake(false);
  });

  // Copy text acts on the followed signal's text: enabled once it has any.
  const hasAny = $derived(!!followed && !!(followed.text || followed.pending));

  const status = $derived(
    error || notice || (!listening && !starting && total > 0 ? 'Listening stopped. Press Start to listen again.' : ''),
  );
</script>

<svelte:window onkeydown={onKey} />

<section class="radio">
  <div class="top" class:before={!listening && !starting && !followed} bind:this={topRow}>
    <h1>Radio</h1>
    <Button kind={listening ? 'secondary' : 'primary'} onclick={() => (listening ? stop() : void start())} disabled={starting || (!listening && !secure)} hint={listening ? 'Esc' : 'Enter'}
      >{listening ? 'Stop' : 'Start'}</Button
    >
    {#if !listening && !starting && !followed}
      <p>Connect your radio's audio to the microphone, or put your {device} near the speaker. Then press Start to read the Morse as it arrives.</p>
    {/if}
  </div>

  {#if !secure}
    <p class="warn">Open BeepBeep over HTTPS to use the microphone.</p>
  {/if}
  <p class="status" class:warn={!!error} role="status">{status}</p>

  {#if listening || !followed}
    <BandScope idle={!listening} {signals} followed={followed?.id ?? null} {quiet} onfollow={(id) => { near = []; follow(id); }} onchoose={(ids) => (near = ids)} />
    {#if choices.length}
      <!-- Markers too close together to press one: the ones under the finger, as a list. -->
      <div class="near" role="group" aria-labelledby="near-heading">
        <div class="side-head"><h2 id="near-heading">Choose a signal</h2><Button kind="quiet" onclick={() => (near = [])}>Cancel</Button></div>
        <ul class="list" role="list">
          {#each choices as s (s.id)}
            <li>
              <button type="button" class="row" onclick={() => { near = []; follow(s.id); }}>
                <span class="row-top"><span class="led" class:on={s.keying} aria-hidden="true"></span><span>{@render facts([`${Math.round(s.pitch)} Hz`, speed(s), strength(s), quiet(s) ? 'quiet' : ''])}</span></span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  {/if}

  {#if !followed}
    <!-- Until a signal is heard: what to do, in plain text. The reading box comes with the first signal. -->
    <div class="intro">
      {#if starting}
        <p>BeepBeep is starting the microphone. Allow access if your browser asks.</p>
      {:else if listening}
        <p>
          BeepBeep is listening. It hasn't heard any Morse yet. If nothing appears, turn up your radio or move the {device}
          closer to the speaker.
        </p>
      {/if}
      <!-- The detector's limits (detector.ts: at most 8 channels; peaks closer than findTuning.mergeHz share one). -->
      <p class="muted">
        BeepBeep reads up to 8 signals at the same time. Signals less than 25 Hz apart count as one. Pitch is
        shown in Hz (hertz) and speed in wpm (words per minute).
      </p>
      {#if devices.length > 1}
        {#if listening && !changing}
          <div><Button onclick={() => (changing = true)}>Change device</Button></div>
        {:else}
          {@render chooser()}
        {/if}
      {:else if !listening}
        <p class="muted small">
          If your radio is plugged in by cable, press Start first. When more than one audio input is available, use Change
          device to pick the cable input.
        </p>
      {/if}
    </div>
  {:else}
    <div class="cols">
      <div class="main">
        <div class="following">
          <span class="led" class:on={followed.keying} aria-hidden="true"></span>
          <span class="facts"
            >{@render facts([`Following ${Math.round(followed.pitch)} Hz`, speed(followed), strength(followed), quiet(followed) ? 'quiet' : ''])}</span
          >
          {#if strength(followed)}
            <span class="bars" aria-hidden="true">{#each [1, 10, 20, 35] as db (db)}<span class:full={followed.snr >= db}></span>{/each}</span>
          {/if}
          {#if chosen !== null}<button type="button" class="auto" onclick={followSending}>Follow automatically</button>{/if}
          <!-- On a phone the size is chosen beside the text it changes. -->
          <button type="button" class="sizer" aria-expanded={sizing} onclick={() => (sizing = !sizing)}>Text size</button>
        </div>
        {#if sizing}<div class="field phone-size">{@render sizes()}</div>{/if}

        <!-- The box and, while you read back, Show newest under it: the button covers no text. -->
        <div class="frame">
          <!-- Scrolls on its own, newest at the bottom; it can take focus, so the keyboard scrolls it too. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="box text-{settings.radioText}" class:reading={!stick} bind:this={box} onscroll={onScroll} tabindex="0" role="region" aria-label={`Text from the signal at ${Math.round(followed.pitch)} Hz`}>
            {#if !followed.text && !followed.pending}
              <p class="none">BeepBeep has not read any text at this pitch yet.</p>
            {:else}
              {#each view.lines as line, i (i)}
                {#if i < view.lines.length - 1}
                  <p class="line">{@render text(line)}</p>
                {:else if line || view.last}
                  <!-- The last line, and the word still being read at its end. -->
                  <p class="line">{@render text(line)}{#if view.last}<span class="pending">{@render text(view.last)}</span>{/if}</p>
                {/if}
              {/each}
            {/if}
          </div>
          {#if !stick}
            <button type="button" class="newest" onclick={toNewest}>Show newest</button>
          {/if}
        </div>

        <!-- A compact row under the text it acts on. -->
        <div class="tools">
          <Button onclick={copy} disabled={!hasAny}>{copied ? 'Copied' : 'Copy text'}</Button>
          <Button onclick={save} disabled={total === 0}>Save all signals</Button>
          <span class="clear"><Button kind="quiet" onclick={clear} disabled={total === 0}>Clear</Button></span>
        </div>
      </div>

      <section class="side" aria-labelledby="others-heading">
        <div class="side-head">
        <h2 id="others-heading">Other signals</h2>
        <p class="small muted">
          {chosen === null
            ? 'Choose a signal to read its text.'
            : 'BeepBeep is following your choice.'}
        </p>
        </div>
        {#if others.length}
          <ul class="list" role="list">
            {#each others as s (s.id)}
              <li>
                <button
                  type="button"
                  class="row"
                  class:quiet={quiet(s)}
                  data-signal={s.id}
                  tabindex={s.id === tabStop ? 0 : -1}
                  onclick={() => follow(s.id)}
                  onfocus={() => (focusId = s.id)}
                  onkeydown={onListKey}
                >
                  <span class="row-top">
                    <span class="led" class:on={s.keying} aria-hidden="true"></span>
                    <span
                      ><span class="visually-hidden">Follow the signal at </span>{@render facts([`${Math.round(s.pitch)} Hz`, speed(s), quiet(s) ? 'quiet' : ''])}<span
                        class="visually-hidden">: </span
                      ></span
                    >
                  </span>
                  <span class="tail mono">{@render text(ending(s, 28))}</span>
                </button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="muted">BeepBeep hasn't heard another signal yet.</p>
        {/if}
        {#if unlisted}
          <p class="small muted">
            {unlisted === 1
              ? 'Save all signals includes 1 earlier signal that no longer appears in the list.'
              : `Save all signals includes ${unlisted} earlier signals that no longer appear in the list.`}
          </p>
        {/if}
        <div class="field wide-size">{@render sizes()}</div>
        {#if devices.length > 1}
          {#if listening && !changing}<div class="back-auto"><Button onclick={() => (changing = true)}>Change device</Button></div>
          {:else}{@render chooser()}{/if}
        {/if}
        <details class="small about">
          <summary>About Radio</summary>
          <p class="muted">
          BeepBeep follows the signal that is sending. It keeps the same signal while you scroll back. Pitch is in Hz,
          speed is in wpm (words per minute). Strength (strong, fair or weak) tells you how far the signal rises above the
          background noise. Quiet means nothing has been heard for 30 seconds, and a dotted box marks a character BeepBeep couldn't read. Copied and saved text has ○ there. The last word can
          change while BeepBeep is still reading it.
          </p>
        </details>
      </section>
    </div>
  {/if}

  <!-- New words of the followed signal, read out by screen readers: a line each time some are written. -->
  <div class="visually-hidden" role="log" aria-live="polite">
    {#each said as s (s.n)}<p>{s.text}</p>{/each}
  </div>
</section>

{#snippet sizes()}
  <span class="label">Text size</span>
  <Segmented
    label="Text size"
    bind:value={settings.radioText}
    options={[
      { value: 'auto', label: 'Auto' },
      { value: 'small', label: 'Small' },
      { value: 'medium', label: 'Medium' },
      { value: 'large', label: 'Large' },
    ]}
  />
{/snippet}

<!-- The device the microphone listens on. While listening it shows after Change device. -->
{#snippet chooser()}
  <div class="device">
    <Select
      label="Listen with"
      options={[{ value: '', label: 'The usual microphone' }, ...devices]}
      value={devices.some((d) => d.value === settings.micDeviceId) ? settings.micDeviceId : ''}
      onchange={changeDevice}
    />
    {#if listening}<Button kind="quiet" onclick={() => (changing = false)}>Cancel</Button>{/if}
  </div>
{/snippet}

<!-- Facts about a signal on one line, a dot between them; a screen reader hears commas. -->
{#snippet facts(items: string[])}{#each items.filter(Boolean) as f, k (k)}<span>{#if k}<span class="sep" aria-hidden="true">·</span><span class="visually-hidden">, </span>{/if}<span
      >{#if f.startsWith('strength: ')}<span class="whole"><span class="pre">strength:</span>{' '}{f.slice(10)}</span>{:else}<span class="whole">{f}</span>{/if}</span
    ></span>{/each}{/snippet}

{#snippet text(s: string)}{#each parts(s) as p, k (k)}{#if p.kind === 'prosign'}<span class="prosign">{p.text}</span>{:else if p.kind === 'unreadable'}<span
        class="unreadable"
        role="img"
        aria-label="unreadable character">{p.text}</span
      >{:else}{p.text}{/if}{/each}{/snippet}

<style>
  .whole {
    white-space: nowrap;
  }

  .sizer {
    display: none;
    min-height: var(--target-min);
    margin-left: auto;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font-size: var(--size-s);
    text-decoration: underline;
    white-space: nowrap;
  }

  .auto {
    min-height: var(--target-min);
    margin-left: auto;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font-size: var(--size-s);
    text-decoration: underline;
    white-space: nowrap;
  }

  .auto + .sizer {
    margin-left: 0;
  }

  .field.phone-size {
    display: none;
  }

  @media (max-width: 860px) {
    .sizer {
      display: inline-flex;
      align-items: center;
    }

    .field.phone-size {
      display: flex;
    }

    .field.wide-size {
      display: none;
    }
  }

  .radio {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
  }

  /* Before Start: the button beside what to do first. */
  .top.before {
    flex-wrap: wrap;
    justify-content: flex-start;
  }

  .top.before h1 {
    flex: 1 1 100%;
  }

  .top.before p {
    flex: 1 1 260px;
    max-width: var(--reading);
  }

  .field :global(.seg) {
    display: flex;
    flex-wrap: nowrap;
    width: 100%;
  }

  .field :global(.seg button) {
    flex: 1 1 0;
    padding: 0 var(--s-half);
  }

  /* Empty, it takes no room but stays in place, so a screen reader hears what appears in it. */
  .status:empty {
    margin-top: calc(-1 * var(--s-2));
  }

  .warn {
    max-width: var(--reading);
    border-left: 2px solid var(--signal);
    padding-left: var(--s-1);
  }

  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    max-width: var(--reading);
  }

  .side-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 var(--s-2);
  }

  .small {
    font-size: var(--size-s);
  }

  .device {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--s-1);
    max-width: 420px;
  }

  .device :global(.select) {
    flex: 1 1 200px;
  }

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: var(--s-3) var(--s-4);
    align-items: start;
  }

  .main {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    min-width: 0;
  }

  .following {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--s-1);
    min-height: var(--s-3);
  }

  .facts {
    font-variant-numeric: tabular-nums;
  }

  .sep {
    margin: 0 0.4em;
    color: var(--muted);
  }

  .led {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    border: 1.5px solid var(--muted);
  }

  .led.on {
    background: var(--rx);
    border-color: var(--rx);
  }

  .following .facts {
    min-width: 0;
    font-weight: var(--weight-strong);
  }

  .bars {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    margin-left: auto;
  }

  .bars span {
    width: 5px;
    height: 7px;
    background: var(--line);
  }

  .bars span:nth-child(2) {
    height: 10px;
  }

  .bars span:nth-child(3) {
    height: 13px;
  }

  .bars span:nth-child(4) {
    height: 16px;
  }

  .bars .full {
    background: var(--rx);
  }

  .about summary {
    display: flex;
    align-items: center;
    min-height: var(--target-min);
    color: var(--muted);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  /* The box, and under it while you read back, Show newest: the box gives up the button's room, so nothing moves below. */
  .frame {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  /*
   * As tall as the window allows. Under it on a wide screen are the buttons; in one column,
   * Other signals too, whose first row stays in view; on a phone, also the tab bar and the home bar.
   */
  .box {
    --box-height: max(240px, calc(100dvh - 410px));

    height: var(--box-height);
    overflow-y: auto;
    padding: var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--well);
    font-family: var(--font-mono);
    font-feature-settings: 'zero' 1;
    font-size: var(--size-xl);
    line-height: 1.35;
    letter-spacing: 0.02em;
    overflow-wrap: anywhere;
  }

  /* A size you chose, over what the screen's width would pick. */
  .box.text-small {
    font-size: var(--size-l);
  }

  .box.text-medium {
    font-size: var(--size-big);
  }

  .box.text-large {
    font-size: var(--size-xl);
  }

  .near {
    display: flex;
    flex-direction: column;
  }

  .near .side-head {
    align-items: center;
  }

  .clear {
    margin-left: auto;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
  }

  .box.reading {
    height: calc(var(--box-height) - var(--target) - var(--s-1));
  }

  .line {
    margin: 0 0 var(--s-1);
  }

  .line:last-child {
    margin-bottom: 0;
  }

  .none {
    font-family: var(--font-ui);
    font-size: var(--size-m);
    line-height: var(--leading);
    letter-spacing: 0;
    color: var(--muted);
  }

  .pending {
    color: var(--muted);
  }

  /* An empty dotted place: a circle here would read as the letter O. */
  .unreadable {
    display: inline-block;
    width: 0.6em;
    height: 0.72em;
    overflow: hidden;
    border: 1.5px dotted var(--muted);
    border-radius: 2px;
    color: transparent;
  }

  /* The overline sits just above the capitals, as in the rest of the app (TokenText). */
  .prosign {
    position: relative;
    white-space: nowrap;
  }

  .prosign::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0.02em;
    top: 0.17em;
    border-top: max(1.5px, 0.06em) solid currentcolor;
    pointer-events: none;
  }

  .newest {
    align-self: flex-end;
    flex: none;
    min-height: var(--target);
    padding: 0 var(--s-2);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--ink);
    font-size: var(--size-m);
  }

  .newest:hover {
    background: var(--surface-2);
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-half) var(--s-1);
  }

  .tools :global(.btn) {
    min-height: var(--target-min);
  }

  .back-auto {
    margin-left: calc(-1 * var(--s-1));
  }

  .side {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    min-width: 0;
    border-left: var(--hairline) solid var(--line);
    padding-left: var(--s-3);
  }

  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .row {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    min-height: var(--target);
    padding: var(--s-1);
    border: 0;
    border-bottom: var(--hairline) solid var(--line);
    background: none;
    color: var(--ink);
    text-align: left;
    font-size: var(--size-m);
  }

  .row:hover {
    background: var(--surface-2);
  }

  .row:focus-visible {
    outline-offset: -2px;
  }

  .row.quiet {
    color: var(--muted);
  }

  .row-top {
    display: flex;
    align-items: center;
    gap: var(--s-1);
  }

  .tail {
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* One column: Other signals go under the text, and their first row stays in view. */
  @media (max-width: 860px) {
    .cols {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--s-2);
    }

    .side {
      border-left: 0;
      padding-left: 0;
    }

    .box {
      --box-height: max(240px, calc(100dvh - 580px));
    }
  }

  /*
   * Phones held upright: smaller reading text, so a line holds a callsign and a word or two. The
   * box leaves room for the header, the line above it, the buttons under it, the first of Other
   * signals and the tab bar with the notch and the home bar: six lines on a 390 x 844 phone.
   */
  @media (max-width: 760px) and (min-height: 501px) {
    .radio {
      gap: var(--s-1);
    }

    .status:empty {
      margin-top: calc(-1 * var(--s-1));
    }

    /* The words give the strength. Text size and Follow automatically have a line of their own, so the text never jumps when the words change. */
    .following .facts {
      flex: 0 0 calc(100% - 9px - var(--s-1));
      font-size: var(--size-s);
    }

    .following .bars {
      display: none;
    }

    .box {
      --box-height: max(160px, calc(100dvh - var(--safe-top) - var(--tabbar) - 470px));

      padding: var(--s-half) var(--s-2);
      font-size: var(--size-big);
    }

    /* Copy, save and clear on one row. */
    .tools :global(.btn) {
      padding: 0 var(--s-1);
    }
  }

  /* A phone on its side: little height, so the box takes what there is. */
  @media (orientation: landscape) and (max-height: 500px) {
    .box {
      --box-height: max(100px, calc(100dvh - 252px));

      padding: var(--s-1) var(--s-2);
      font-size: var(--size-big);
    }
  }
</style>
