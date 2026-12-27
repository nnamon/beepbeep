<script module lang="ts">
  /** Practice details for someone with no callsign yet: used by the lessons and the simulator, never written to Settings. */
  export const SAMPLE = { call: 'N0CALL', name: 'SAM', qth: 'SINGAPORE', state: '' };
  export const practice = $state({ on: false });
</script>

<script lang="ts">
  // Learn QSOs: guided lessons that take a standard contact apart. Each step
  // explains one part, plays what the other station sends or shows what you
  // send, and checks it, so you can try again until it is right. Every run
  // meets a new station.
  import RoundEnd from '../ui/RoundEnd.svelte';
  import { onDestroy, untrack } from 'svelte';
  import DrillFrame from '../ui/DrillFrame.svelte';
  import Button from '../ui/Button.svelte';
  import Display from '../ui/Display.svelte';
  import KeyTape from '../ui/KeyTape.svelte';
  import Icon from '../ui/Icon.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import TokenText, { type Tok } from '../ui/TokenText.svelte';
  import InputHelp from '../ui/InputHelp.svelte';
  import SpeedSteps from '../ui/SpeedSteps.svelte';
  import StationFields from '../ui/StationFields.svelte';
  import { touchPad } from '../ui/TouchKey.svelte';
  import { LiveDecoder, keyTime } from '../lib/audio/live';
  import { engine, type Playback } from '../lib/audio/engine';
  import { href, route } from '../lib/state/router.svelte';
  import { effectiveMix, settings, strict } from '../lib/state/settings.svelte';
  import { signal, startMic, touchKeyArea } from '../lib/state/signal.svelte';
  import { getKv, setKv } from '../lib/state/db';
  import { LESSONS, newStation, type Me, type Step } from '../lib/qso/lessons';
  import type { BotIdentity } from '../lib/qso/bot';
  import { checkField, checkSend, type FieldCheck, type Verdict } from '../lib/qso/check';
  import { words } from '../lib/qso/parse';
  import { followInput, playCw, receiveSpeeds, saveSession, sendInput, straightOnly, type PlayOpts } from '../lib/train/session';
  import { textTokens } from '../lib/util/text';
  import type { DecoderOutput } from '../lib/decoder/decoder';
  import { mulberry32, randomSeed } from '../lib/util/random';
  import { keepAwake } from '../lib/util/wakelock';
  import { forControl, isCtrlKey, isStraightKey, paddleOf } from '../lib/util/keys';

  const lessonId = $derived(route.path[2] ?? '');
  const lesson = $derived(LESSONS.find((l) => l.id === lessonId) ?? null);

  // Your station: what you send in the lessons.
  const me = $derived<Me>(practice.on ? SAMPLE : { call: settings.you.call, name: settings.you.name, qth: settings.you.qth, state: settings.you.state });
  const ready = $derived(!!(me.call.trim() && me.name.trim() && me.qth.trim()));

  let done = $state<Record<string, number>>({});
  void getKv<Record<string, number>>('qsoLessons', {})
    .then((d) => (done = d))
    .catch(() => undefined);

  /** The screen was left: sound and async work still running stop. */
  let gone = false;

  // ---- A run of one lesson ----
  let them = $state.raw<BotIdentity | null>(null);
  let steps = $state.raw<Step[]>([]);
  let idx = $state(0);
  let firstTry = $state(0);
  let retried = false;
  let startedAt = 0;
  let finished = $state(false);
  const step = $derived(steps[idx] ?? null);
  /** Steps where you copy or send something; notes aren't checked. */
  const checked = $derived(steps.filter((s) => s.kind !== 'note').length);
  /** The lesson's steps for this station; prosigns aren't drawn as dits and dahs in LICW strict mode. */
  const stepsFor = (l: (typeof LESSONS)[number], them: BotIdentity) => l.steps({ me, them, glyphs: !strict() });

  // Listen steps: what you copied, and the verdict on each field.
  let copied = $state<Record<string, string>>({});
  let fieldResults = $state<Record<string, FieldCheck> | null>(null);
  let revealed = $state(false);
  let played = $state(false);

  // Send steps: typed or keyed text, and the verdict.
  let typed = $state('');
  let keyed = $state<Tok[]>([]);
  let verdict = $state<Verdict | null>(null);
  let showModel = $state(false);
  let sentText = $state('');

  // A run in progress survives going to Setup and back (or a reload): same
  // station, same step.
  const RUN = 'beepbeep.qsoLearn.run';
  interface Saved {
    lesson: string;
    them: BotIdentity;
    idx: number;
    firstTry: number;
    at: number;
    /** Run with the practice details. */
    practice?: boolean;
  }

  function saveRun() {
    if (!lesson || !them) return;
    try {
      sessionStorage.setItem(RUN, JSON.stringify({ lesson: lesson.id, them, idx, firstTry, at: Date.now(), practice: practice.on } satisfies Saved));
    } catch {
      /* private mode: the run just isn't kept */
    }
  }

  function clearRun() {
    try {
      sessionStorage.removeItem(RUN);
    } catch {
      /* nothing kept */
    }
  }

  function savedRun(id: string): Saved | null {
    try {
      const s = JSON.parse(sessionStorage.getItem(RUN) ?? 'null') as Saved | null;
      return s && s.lesson === id && Date.now() - s.at < 2 * 3600_000 ? s : null;
    } catch {
      return null;
    }
  }

  // Opening a lesson: pick up a run in progress, or wait for Start.
  $effect(() => {
    const id = lessonId;
    untrack(() => {
      const l = LESSONS.find((x) => x.id === id);
      const s = l ? savedRun(id) : null;
      silence();
      if (s?.practice) practice.on = true;
      them = s?.them ?? null;
      steps = s && l ? stepsFor(l, s.them) : [];
      idx = s?.idx ?? 0;
      firstTry = s?.firstTry ?? 0;
      finished = false;
      startedAt = Date.now();
      if (steps.length) enter();
      else stopListening();
    });
  });

  function begin() {
    if (!lesson) return;
    silence();
    them = newStation(mulberry32(randomSeed()), effectiveMix());
    steps = stepsFor(lesson, them);
    idx = 0;
    firstTry = 0;
    finished = false;
    startedAt = Date.now();
    void keepAwake(true);
    saveRun();
    enter();
  }

  function enter() {
    silence();
    copied = {};
    fieldResults = null;
    revealed = false;
    played = false;
    typed = '';
    keyed = [];
    verdict = null;
    showModel = false;
    sentText = '';
    retried = false;
    if (step?.kind === 'send' && settings.qsoInput === 'key') void listen();
    else stopListening();
  }

  function next() {
    if (!retried && step?.kind !== 'note') firstTry++;
    if (idx < steps.length - 1) {
      idx++;
      saveRun();
      enter();
    } else void finish();
  }

  async function finish() {
    finished = true;
    clearRun();
    silence();
    stopListening();
    void keepAwake(false);
    if (lesson) {
      done = { ...done, [lesson.id]: (done[lesson.id] ?? 0) + 1 };
      // Storage unavailable: the tally is kept on this screen only.
      void setKv('qsoLessons', { ...done }).catch(() => undefined);
    }
    // Each lesson under its own name: Today ticks its QSO step on the whole contact.
    void saveSession({
      mode: `qso-learn:${lesson?.id ?? ''}`,
      seconds: Math.round((Date.now() - startedAt) / 1000),
      sending: true,
      items: checked,
      accuracy: checked ? firstTry / checked : null,
      wpm: receiveSpeeds().charWpm,
    });
  }

  // ---- Sound: one stream at a time, stopped when you leave or move on ----
  let sound: Playback | null = null;
  let soundReq = 0;
  let sounding = $state(false);

  async function hear(text: string, o: PlayOpts) {
    const n = ++soundReq;
    sound?.stop();
    sound = null;
    const pb = await playCw(text, o);
    // Pressed again, moved on or left while it was starting.
    if (n !== soundReq || gone) return pb.stop();
    sound = pb;
    sounding = true;
    await pb.done;
    if (sound === pb) {
      sound = null;
      sounding = false;
    }
  }

  function silence() {
    soundReq++;
    sound?.stop();
    sound = null;
    sounding = false;
  }

  // ---- Hearing the other station ----
  function play(text: string, slow = false) {
    const sp = receiveSpeeds();
    played = true;
    void hear(text, { charWpm: sp.charWpm, effectiveWpm: slow ? Math.max(5, sp.effectiveWpm - 3) : sp.effectiveWpm, plain: true });
  }

  function checkCopy() {
    if (step?.kind !== 'listen') return;
    const r: Record<string, FieldCheck> = {};
    for (const f of step.fields) r[f.key] = checkField(copied[f.key] ?? '', f.answer, f.kind);
    fieldResults = r;
    if (Object.values(r).some((x) => x.result === 'wrong')) retried = true;
  }
  const copyOk = $derived(!!fieldResults && Object.values(fieldResults).every((x) => x.result !== 'wrong'));

  // ---- Your sending: typed, or keyed and decoded ----
  let live: LiveDecoder | null = null;
  let lastKey = 0;
  let watch: ReturnType<typeof setInterval> | null = null;
  let req = 0;

  // When you key your part, the touch key stays in place for the whole lesson,
  // so the page doesn't jump between steps. When you type it, there is no pad.
  $effect(() => {
    if (steps.length && !finished && settings.qsoInput === 'key') return touchKeyArea();
  });
  // Switching input mid-step (Use the touch key, Key with) moves the decoder
  // over at once, or starts one if the microphone never did; typing stops it.
  $effect(() => {
    void settings.input;
    void settings.qsoInput;
    untrack(() => {
      const keying = step?.kind === 'send' && settings.qsoInput === 'key' && !verdict;
      if (!keying) return stopListening();
      if (live) void followInput(live);
      else void listen();
    });
  });

  const keyingStep = () => step?.kind === 'send' && settings.qsoInput === 'key' && !verdict;
  const toTokens = (outs: DecoderOutput[]): Tok[] =>
    outs.map((x) => (x.kind === 'space' ? { t: ' ' } : { t: x.char.token ?? '⁇', state: x.char.token ? 'ok' : 'unknown' }));

  /** One start at a time: entering a step and switching input may both ask. */
  let listening: Promise<void> | null = null;
  function listen(): Promise<void> {
    listening ??= startListening().finally(() => (listening = null));
    return listening;
  }

  async function startListening() {
    if (settings.input === 'mic' && !signal.micOn && !(await startMic())) return;
    // After a reload the browser keeps sound off until a tap. If it hasn't
    // started in a moment, the touch key says a tap starts it.
    let on = false;
    const sound = engine.ensure().finally(() => {
      on = true;
      touchPad.soundOff = false;
    });
    await Promise.race([sound, new Promise((r) => setTimeout(r, 300))]);
    if (!on && !gone && keyingStep()) touchPad.soundOff = true;
    await sound;
    if (gone || !keyingStep()) return;
    if (live) return live.resetOver();
    const l = new LiveDecoder({
      source: sendInput(),
      charWpm: settings.sendWpm,
      pitch: settings.pitch,
      onOutput: () => {
        const n = ++req;
        void l.settled().then((outs) => {
          if (n !== req || verdict || gone || live !== l) return;
          keyed = toTokens(outs);
        });
      },
      onKey: () => (lastKey = performance.now()),
    });
    await l.start();
    if (gone || !keyingStep() || live) return l.stop();
    live = l;
    l.resetOver();
    passOnEarlyPress(l);
    watch = setInterval(() => {
      if (step?.kind === 'send' && !verdict && keyed.length && lastKey && performance.now() - lastKey > settings.overTimeout * 1000) void doneKeying();
    }, 200);
  }

  function stopListening() {
    if (watch) clearInterval(watch);
    watch = null;
    live?.stop();
    live = null;
    early = null;
    holding = false;
    touchPad.soundOff = false;
  }

  // After a reload the browser keeps sound off until a tap or a key press, and
  // the decoder can't listen without it. The first press on a keyed step starts
  // the sound, and it counts as keying: it is passed on once the decoder listens.
  let early: { down: number; up: number | null } | null = null;
  /** The early press was passed on while the key was still held. */
  let holding = false;
  const straightKeyed = () => sendInput() === 'straight' || sendInput() === 'touch';

  function press(e: KeyboardEvent | PointerEvent, down: boolean) {
    if (gone || !keyingStep()) return;
    // Space on a button reached with Tab (Hear it, Done) presses that button.
    // A keying key: Space, a VBand adapter's Ctrl keys, [ and ] and the other paddle keys.
    const keyKey = (k: KeyboardEvent) => (straightKeyed() ? isStraightKey(k.code) : !!paddleOf(k.code)) && !k.repeat && !(forControl(k) && !isCtrlKey(k.code));
    const keyPress = e instanceof KeyboardEvent ? keyKey(e) : down ? !!(e.target as Element | null)?.closest?.('.pad') : true;
    if (!keyPress) return;
    if (!live) {
      if (engine.ctx?.state !== 'running') void engine.ensure().catch(() => undefined);
      if (!straightKeyed()) return;
      if (down && !early) early = { down: e.timeStamp, up: null };
      else if (!down && early && early.up === null) early.up = e.timeStamp;
    } else if (!down && holding) {
      // The touch pad didn't see the press begin, so it won't pass on the release.
      holding = false;
      live.pressStraight(false, keyTime(e.timeStamp));
    }
  }

  function passOnEarlyPress(l: LiveDecoder) {
    const p = early;
    early = null;
    if (!p) return;
    l.pressStraight(true, keyTime(p.down));
    if (p.up !== null) l.pressStraight(false, keyTime(p.up));
    else holding = true;
  }

  async function doneKeying() {
    if (!live || verdict) return;
    live.flush();
    req++;
    keyed = toTokens(await live.settle());
    if (gone) return;
    judge(keyed.map((t) => t.t).join('').trim());
  }

  function judge(text: string) {
    if (step?.kind !== 'send' || !text) return;
    sentText = text;
    verdict = checkSend(text, step.slots);
    if (verdict.result !== 'pass') retried = true;
  }

  function again() {
    verdict = null;
    typed = '';
    keyed = [];
    sentText = '';
    lastKey = 0;
    live?.resetOver();
  }

  // Words you sent that the model doesn't have (BT and R are always fine).
  const extras = $derived.by(() => {
    if (!verdict || step?.kind !== 'send') return [];
    const model = new Set([...words(step.model), 'BT', 'R', 'RR']);
    return verdict.extras.filter((w) => !model.has(w));
  });

  onDestroy(() => {
    gone = true;
    silence();
    engine.stopAll();
    stopListening();
    void keepAwake(false);
  });

  function onkey(e: KeyboardEvent) {
    press(e, true);
    const t = e.target as HTMLElement | null;
    if (e.key !== 'Enter' || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A'))) return;
    if (lesson && ready && !steps.length) {
      e.preventDefault();
      begin();
    }
  }

  const KEY_WITH = $derived([
    { value: 'mic' as const, label: 'Microphone' },
    { value: 'touch' as const, label: 'Touch key' },
    !straightOnly() && (settings.input === 'iambicA' || settings.input === 'iambicB')
      ? { value: settings.input, label: settings.input === 'iambicA' ? 'Paddles A' : 'Paddles B' }
      : { value: 'straight' as const, label: 'Straight key' },
  ]);

  /** The first thing to put right leads; the rest follow it. */
  const headline = (v: Verdict) => (v.result === 'pass' ? 'That matches.' : (v.notes[0] ?? 'Part of the reply is missing.'));
  const others = (v: Verdict) => (v.result === 'pass' ? v.notes : v.notes.slice(1));
  let speedsOpen = $state(false);
  /** The form for your own details is open. */
  let editing = $state(false);
  /** The first lesson not finished yet, or the first of all. */
  const upNext = $derived(LESSONS.find((l) => !done[l.id]) ?? LESSONS[0]);
  /** The same kind of contact in the simulator. */
  const tryIt = $derived(href('qso', 'try', lesson?.id === 'pota' ? 'pota' : 'ragchew', lesson?.id === 'call-cq' ? 'you' : 'bot'));
</script>

<svelte:window onkeydown={onkey} onkeyup={(e) => press(e, false)} onpointerdown={(e) => press(e, true)} onpointerup={(e) => press(e, false)} />

{#snippet station()}
      {#if practice.on}
        <p>
          You are using practice details: <span class="mono">{SAMPLE.call}</span>, <span class="mono">{SAMPLE.name}</span>, <span class="mono">{SAMPLE.qth}</span>.
          Your station settings stay the same.
        </p>
        <div><Button onclick={() => (practice.on = false)}>Use my own details</Button></div>
      {:else}
      {#if !ready}
        <p>Enter your callsign, name and location, or start with practice details.</p>
      {/if}
      <StationFields />
      <p class="muted small">
        BeepBeep uses these details in your replies and saves them in Settings. Leave Region blank for a city-state such as
        Singapore.
      </p>
      {/if}
{/snippet}

{#snippet lessons()}
    <ol class="lessons">
      {#each LESSONS as l, i (l.id)}
        <li>
          <a href={href('qso', 'learn', l.id)}>
            <span class="n num" class:did={done[l.id]}>{#if done[l.id]}<Icon name="check" size={18} />{:else}{i + 1}{/if}</span>
            <span class="name">{l.name}</span>
            <span class="text muted">{l.summary}</span>
          </a>
          {#if done[l.id]}<span class="done muted small">Done {done[l.id] === 1 ? 'once' : `${done[l.id]} times`}</span>{/if}
        </li>
      {/each}
    </ol>
{/snippet}

{#if !lesson}
  <section class="list">
    <div class="head">
      <h1>Learn QSOs</h1>
      <a class="sim" href={href('qso')}>Go to the QSO simulator</a>
    </div>
    <p class="lead">
      A QSO is a contact between two stations. Listen to the other station, then type or send your reply. BeepBeep checks
      each answer.
    </p>

    <div class="you" class:slim={ready && !editing}>
      {#if ready && !editing}
        <p><span class="muted">{practice.on ? 'Practice details:' : 'Your station:'}</span> <span class="mono">{[me.call, me.name, me.qth, me.state].map((x) => x.trim().toUpperCase()).filter(Boolean).join(' · ')}</span></p>
        <Button kind="quiet" onclick={() => (practice.on ? (practice.on = false) : (editing = true))}>{practice.on ? 'Use my own details' : 'Change'}</Button>
      {:else if !ready && !editing}
        <p>Your replies need a callsign, a name and a location. You can practise as <span class="mono">{SAMPLE.call}</span>, <span class="mono">{SAMPLE.name}</span>, <span class="mono">{SAMPLE.qth}</span>.</p>
        <div class="row">
          <Button kind="primary" onclick={() => (practice.on = true)}>Use practice details</Button>
          <Button onclick={() => (editing = true)}>Enter my details</Button>
        </div>
      {:else}
        <h2>Your station</h2>
        {@render station()}
        <div><Button kind={ready ? 'primary' : 'secondary'} onclick={() => (editing = false)}>{ready ? 'Done' : 'Close'}</Button></div>
      {/if}
    </div>

    {#if ready && !editing}
      <div><Button kind="primary" href={href('qso', 'learn', upNext.id)}>{done[upNext.id] ? 'Repeat' : 'Start'}: {upNext.name}</Button></div>
    {/if}

    {@render lessons()}

    <h2 class="how">How you practise</h2>
    <div class="options">
      <div>
        <span class="label">What to send</span>
        <Segmented label="What to send" bind:value={settings.qsoHelp} options={[{ value: 'text', label: 'Show the text' }, { value: 'outline', label: 'Show an outline' }, { value: 'none', label: 'No hint' }]} />
      </div>
      <div>
        <span class="label">Your part</span>
        <Segmented label="Your part" bind:value={settings.qsoInput} options={[{ value: 'key', label: 'Key it' }, { value: 'type', label: 'Type it' }]} />
      </div>
    </div>
    <p class="muted small">You can type your reply or send it with a key. BeepBeep uses these settings in every QSO lesson.</p>

    <div class="speeds">
      <div><Button expanded={speedsOpen} onclick={() => (speedsOpen = !speedsOpen)}>{speedsOpen ? 'Close speeds' : 'Change speeds'}</Button></div>
      {#if speedsOpen}<SpeedSteps />{/if}
    </div>

  </section>
{:else}
  <DrillFrame
    title={lesson.name}
    eyebrow={steps.length && !finished ? `Step ${idx + 1} of ${steps.length}${step ? ` · ${step.title}` : ''}` : 'Learn QSOs'}
    back="qso/learn"
    running={!!steps.length && !finished}
    progress={steps.length && !finished ? (idx + 1) / steps.length : null}
  >
    {#if !ready}
      <p class="lead">{lesson.summary}</p>
      <div class="you">
        {#if editing}<h2>Your station</h2>{@render station()}
        {:else}
          <p>Your replies need a callsign, a name and a location. You can practise as <span class="mono">{SAMPLE.call}</span>, <span class="mono">{SAMPLE.name}</span>, <span class="mono">{SAMPLE.qth}</span>.</p>
          <div><Button onclick={() => (editing = true)}>Enter my details</Button></div>
        {/if}
      </div>
    {:else if !steps.length}
      <p class="lead">{lesson.summary}</p>
      <div class="speeds"><SpeedSteps /></div>
      <p class="muted">You can repeat a reply before moving on.</p>
    {:else if finished}
      {@const at = LESSONS.findIndex((l) => l.id === lesson.id)}
      {#snippet notes()}<p>You finished this lesson.</p>{#if settings.qsoInput === 'type'}<p>In the simulator you send your reply with a Morse key, the Touch key or the keyboard.</p>{/if}{/snippet}
      <RoundEnd
        items={[{ label: 'Right on the first try', value: `${firstTry} of ${checked}`, tone: firstTry === checked ? 'ok' : '' }]}
        lesson={LESSONS[at + 1] ? { label: `Next: ${LESSONS[at + 1].name}`, href: href('qso', 'learn', LESSONS[at + 1].id) } : { label: 'Try this in a QSO', href: tryIt }}
        again={{ label: 'Repeat with another station', onclick: begin }}
        more={[...(LESSONS[at + 1] ? [{ label: 'Try this in a QSO', href: tryIt }] : []), { label: 'All lessons', href: href('qso', 'learn') }]}
        {notes}
      />
    {:else if step}
      <div class="explain">
        {#each step.explain as p (p)}<p>{p}</p>{/each}
      </div>

      {#if step.kind === 'note'}
        {#if step.play}<div><Button onclick={() => play(step.play!)}>{played ? 'Play again' : 'Play'}</Button></div>{/if}
      {:else if step.kind === 'listen'}
        <div aria-live="polite">
          <Display label={revealed ? 'What they sent' : sounding ? 'Receiving' : played ? 'Write down what you heard' : 'The other station'} tone="rx" live={sounding} meta="{receiveSpeeds().charWpm} wpm" tall={false}>
            {#if revealed}<TokenText tokens={textTokens(step.play).map((t) => ({ t }))} size="l" />
            {:else}<p class="cue">{sounding ? 'Listen' : played ? 'Finished' : 'Press Play'}</p>{/if}
          </Display>
        </div>
        <div class="row">
          <Button kind={played ? 'secondary' : 'primary'} onclick={() => play(step.play)}>{played ? 'Play again' : 'Play'}</Button>
          {#if played}<Button onclick={() => play(step.play, true)}>Slower</Button>{/if}
        </div>
        <div class="fields">
          {#each step.fields as f (f.key)}
            <label>
              <span class="label">{f.label}</span>
              <input
                bind:value={copied[f.key]}
                autocapitalize="characters"
                autocomplete="off"
                spellcheck="false"
                class="mono"
                onkeydown={(e) => e.key === 'Enter' && checkCopy()}
              />
              {#if fieldResults?.[f.key]}
                {@const r = fieldResults[f.key]}
                <span class="verdict {r.result}">{r.result === 'right' ? 'Right' : r.result === 'close' ? `Close: it was ${r.answer}` : revealed ? `It was ${r.answer}` : "That didn't match. Press Play again to hear it."}</span>
              {/if}
            </label>
          {/each}
        </div>
      {:else if step.kind === 'send'}
        {#if settings.qsoHelp === 'text' || showModel}
          <Display label="Send this" meta="{settings.sendWpm} wpm" tall={false}><TokenText tokens={textTokens(step.model).map((t) => ({ t }))} size="l" /></Display>
        {:else if settings.qsoHelp === 'outline'}
          <Display label="Outline" tall={false}><p class="outline">{step.outline}</p></Display>
        {/if}
        <div class="row">
          <Button onclick={() => hear(step.model, { charWpm: settings.sendWpm, effectiveWpm: settings.sendWpm, plain: true })}>Hear it</Button>
          {#if settings.qsoHelp !== 'text' && !showModel}<Button kind="quiet" onclick={() => (showModel = true)}>Show me</Button>{/if}
        </div>

        {#if settings.qsoInput === 'type'}
          <label class="field">
            <span class="label">Type what you would send</span>
            <input
              bind:value={typed}
              class="mono"
              autocapitalize="characters"
              autocomplete="off"
              spellcheck="false"
              disabled={!!verdict}
              onkeydown={(e) => e.key === 'Enter' && judge(typed)}
            />
          </label>
        {:else}
          {#snippet tape()}<KeyTape live={() => live} />{/snippet}
          <div class="keyed" aria-live="polite">
            <Display
              label={verdict ? 'BeepBeep read' : keyed.length && !strict() ? 'Sending' : 'Start sending'}
              tone={verdict ? (verdict.result === 'pass' ? 'ok' : 'miss') : 'tx'}
              live={!verdict && signal.keyDown}
              meta={verdict ? '' : `${settings.sendWpm} wpm`}
              foot={!verdict && !strict() ? tape : undefined}
            >
            {#if verdict || !strict()}
              {#if keyed.length}<TokenText tokens={keyed} size="l" />{:else}<p class="muted">Send your reply. BeepBeep checks it {settings.overTimeout} seconds after you stop, or when you press Done.</p>{/if}
            {:else}
              <p class="muted">Send your reply. What BeepBeep read appears after you finish.</p>
            {/if}
            </Display>
          </div>
          {#if !verdict}
            <div class="keywith">
              <span class="label">Key with</span>
              <Segmented label="Key with" value={sendInput()} onchange={(v) => (settings.input = v)} options={KEY_WITH} />
            </div>
            <!-- A blocked or missing microphone: InputHelp says so and offers the touch key. -->
            {#if settings.input === 'mic' && !signal.error}
              <p class="muted small">
                BeepBeep listens for your key through the microphone. If it reads nothing, choose another input above or
                calibrate in <a href={href('setup')}>Setup</a>. You can come back to this step.
              </p>
            {:else}
              <InputHelp />
            {/if}
          {/if}
        {/if}

        {#if verdict}
          <div class="result {verdict.result}">
            <p class="big">{headline(verdict)}</p>
            {#if others(verdict).length}<ul>{#each others(verdict) as n, i (i)}<li>{n}</li>{/each}</ul>{/if}
            {#if extras.length}<p class="muted">You can leave out <span class="mono">{extras.join(' ')}</span>.</p>{/if}
          </div>
        {/if}
      {/if}
    {/if}

    {#snippet footer()}
      {#if !ready}
        <Button kind="primary" onclick={() => ((practice.on = true), begin())}>Start with practice details</Button>
        <Button href={href('qso', 'learn')}>All lessons</Button>
      {:else if !steps.length}
        <Button kind="primary" onclick={begin} hint="Enter">Start</Button>
      {:else if finished}<!-- RoundEnd has the buttons. -->
      {:else if step?.kind === 'note'}
        <Button kind="primary" onclick={next}>Next</Button>
      {:else if step?.kind === 'listen'}
        {#if copyOk}
          <Button kind="primary" onclick={next}>Next</Button>
        {:else}
          <Button kind="primary" onclick={checkCopy} disabled={!played}>Check</Button>
          {#if fieldResults && !revealed}<Button onclick={() => { revealed = true; retried = true; }}>Show what they sent</Button>{/if}
          {#if revealed}<Button onclick={next}>Next</Button>{/if}
        {/if}
      {:else if step?.kind === 'send'}
        {#if verdict}
          {#if verdict.result !== 'try'}<Button kind="primary" onclick={next}>Next</Button>{/if}
          <Button kind={verdict.result === 'try' ? 'primary' : 'secondary'} onclick={again}>Try again</Button>
          {#if verdict.result === 'try'}<Button kind="quiet" onclick={() => { retried = true; next(); }}>Skip</Button>{/if}
        {:else if settings.qsoInput === 'type'}
          <Button kind="primary" onclick={() => judge(typed)} disabled={!typed.trim()}>Check</Button>
        {:else}
          <Button kind="primary" onclick={doneKeying} disabled={!keyed.length}>Done</Button>
          <Button kind="quiet" onclick={again}>Clear</Button>
        {/if}
      {/if}
    {/snippet}
  </DrillFrame>
{/if}

<style>
  .sim {
    display: inline-flex;
    align-items: center;
    min-height: var(--target-min);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    width: 100%;
    max-width: 760px;
    margin: 0 auto;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--s-1) var(--s-3);
  }

  .cue {
    color: var(--muted);
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
  }

  .lead,
  .explain p {
    max-width: var(--reading);
  }

  .explain {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 168px), 1fr));
    align-items: end;
    gap: var(--s-2);
  }

  .you {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .you.slim {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    padding: var(--s-half) var(--s-1) var(--s-half) var(--s-2);
  }

  .slim p {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .how {
    font-size: var(--size-m);
  }

  .fields label,
  .field {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  input {
    min-height: var(--target);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    padding: 0 var(--s-1);
    font: inherit;
    font-size: var(--size-field);
    text-transform: uppercase;
    max-width: 100%;
  }

  .field input {
    width: min(560px, 100%);
  }

  .speeds {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .options {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2) var(--s-4);
  }

  .options > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .lessons {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .lessons li {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    border-bottom: var(--hairline) solid var(--line);
  }

  .lessons a {
    flex: 1;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    column-gap: var(--s-2);
    padding: var(--s-2) 0;
    text-decoration: none;
  }


  .lessons a:hover .name {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .name {
    font-weight: var(--weight-strong);
  }

  .n {
    grid-row: 1 / 3;
    align-self: center;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: 2px solid var(--line);
    border-radius: 50%;
    color: var(--muted);
  }

  .n.did {
    border-color: var(--ok);
    background: var(--ok);
    color: var(--bg);
  }

  .small {
    font-size: var(--size-s);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }

  /* What to send: a plain note above the display your sending goes to. */
  .outline {
    font-size: var(--size-m);
  }

  .verdict {
    font-size: var(--size-s);
  }

  .verdict.right {
    color: var(--ok);
  }

  .verdict.close,
  .verdict.wrong {
    color: var(--fault);
  }

  .result {
    padding: var(--s-2);
    border-left: 3px solid var(--line);
    background: var(--surface);
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .result.pass {
    border-left-color: var(--ok);
  }

  .result.try,
  .result.almost {
    border-left-color: var(--fault);
  }

  .result ul {
    margin: 0;
    padding-left: 1.2em;
  }

  .big {
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
  }

  .keywith {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .warn {
    border-left: 2px solid var(--signal);
    padding-left: var(--s-1);
  }
</style>
