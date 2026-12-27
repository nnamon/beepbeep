<script lang="ts">
  // Send prompted text. When you finish: what a listener received comes first,
  // then what you meant, one note, and your rhythm beside the standard (not in
  // LICW strict mode).
  import { onDestroy } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Compare from '../../ui/Compare.svelte';
  import { displayToken } from '../../lib/morse/code';
  import KeyTape from '../../ui/KeyTape.svelte';
  import Button from '../../ui/Button.svelte';
  import Readout from '../../ui/Readout.svelte';
  import Stepper from '../../ui/Stepper.svelte';
  import Steppers from '../../ui/Steppers.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import TextPicker from '../../ui/TextPicker.svelte';
  import type { SavedText } from '../../lib/state/texts';
  import { cardsFromText } from '../../lib/train/cards';
  import TokenText, { type Tok } from '../../ui/TokenText.svelte';
  import RhythmView, { type RhythmRow } from '../../ui/RhythmView.svelte';
  import FistPanel from '../../ui/FistPanel.svelte';
  import InputHelp from '../../ui/InputHelp.svelte';
  import Inspect from '../../ui/Inspect.svelte';
  import { LiveDecoder } from '../../lib/audio/live';
  import { engine } from '../../lib/audio/engine';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import { signal, touchKeyArea, startMic } from '../../lib/state/signal.svelte';
  import { currentLevel, followInput, keepSend, playMarks, recordSend, saveSession, sendInput, wait } from '../../lib/train/session';
  import { href } from '../../lib/state/router.svelte';
  import { items, stationLine, type Material } from '../../lib/train/generate';
  import { usesOnly } from '../../lib/train/words';
  import { analyseFist, type FistReport } from '../../lib/train/fist';
  import { compareCopy, describeIssue, oneNote, rhythmWords, spacingIssues, type SendIssue } from '../../lib/train/scoring';
  import { buildSchedule } from '../../lib/morse/schedule';
  import { textTokens } from '../../lib/util/text';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';
  import type { DecodedChar } from '../../lib/decoder/decoder';

  import { follow, sounding } from '../../lib/audio/sounding.svelte';
  import { againKind } from '../../lib/state/today.svelte';
  import { route } from '../../lib/state/router.svelte';
  import { decodePart } from '../../lib/util/path';
  import { nameOf } from '../../lib/train/compare';
  import { listed } from '../../lib/util/list';

  // From a link: /practice/send/only/<character>... Every group holds one of them.
  const only = route.path[2] === 'only' ? [...new Set(route.path.slice(3).map(decodePart))].filter((c) => currentLevel().known.includes(c)) : [];

  // The touch key pad stays in place while this screen is open.
  $effect(() => touchKeyArea());
  // Switching input while sending (Use the touch key) moves the decoder over at once.
  $effect(() => {
    void settings.input;
    void followInput(live);
  });

  type Stage = 'ready' | 'sending' | 'review' | 'done';

  let material = $state<Material | 'single' | 'station' | 'text'>(only.length ? 'characters' : 'words');
  let stage = $state<Stage>('ready');
  let prompt = $state('');
  let liveTokens = $state<Tok[]>([]);
  let received = $state('');
  /** The marks of each character that could not be read, in order: press one to hear it. */
  let unknownMarks = $state.raw<{ start: number; end: number }[][]>([]);
  let issues = $state<SendIssue[]>([]);
  let report = $state<FistReport | null>(null);
  let note = $state('');
  /** How many of the characters asked for were read as sent. */
  let matched = $state({ n: 0, of: 0 });
  let rhythm = $state<RhythmRow[]>([]);
  /** A sound too short to be an attempt was heard and left out: say so. */
  let ignored = $state(false);
  let inspecting = $state<{ start: number; end: number }[] | null>(null);
  let n = $state(0);
  let correctTotal = $state(0);
  let tokenTotal = $state(0);
  let lastFist = $state.raw<FistReport | null>(null);
  /** Bumped for each replay and on moving on: an earlier pair stops there. */
  let hearing = 0;
  let lastKey = 0;
  /** The key has been down since this text came up. */
  let keyed = $state(false);
  let live: LiveDecoder | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let chars: DecodedChar[] = [];
  const rng = mulberry32(randomSeed());
  const practice = practiceClock();

  // Your own text, line by line in its order; a long line comes in parts of 5 words.
  let texts = $state<SavedText[]>([]);
  const textId = $derived(settings.exercisePrefs.send?.text ?? null);
  const ownLines = $derived.by(() => {
    const t = texts.find((x) => x.id === textId) ?? texts[0];
    if (!t) return [];
    return cardsFromText(t.text, true).flatMap((c) => {
      const w = c.cw.split(' ').filter(Boolean);
      return Array.from({ length: Math.ceil(w.length / 5) }, (_, k) => w.slice(k * 5, k * 5 + 5).join(' '));
    });
  });
  let line = 0;

  function nextPrompt() {
    if (material === 'text') {
      fellBack = false;
      prompt = ownLines[line++ % ownLines.length];
      return;
    }
    const own = material === 'station' ? stationLine(rng, settings.you) : null;
    if (own) {
      prompt = own;
      return;
    }
    const known = new Set(currentLevel().known);
    if (material === 'single') {
      fellBack = false;
      // Not the same one twice running, once there is a choice.
      const all = currentLevel().known.filter((c) => c !== prompt);
      prompt = items(rng, 'characters', new Set(all.length ? all : known), 1)[0];
      return;
    }
    const kind = material === 'characters' ? 'groups' : material === 'station' ? 'phrases' : material;
    // Only what uses your lesson's characters; callsigns otherwise fall back to any.
    const list = items(rng, kind, known, kind === 'groups' ? 3 : 1).filter((x) => usesOnly(x, known));
    fellBack = !list.length;
    prompt = (list.length ? list : items(rng, 'groups', known, 3)).map((g, k) => (only.length && kind === 'groups' ? withOne(g, only[k % only.length]) : g)).join(' ');
  }

  /** The group with this character in it, in place of one of the others if it isn't there. */
  function withOne(g: string, c: string): string {
    const t = textTokens(g);
    if (t.includes(c)) return g;
    t[Math.floor(rng() * t.length)] = c;
    return t.join('');
  }

  /** The chosen material can't be made from the lesson's characters yet, so groups play instead. */
  let fellBack = $state(false);

  let starting = false;
  /** Set on leaving: a start still waiting for the microphone gives up. */
  let gone = false;

  async function begin(fresh = true) {
    ignored = false;
    if (material === 'text' && !ownLines.length) return;
    if (starting || (stage === 'sending' && fresh)) return;
    hearing++;
    engine.stopAll();
    if (stage === 'done') reset();
    starting = true;
    try {
      if (settings.input === 'mic' && !signal.micOn) {
        if (!(await startMic()) || gone) return;
      }
      await listen(fresh);
    } finally {
      starting = false;
    }
  }

  /** Starts the decoder; with fresh, on a new prompt. */
  async function listen(fresh: boolean) {
    if (fresh) nextPrompt();
    // The first prompt starts the clock; time on a review counts for a minute at most.
    if (stage === 'ready') practice.start();
    else practice.touch();
    lastKey = 0;
    keyed = false;
    liveTokens = [];
    inspecting = null;
    stage = 'sending';
    live?.stop();
    live = new LiveDecoder({
      source: sendInput(),
      charWpm: settings.sendWpm,
      pitch: settings.pitch,
      onOutput: () => {
        // Re-decoded with what has been learned so far, so early letters settle.
        const n = ++liveReq;
        void live?.settled().then((o) => {
          if (n === liveReq && stage === 'sending') liveTokens = o.map((x) => (x.kind === 'space' ? { t: ' ' } : { t: x.char.token ?? '⁇', state: x.char.token ? 'ok' : 'unknown' }));
        });
      },
      onKey: (down) => {
        practice.touch();
        keyed = true;
        lastKey = performance.now();
        signal.wpm = live?.decoder.wpm ?? 0;
      },
    });
    await live.start();
    if (gone) return void live.stop();
    lastKey = 0;
    void keepAwake(true);
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (stage !== 'sending' || !lastKey || performance.now() - lastKey <= settings.overTimeout * 1000) return;
      // A pause after real sending ends the attempt. A few stray marks (a knock,
      // a voice near the mic) are not an attempt: start listening again.
      if (attempted()) finish();
      else {
        ignored = true;
        void listen(false);
      }
    }, 200);
  }

  /** Enough decoded to be an attempt at the prompt, not room noise. */
  function attempted(): boolean {
    // A key, a paddle or the touch pad hears no knocks: whatever it sent is an attempt.
    if (sendInput() !== 'mic') return !!live?.marks.length;
    const want = textTokens(prompt).filter((t) => t !== ' ');
    const got = liveTokens.filter((t) => t.t !== ' ');
    // All of a short text, such as E or T, is an attempt too.
    if (got.length === want.length && got.every((t, k) => t.t === want[k])) return true;
    return got.length >= Math.min(2, want.length) && (live?.marks.length ?? 0) >= Math.min(3, want.length + 1);
  }

  /** The text to send, with what has been read right from the start of it in green. */
  const asked = $derived.by((): Tok[] => {
    const want = textTokens(prompt);
    if (strict()) return want.map((t) => ({ t }));
    const got = liveTokens.filter((t) => t.t !== ' ').map((t) => t.t);
    let k = 0;
    let on = true;
    return want.map((t) => {
      if (t === ' ') return { t };
      on = on && got[k++] === t;
      return on ? { t, state: 'ok' } : { t };
    });
  });

  let liveReq = 0;
  let finishing = false;

  async function finish() {
    if (!live || stage !== 'sending' || finishing) return;
    finishing = true;
    live.flush();
    await live.settle();
    finishing = false;
    if (!live || stage !== 'sending') return;
    live.stop();
    chars = live.chars;
    received = live.text;
    const r = compareCopy(prompt, received);
    matched = { n: r.correct, of: r.total };
    // Nothing decoded is shown, but isn't counted as an attempt.
    if (received.trim()) {
      correctTotal += r.correct;
      tokenTotal += r.total + r.extra;
    }
    issues = spacingIssues(prompt, received);
    report = analyseFist(live.outputs);
    lastFist = report ?? lastFist;
    note = oneNote(report, issues, settings.sendTolerance);
    // Nothing read says nothing about any one character: the key may not have reached BeepBeep at all.
    if (received.trim()) {
      void recordSend(prompt, received, issues, chars);
      void keepSend(received, live.marks);
    }
    unknownMarks = chars.filter((c) => !c.token).map((c) => c.marks.map((x) => ({ start: x.start, end: x.end })));
    rhythm = buildRhythm();
    if (received.trim()) n++;
    stage = 'review';
  }

  /** Your rhythm beside the standard one, for the first word with a mistake in it. */
  function buildRhythm(): RhythmRow[] {
    if (!chars.length || !report) return [];
    const words: DecodedChar[][] = [[]];
    for (const o of live!.outputs) {
      if (o.kind === 'space') words.push([]);
      else words[words.length - 1].push(o.char);
    }
    const heard = words.filter((w) => w.length);
    const at = rhythmWords(prompt, received);
    const mine = heard.slice(at.got[0], at.got[1] + 1).flat();
    if (!mine.length) return [];
    const before = (n: number, words: string[]) => words.slice(0, n).reduce((a, w) => a + buildSchedule(w, { charWpm: 20, leadIn: 0, tail: 0 }).marks.length, 0);
    offset = { mine: heard.slice(0, at.got[0]).flat().reduce((a, c) => a + c.marks.length, 0), std: before(at.want[0], prompt.split(' ')) };
    const std = buildSchedule(prompt.split(' ').slice(at.want[0], at.want[1] + 1).join(' '), { charWpm: report.wpm, leadIn: 0, tail: 0 });
    return [
      {
        label: 'Yours',
        marks: mine.flatMap((c) => c.marks.map((m) => ({ start: m.start, end: m.end }))),
        chars: mine.filter((c) => c.marks.length).map((c) => ({ token: c.token ?? '○', start: c.marks[0].start, end: c.marks[c.marks.length - 1].end })),
        tone: 'tx',
      },
      { label: 'Standard', marks: std.marks, chars: std.chars, style: 'outline' },
    ];
  }

  /** The drawing is of one word or two: how many sounds of the whole send come before it. */
  let offset = { mine: 0, std: 0 };
  /** The drawing, lit as it plays again. */
  const lit = $derived(
    rhythm.map((r, k) => {
      const id = k ? 'std' : 'mine';
      return sounding.id === id ? { ...r, played: Math.max(0, sounding.n - offset[id]) } : r;
    }),
  );

  async function replayMine() {
    hearing++;
    engine.stopAll();
    const marks = chars.flatMap((c) => c.marks.map((m) => ({ start: m.start, end: m.end })));
    if (marks.length) follow('mine', await playMarks(marks));
  }

  /** Yours, a short pause, then the standard. */
  async function playBoth() {
    const mine = ++hearing;
    engine.stopAll();
    const marks = chars.flatMap((c) => c.marks.map((m) => ({ start: m.start, end: m.end })));
    if (marks.length) await follow('mine', await playMarks(marks)).done;
    if (mine !== hearing || gone) return;
    await wait(350);
    if (mine !== hearing || gone || stage !== 'review') return;
    follow('std', await engine.playText(prompt, { charWpm: Math.round(report?.wpm ?? settings.sendWpm), pitch: settings.pitch }));
  }

  async function hearStandard() {
    hearing++;
    engine.stopAll();
    follow('std', await engine.playText(prompt, { charWpm: Math.round(report?.wpm ?? settings.sendWpm), pitch: settings.pitch }));
  }

  function hearSpeed() {
    engine.stopAll();
    void engine.playText('PARIS', { charWpm: settings.sendWpm, pitch: settings.pitch });
  }

  /** Ends the session: what you sent is saved, and its figures show. With nothing sent, the choices come back. */
  function stop() {
    hearing++;
    end();
    live = null;
    engine.stopAll();
    stage = n ? 'done' : 'ready';
  }

  function reset() {
    n = correctTotal = tokenTotal = 0;
    lastFist = report = null;
    stage = 'ready';
  }

  function end() {
    live?.stop();
    if (timer) clearInterval(timer);
    void keepAwake(false);
    if (n) {
      void saveSession({
        mode: 'send',
        seconds: practice.seconds(),
        sending: true,
        items: n,
        accuracy: tokenTotal ? correctTotal / tokenTotal : null,
        wpm: settings.sendWpm,
        sentWpm: lastFist?.wpm,
        fist: lastFist,
        own: material === 'text',
      });
    }
  }

  onDestroy(() => {
    gone = true;
    // After Stop it is saved already.
    if (stage !== 'done') end();
  });

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && stage !== 'ready' && stage !== 'done') {
      e.preventDefault();
      stop();
      return;
    }
    if (forControl(e)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (stage === 'sending') finish();
      else void begin();
    } else if (stage === 'review' && (e.key === 'a' || e.key === 'A')) void begin(false);
    else if (stage === 'review' && (e.key === 'b' || e.key === 'B')) void playBoth();
    else if (stage === 'review' && (e.key === 'r' || e.key === 'R')) void replayMine();
    else if (stage === 'review' && (e.key === 's' || e.key === 'S')) void hearStandard();
  }
</script>

<svelte:window onkeydown={onKey} />

<DrillFrame
  title="Send drill"
  eyebrow={currentLevel().name}
  count={n && stage !== 'done' ? `${n} sent` : ''}
  running={stage === 'sending' || stage === 'review'}
  review={stage === 'review'}
  flow
  sideFirst={stage === 'ready'}
  setup={stage === 'ready'}
  chars={material === 'characters' || material === 'single' ? currentLevel().known : undefined}
  leave={stage === 'ready' || stage === 'done' ? undefined : { label: 'Stop', onclick: stop }}
>
  {#if stage === 'ready'}
    <div class="intro">
      <Segmented
        label="Material"
        bind:value={material}
        options={[
          { value: 'single', label: 'Characters' },
          { value: 'characters', label: 'Groups' },
          { value: 'words', label: 'Words' },
          { value: 'callsigns', label: 'Callsigns' },
          { value: 'phrases', label: 'Phrases' },
          { value: 'station', label: 'My station' },
          { value: 'text', label: 'Your text' },
        ]}
      />
      {#if material === 'station' && !settings.you.call.trim()}
        <p class="muted">Add your callsign under Your station in <a href={href('settings')}>Settings</a> to practise your own details. Until then, the drill uses practice phrases.</p>
      {/if}
      {#if material === 'text'}<TextPicker bind:texts value={textId} perLine onchange={(id) => ((settings.exercisePrefs.send = { ...settings.exercisePrefs.send, text: id }), (line = 0))} />{/if}
      <p class="muted">Send the text on screen, then press Done. BeepBeep also checks your sending after {settings.overTimeout} seconds of silence.{settings.input === 'mic' ? ' It ignores very short sounds, such as a knock on the table.' : ''}</p>
      {#if only.length}<p class="muted">Each group includes {listed(only.map(nameOf))}.</p>{/if}
      <InputHelp />
    </div>
  {:else if stage === 'done'}
    <Readout
      big
      items={[
        { label: n === 1 ? 'Text sent' : 'Texts sent', value: n },
        { label: 'Characters matched', value: tokenTotal ? `${Math.round((correctTotal / tokenTotal) * 100)}%` : 'no data yet', tone: tokenTotal && correctTotal / tokenTotal >= 0.9 ? 'ok' : '' },
        { label: 'Your last speed', value: lastFist ? Math.round(lastFist.wpm) : 'not measured', unit: lastFist ? 'wpm' : '' },
      ]}
    />
    {#if lastFist}
      <h2 class="last">Timing of your last send</h2>
      <div class="timing"><FistPanel report={lastFist} note={oneNote(lastFist, [], settings.sendTolerance)} /></div>
    {/if}
  {:else if stage === 'sending'}
    <div class="block">
      {#snippet tape()}
        <div class="read" aria-live="polite">
          <span class="label">Read so far</span>
          {#if liveTokens.length}<TokenText tokens={liveTokens} size="l" />{:else}<span class="muted">Nothing yet</span>{/if}
        </div>
        <KeyTape live={() => live} />
      {/snippet}
      <Display foot={strict() ? undefined : tape} label={keyed ? 'Sending' : 'Start sending'} tone="tx" live={signal.keyDown} meta="{settings.sendWpm} wpm">
        <TokenText tokens={asked} graded size={prompt.length > 12 ? 'xl' : 'display'} />
      </Display>
      {#if ignored && !liveTokens.length}<p class="muted" role="status">BeepBeep heard only a short sound and ignored it. Send the whole text, then press Done.</p>{/if}
      {#if fellBack}<p class="muted issue">There aren't enough characters in your lesson to make {material === 'station' ? 'phrases' : material} yet. You are sending groups instead.</p>{/if}
    </div>
  {:else}
    <div class="block">
      {#snippet bars()}<RhythmView rows={lit} unit={1.2 / (report?.wpm || settings.sendWpm)} />{/snippet}
      <Display foot={rhythm.length && !strict() ? bars : undefined} label="BeepBeep read" tone={received === prompt ? 'ok' : 'miss'} meta={report ? `${report.wpm.toFixed(0)} wpm` : ''}>
        {#if received.trim()}<p class="matched">{matched.n} of {matched.of} characters matched.</p><Compare want={prompt} got={received} how="sent" onunknown={(k) => (inspecting = unknownMarks[k] ?? [])} />
        {:else}
          <p>BeepBeep didn't read any Morse. Check your input, then send it again.</p>
          <p class="muted">The text was <span class="mono">{textTokens(prompt).map(displayToken).join('')}</span></p>
        {/if}
      </Display>
      {#if received.trim()}
        <div class="replays">
          <button type="button" class="hear" onclick={replayMine}>Replay mine</button>
          <button type="button" class="hear" onclick={hearStandard}>Play standard</button>
        </div>
      {/if}
      {#each [...new Set(issues.map(describeIssue))] as text (text)}<p class="issue muted">{text}</p>{/each}
    </div>
    {#if inspecting}<Inspect marks={inspecting} onclose={() => (inspecting = null)} />{/if}
  {/if}

  {#snippet side()}
    {#if stage === 'ready'}<div class="speed"><h2>Speed</h2><Steppers onhear={hearSpeed}><Stepper label="Your sending speed" name="sending" value={settings.sendWpm} min={5} max={45} onstep={(d) => (settings.sendWpm += d)} /></Steppers></div>
    {:else if stage === 'sending' || report}<FistPanel {report} {note} />{/if}
  {/snippet}

  {#snippet footer()}
    {#if stage === 'ready'}
      <Button kind="primary" onclick={() => begin()} hint="Enter" disabled={material === 'text' && !ownLines.length}>Start</Button>
    {:else if stage === 'sending'}
      <Button kind="primary" onclick={finish} hint="Enter">Done</Button>
      {#if !upright.current}<Button kind="quiet" onclick={stop} hint="Esc">Stop</Button>{/if}
    {:else if stage === 'done'}
      <Button kind={againKind()} onclick={() => begin()} hint="Enter">Send more</Button>
      <Button onclick={reset}>Change options</Button>
    {:else}
      <Button kind="primary" onclick={() => begin()} hint="Enter">Next</Button>
      <Button onclick={() => begin(false)} hint="A">Send it again</Button>
      {#if received.trim()}<Button onclick={playBoth} hint="B">Play both</Button>{/if}
      {#if !upright.current}<Button kind="quiet" onclick={stop} hint="Esc">Stop</Button>{/if}
    {/if}
  {/snippet}
</DrillFrame>

<style>
  .speed {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .speed h2 {
    font-size: var(--size-m);
  }

  .hear {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
  }

  .hear:hover {
    color: var(--ink);
  }

  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    align-items: flex-start;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .read {
    display: flex;
    align-items: baseline;
    gap: var(--s-2);
    min-height: var(--s-4);
    margin-bottom: var(--s-1);
  }

  .read .label {
    flex: none;
  }

  .matched {
    font-size: var(--size-m);
  }

  .replays {
    display: flex;
    gap: var(--s-3);
  }

  .last {
    font-size: var(--size-l);
  }

  .timing {
    max-width: 480px;
  }

  .issue {
    font-size: var(--size-s);
  }
</style>
