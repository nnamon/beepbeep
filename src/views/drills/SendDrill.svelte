<script lang="ts">
  // Send prompted text. When you finish: what a listener received comes first,
  // then what you meant, one note, and your rhythm beside the standard (not in
  // LICW strict mode).
  import { onDestroy } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Compare from '../../ui/Compare.svelte';
  import { displayToken } from '../../lib/morse/code';
  import KeyTape from '../../ui/KeyTape.svelte';
  import Button from '../../ui/Button.svelte';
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
  import { currentLevel, followInput, keepSend, playMarks, recordSend, saveSession, sendInput } from '../../lib/train/session';
  import { href } from '../../lib/state/router.svelte';
  import { items, stationLine, type Material } from '../../lib/train/generate';
  import { usesOnly } from '../../lib/train/words';
  import { analyseFist, type FistReport } from '../../lib/train/fist';
  import { compareCopy, describeIssue, oneNote, spacingIssues, type SendIssue } from '../../lib/train/scoring';
  import { buildSchedule } from '../../lib/morse/schedule';
  import { textTokens } from '../../lib/util/text';
  import { mulberry32, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';
  import type { DecodedChar } from '../../lib/decoder/decoder';

  // The touch key pad stays in place while this screen is open.
  $effect(() => touchKeyArea());
  // Switching input while sending (Use the touch key) moves the decoder over at once.
  $effect(() => {
    void settings.input;
    void followInput(live);
  });

  type Stage = 'ready' | 'sending' | 'review';

  let material = $state<Material | 'station' | 'text'>('words');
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
  let liveRows = $state<RhythmRow[]>([]);
  let inspecting = $state<{ start: number; end: number }[] | null>(null);
  let n = $state(0);
  let correctTotal = 0;
  let tokenTotal = 0;
  let lastFist: FistReport | null = null;
  let lastKey = 0;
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
    const useKnown = material === 'characters' || material === 'groups' ? known : known.size >= 26 ? null : known;
    const kind = material === 'characters' ? 'groups' : material === 'station' ? 'phrases' : material;
    // Only what uses your lesson's characters; callsigns otherwise fall back to any.
    const list = items(rng, kind, useKnown, kind === 'groups' ? 3 : 1).filter((x) => !useKnown || usesOnly(x, useKnown));
    fellBack = !list.length;
    prompt = list.length ? list.join(' ') : items(rng, 'groups', known, 3).join(' ');
  }

  /** The chosen material can't be made from the lesson's characters yet, so groups play instead. */
  let fellBack = $state(false);

  let starting = false;
  /** Set on leaving: a start still waiting for the microphone gives up. */
  let gone = false;

  async function begin(fresh = true) {
    if (material === 'text' && !ownLines.length) return;
    if (starting || (stage === 'sending' && fresh)) return;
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
    liveTokens = [];
    liveRows = [];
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
        lastKey = performance.now();
        signal.wpm = live?.decoder.wpm ?? 0;
        if (!down && live) {
          const r = live.recentRhythm(20);
          liveRows = r.standard.length
            ? [{ label: 'yours', marks: r.yours, tone: 'tx' }, { label: 'standard', marks: r.standard, style: 'outline' }]
            : [{ label: 'yours', marks: r.yours, tone: 'tx' }];
        }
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
      else void listen(false);
    }, 200);
  }

  /** Enough decoded to be an attempt at the prompt, not room noise. */
  function attempted(): boolean {
    const want = textTokens(prompt).filter((t) => t !== ' ').length;
    const got = liveTokens.filter((t) => t.t !== ' ').length;
    return got >= Math.min(2, want) && (live?.marks.length ?? 0) >= 3;
  }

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

  function buildRhythm(): RhythmRow[] {
    if (!chars.length || !report) return [];
    // Focus on the first spacing issue if there is one, else the last word.
    const words: DecodedChar[][] = [];
    let cur: DecodedChar[] = [];
    for (const o of live!.outputs) {
      if (o.kind === 'space') {
        if (cur.length) words.push(cur);
        cur = [];
      } else cur.push(o.char);
    }
    if (cur.length) words.push(cur);
    const merged = issues.find((i) => i.kind === 'merged-words');
    let pick = words[words.length - 1];
    if (merged) {
      let count = 0;
      for (const w of words) {
        const len = w.length;
        if (merged.at >= count && merged.at <= count + len) {
          pick = w;
          break;
        }
        count += len + 1;
      }
    }
    const marks = pick.flatMap((c) => c.marks.map((m) => ({ start: m.start, end: m.end })));
    const text = pick.map((c) => c.token ?? '').join('');
    const intendedWord = textTokens(prompt).join('').split(' ').find((w) => w && text.startsWith(w.slice(0, 2))) ?? text;
    const std = buildSchedule(merged ? prompt.split(' ').slice(0, 2).join(' ') : intendedWord, { charWpm: report.wpm, leadIn: 0, tail: 0 });
    return [
      { label: 'yours', marks, chars: pick.filter((c) => c.token && c.marks.length).map((c) => ({ token: c.token!, start: c.marks[0].start, end: c.marks[c.marks.length - 1].end })), tone: 'tx' },
      { label: 'standard', marks: std.marks.slice(0, Math.max(marks.length, 1) + 2), style: 'outline' },
    ];
  }

  async function replayMine() {
    const marks = chars.flatMap((c) => c.marks.map((m) => ({ start: m.start, end: m.end })));
    if (marks.length) await playMarks(marks);
  }

  async function hearStandard() {
    await engine.playText(prompt, { charWpm: Math.round(report?.wpm ?? settings.sendWpm), pitch: settings.pitch });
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
      });
    }
  }

  onDestroy(() => {
    gone = true;
    end();
  });

  function onKey(e: KeyboardEvent) {
    if (forControl(e)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (stage === 'sending') finish();
      else void begin();
    } else if (stage === 'review' && (e.key === 'a' || e.key === 'A')) void begin(false);
    else if (stage === 'review' && (e.key === 'r' || e.key === 'R')) void replayMine();
    else if (stage === 'review' && (e.key === 's' || e.key === 'S')) void hearStandard();
  }
</script>

<svelte:window onkeydown={onKey} />

<DrillFrame
  title="Send drill"
  eyebrow={currentLevel().name}
  count={n ? `${n} sent` : ''}
  running={stage !== 'ready'}
>
  {#if stage === 'ready'}
    <div class="intro">
      <Segmented
        label="Material"
        bind:value={material}
        options={[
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
      <p class="muted">Send the text shown on screen. Press Done, or pause for {settings.overTimeout} seconds, to see what BeepBeep read.</p>
      <InputHelp />
    </div>
  {:else if stage === 'sending'}
    <div class="block">
      {#snippet tape()}<KeyTape live={() => live} />{/snippet}
      <Display foot={strict() ? undefined : tape} label="Send" tone="tx" live meta="{settings.sendWpm} wpm">
        <TokenText tokens={textTokens(prompt).map((t) => ({ t }))} size={prompt.length > 12 ? 'xl' : 'display'} />
      </Display>
      {#if fellBack}<p class="muted issue">Your lesson doesn't have enough characters for {material === 'station' ? 'phrases' : material} yet, so the drill uses groups.</p>{/if}
    </div>
    {#if !strict()}
      <div class="block live" aria-live="polite">
        <span class="label">Read so far</span>
        {#if liveTokens.length}<TokenText tokens={liveTokens} size="l" />{:else}<p class="muted">Nothing yet.</p>{/if}
      </div>
      {#if liveRows.length && liveRows[0].marks.length}<RhythmView rows={liveRows} />{/if}
    {/if}
  {:else}
    <div class="block">
      <Display label="Received" tone={received === prompt ? 'ok' : 'miss'} meta={report ? `${report.wpm.toFixed(0)} wpm` : ''}>
        {#if received.trim()}<Compare want={prompt} got={received} how="sent" onunknown={(k) => (inspecting = unknownMarks[k] ?? [])} />
        {:else}
          <p>BeepBeep didn't read any Morse. Check your input, then send it again.</p>
          <p class="muted">The text was <span class="mono">{textTokens(prompt).map(displayToken).join('')}</span></p>
        {/if}
      </Display>
      {#if received.trim()}<p>{matched.n} of {matched.of} characters matched.</p>{/if}
      {#each [...new Set(issues.map(describeIssue))] as text (text)}<p class="issue muted">{text}</p>{/each}
    </div>
    {#if inspecting}<Inspect marks={inspecting} onclose={() => (inspecting = null)} />{/if}
    {#if rhythm.length && !strict()}
      <div class="block">
        <span class="label">Rhythm</span>
        <RhythmView rows={rhythm} unit={1.2 / (report?.wpm || settings.sendWpm)} />
      </div>
    {/if}
  {/if}

  {#snippet side()}
    <FistPanel {report} {note} />
  {/snippet}

  {#snippet footer()}
    {#if stage === 'ready'}
      <Button kind="primary" onclick={() => begin()} hint="Enter" disabled={material === 'text' && !ownLines.length}>Start</Button>
    {:else if stage === 'sending'}
      <Button kind="primary" onclick={finish} hint="Enter">Done</Button>
    {:else}
      <Button kind="primary" onclick={() => begin()} hint="Enter">Next</Button>
      <Button onclick={() => begin(false)} hint="A">Send it again</Button>
      <Button onclick={replayMine} hint="R">Replay mine</Button>
      <Button onclick={hearStandard} hint="S">Play standard</Button>
    {/if}
  {/snippet}
</DrillFrame>

<style>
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

  .live {
    padding-top: var(--s-2);
    border-top: var(--hairline) solid var(--line);
  }

  .issue {
    font-size: var(--size-s);
  }
</style>
