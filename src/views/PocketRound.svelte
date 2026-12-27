<script lang="ts">
  // A pocket round: learn new characters, then 20 questions answered on the
  // full keyboard. A miss plays the right answer and your pick back to back.
  // In LICW strict mode the answers are shown only at the end. A round you
  // leave or lose to a reload can be resumed for 2 hours.
  import { onDestroy, onMount, untrack } from 'svelte';
  import Button from '../ui/Button.svelte';
  import DrillFrame, { upright } from '../ui/DrillFrame.svelte';
  import Display from '../ui/Display.svelte';
  import RoundEnd from '../ui/RoundEnd.svelte';
  import RoundLog from '../ui/RoundLog.svelte';
  import Keyboard, { keysDrawn } from '../ui/Keyboard.svelte';
  import TokenText from '../ui/TokenText.svelte';
  import RhythmView, { type RhythmRow } from '../ui/RhythmView.svelte';
  import { engine, IS_IOS } from '../lib/audio/engine';
  import { follow, played } from '../lib/audio/sounding.svelte';
  import { say } from '../lib/audio/speech';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { signal } from '../lib/state/signal.svelte';
  import { href } from '../lib/state/router.svelte';
  import { speedShort } from '../lib/train/classes';
  import { advanceThreshold, answer, currentLevel, lessonOpenedBy, playCw, receiveSpeeds, saveSession, stats, trackLevels, wait } from '../lib/train/session';
  import type { Level } from '../lib/train/courses';
  import Compare from '../ui/Compare.svelte';
  import Typed from '../ui/Typed.svelte';
  import { pickNext, type ItemStat } from '../lib/train/srs';
  import { items, type Material } from '../lib/train/generate';
  import { CHUNKS, COMMON_WORDS, QSO_WORDS, usesOnly, wordsFromKnown } from '../lib/train/words';
  import { buildSchedule } from '../lib/morse/schedule';
  import { displayToken, signName } from '../lib/morse/code';
  import { align, sameText, textTokens } from '../lib/util/text';
  import { mulberry32, pick, randomSeed, shuffle } from '../lib/util/random';
  import { keepAwake } from '../lib/util/wakelock';
  import { getKv } from '../lib/state/db';
  import { customSetOf } from '../lib/state/records';
  import { forControl } from '../lib/util/keys';
  import { practiceClock } from '../lib/util/clock';
  import { whenHidden } from '../lib/util/hidden';

  let {
    stage,
    customSet: initialSet,
    now = false,
  }: {
    stage: string;
    customSet: { chars: string[]; words: string[] };
    /** Start was pressed on the Pocket screen: go straight to the first question. */
    now?: boolean;
  } = $props();
  // A round is keyed by stage in the parent, so capturing initial props is intended.
  // svelte-ignore state_referenced_locally
  let customSet = $state(initialSet);

  const ROUND = 20;
  /** How long a right answer shows before the next question, in ms. */
  const GO_ON = 800;
  const rng = mulberry32(randomSeed());
  // Re-read at the start of each round, so a lesson opened at the wrap-up applies to the next one.
  let level = $state.raw(currentLevel());
  let known = new Set(currentLevel().known);
  let opened = $state<Level | null>(null);
  const single = $derived(stage === 'characters' || (stage === 'custom' && !customSet.words.length));
  signal.receiving = true;

  /** Each character and word once: the same one twice is still one thing to ask. */
  const distinct = $derived([...new Set([...customSet.chars, ...customSet.words])]);
  /** The questions missed in the last round, asked again in a new order. */
  let repeat = $state<string[] | null>(null);
  const total = $derived(repeat?.length ?? ROUND);

  let phase = $state<'ready' | 'loading' | 'learn' | 'quiz' | 'reveal' | 'wrap' | 'empty'>('ready');
  let n = $state(0);
  let item = $state('');
  let typed = $state<string[]>([]);
  let learnItem = $state('');
  let learnPlay = $state(0);
  let learnAt = $state({ n: 0, of: 0 });
  let last = $state<{ item: string; got: string; ok: boolean; rows: RhythmRow[] } | null>(null);
  let log = $state<{ item: string; got: string; ok: boolean; ms: number; timed: boolean; replays: number }[]>([]);
  let replays = 0;
  let pool: string[] = [];
  let map = new Map<string, ItemStat>();
  let recent: string[] = [];
  let endPerf = 0;
  let firstKey = 0;
  /** The answer is in, but the question is still playing: it is checked after the last tone. */
  let early = $state(false);
  let playing = 0;
  /** The question is sounding now. */
  let sounding = $state(false);
  /** Paused: the same question plays again on Resume. */
  let hold = $state(false);
  /**
   * Bumped for each new question, each new round and on leaving. Anything
   * still waiting from an earlier question (a reveal, the next question)
   * checks it and stops, so nothing plays after you have moved on.
   */
  let turn = 0;
  const practice = practiceClock();
  // svelte-ignore state_referenced_locally
  const prefix = stage === 'characters' ? 'rx:' : `pk:${stage}:`;

  function buildPool(): string[] {
    switch (stage) {
      case 'characters':
        return level.known;
      case 'chunks':
        return wordsFromKnown(CHUNKS, known);
      case 'words':
        return wordsFromKnown([...QSO_WORDS, ...COMMON_WORDS], known);
      case 'custom':
        return distinct;
      // Generated, then kept only if they use the characters you know.
      case 'callsigns':
      case 'phrases':
        return [...new Set(items(rng, stage, known, 80).filter((x) => usesOnly(x, known)))];
      default:
        return [];
    }
  }


  // ---- A round left half way: kept in this tab, and offered when you come back. ----
  const KEPT = 'beepbeep.pocket.round';
  interface Kept {
    stage: string;
    level: string;
    /** The question still open, or empty between two. */
    item: string;
    log: { item: string; got: string; ok: boolean; ms: number; timed: boolean; replays: number }[];
    repeat: string[] | null;
    seconds: number;
    at: number;
  }
  function readKept(): Kept | null {
    try {
      const k = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as Kept | null;
      return k && k.stage === stage && k.level === level.id && Array.isArray(k.log) && k.log.length > 0 && Date.now() - k.at < 2 * 3600_000 ? k : null;
    } catch {
      return null;
    }
  }
  function keep(open: string) {
    if (!log.length) return;
    try {
      sessionStorage.setItem(KEPT, JSON.stringify({ stage, level: level.id, item: open, log: $state.snapshot(log), repeat: $state.snapshot(repeat), seconds: before + practice.seconds(), at: Date.now() } satisfies Kept));
    } catch {
      /* Storage is off: the round just isn't kept. */
    }
  }
  function forget() {
    kept = null;
    try {
      sessionStorage.removeItem(KEPT);
    } catch {
      /* nothing kept */
    }
  }
  let kept = $state.raw<Kept | null>(readKept());
  /** Seconds practised in this round before it was interrupted. */
  let before = 0;

  async function carryOn() {
    const k = kept;
    if (!k) return;
    kept = null;
    const me = ++turn;
    engine.stopAll();
    phase = 'loading';
    map = await stats(prefix);
    await loadCustom();
    if (me !== turn) return;
    pool = buildPool();
    log = k.log;
    n = log.length;
    repeat = k.repeat;
    before = k.seconds;
    last = null;
    practice.start();
    void keepAwake(true);
    await next(k.item);
  }

  /** Stands still until Resume, which plays the same question again. What you typed so far stays. */
  function pause() {
    if (phase !== 'quiz' || hold) return;
    playing++;
    engine.stopAll();
    sounding = early = false;
    hold = true;
    practice.pause();
  }
  async function resume() {
    if (!hold) return;
    hold = false;
    practice.touch();
    await play();
  }
  onMount(() => whenHidden(pause));

  async function loadCustom() {
    if (stage === 'custom' && !customSet.chars.length && !customSet.words.length) {
      customSet = customSetOf(await getKv('pocket.custom', null).catch(() => customSet));
    }
  }

  onMount(() => {
    // A round to carry on with: you choose, so nothing starts by itself.
    if (!untrack(() => now) || kept) return;
    void (async () => {
      if (IS_IOS) {
        // Until a tap has turned sound on, nothing can be heard: wait for Start here instead of asking in silence.
        await Promise.race([engine.ensure().catch(() => undefined), wait(600)]);
        if (engine.ctx?.state !== 'running') return;
      }
      if (phase === 'ready') void begin();
    })();
  });

  /** The questions you missed, once more. */
  function missedAgain() {
    void begin(shuffle(rng, log.filter((l) => !l.ok).map((l) => l.item)));
  }

  async function begin(again: string[] | null = null) {
    const me = ++turn;
    repeat = again;
    hold = false;
    forget();
    before = 0;
    engine.stopAll();
    level = currentLevel();
    known = new Set(level.known);
    opened = null;
    n = 0;
    log = [];
    practice.start();
    last = null;
    phase = 'loading';
    map = await stats(prefix);
    await loadCustom();
    if (me !== turn) return;
    pool = buildPool();
    if (pool.length < 2) {
      phase = 'empty';
      return;
    }
    void keepAwake(true);
    const fresh = stage === 'characters' && !repeat ? level.added.filter((c) => !(map.get(`rx:${c}`)?.seen)) : [];
    if (fresh.length) await learn(fresh, me);
    if (me !== turn) return;
    await next();
  }

  // Each new character: its name, then its sound three times. On the LICW
  // track with the pauses of the LICW Familiarity exercise.
  /** You have heard enough: the questions start now. */
  function skipLearn() {
    turn++;
    void next();
  }

  async function learn(fresh: string[], me: number) {
    phase = 'learn';
    const licw = settings.track === 'licw';
    for (const [k, c] of fresh.entries()) {
      learnAt = { n: k + 1, of: fresh.length };
      learnItem = c;
      learnPlay = 0;
      await say(c);
      if (licw) await wait(1500);
      for (let k = 0; k < 3; k++) {
        if (me !== turn) return;
        learnPlay = k + 1;
        const pb = await playCw(c, { plain: true });
        await pb.done;
        await wait(licw ? 2000 : 450);
      }
      if (me !== turn) return;
      await wait(700);
    }
  }

  function pickItem(): string {
    if (repeat) return repeat[n];
    if (stage === 'callsigns' || stage === 'phrases') return pick(rng, pool);
    const keys = pool;
    const m = new Map([...map].map(([k, v]) => [k.slice(prefix.length), v]));
    const it = pickNext(rng, keys, m, recent);
    recent = [...recent, it].slice(-3);
    return it;
  }

  async function next(open = '') {
    last = null;
    turn++;
    engine.stopAll();
    if (n >= total) return wrap();
    item = open || pickItem();
    keep(item);
    typed = [];
    firstKey = 0;
    replays = 0;
    phase = 'quiz';
    await play();
  }

  async function replay() {
    // After a miss it plays again on its own; the answer is already in.
    if (phase === 'reveal') {
      engine.stopAll();
      return void follow('sent', await playCw(item, { plain: true }));
    }
    replays++;
    engine.stopAll();
    await play();
  }

  /** After a miss: what was sent, then what you typed. Next stops it. */
  async function playBoth() {
    if (!last) return;
    const me = turn;
    const mine = ++playing;
    engine.stopAll();
    for (const [k, t] of [last.item, last.got].entries()) {
      if (k) await wait(250);
      if (me !== turn || mine !== playing) return;
      await follow(k ? 'got' : 'sent', await playCw(t, { plain: true })).done;
    }
  }

  async function play() {
    const me = turn;
    const mine = ++playing;
    early = false;
    sounding = true;
    if (single) typed = [];
    endPerf = Infinity;
    const pb = await playCw(item);
    if (me !== turn || mine !== playing) return;
    endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
    await wait(Math.max(0, endPerf - performance.now()));
    if (me !== turn || mine !== playing) return;
    if (early) return submit();
    await pb.done;
    if (me === turn && mine === playing) sounding = false;
  }

  function onkey(k: string) {
    if (phase === 'reveal') {
      if (k === 'DONE') void next();
      return;
    }
    if (phase !== 'quiz' || hold) return;
    const over = performance.now() >= endPerf;
    if (k === 'DONE') {
      // Enter with nothing typed before the question has played is a stray press, not an answer.
      if (over) void submit();
      else if (typed.length) early = true;
      return;
    }
    if (k === ' ' && single) return;
    // Typing on after Done takes the Done back.
    early = false;
    if (k === 'DEL') return void typed.pop();
    // Time from the end of the last play; an answer before it ends counts as instant.
    if (!firstKey || single) firstKey = Math.max(1, performance.now() - endPerf);
    if (!single) return void typed.push(k);
    typed = [k];
    if (over) void submit();
    else early = true;
  }

  async function submit() {
    if (phase !== 'quiz') return;
    const me = turn;
    phase = 'reveal';
    sounding = false;
    const got = typed.join('');
    const ok = sameText(item, got);
    const slow = single ? 1500 : 2500 + 300 * item.length;
    // Replays don't count against you: timing runs from the end of the last play.
    const ms = firstKey || slow;
    log.push({ item, got, ok, ms, timed: firstKey > 0, replays });
    practice.touch();
    n++;
    keep('');
    if (stage !== 'callsigns' && stage !== 'phrases') {
      await answer(map, `${prefix}${item}`, ok, ms, slow, !ok && single ? { want: item, got } : undefined);
    }
    if (me !== turn) return;
    // Strict mode: no answer now; they are all shown at the end of the round.
    if (strict()) {
      await wait(400);
      if (me === turn) await next();
      return;
    }
    const rows: RhythmRow[] = [];
    if (!ok && single && got) {
      const a = buildSchedule(item, { charWpm: receiveSpeeds().charWpm, leadIn: 0, tail: 0 });
      const b = buildSchedule(got, { charWpm: receiveSpeeds().charWpm, leadIn: 0, tail: 0 });
      rows.push({ label: 'Sent', marks: a.marks, tone: 'rx' }, { label: 'You typed', marks: b.marks, style: 'outline' });
    }
    last = { item, got, ok, rows };
    if (!ok) {
      await follow('sent', await playCw(item, { plain: true })).done;
      if (me !== turn) return;
      if (single && got && textTokens(got).length === 1) {
        await wait(250);
        if (me !== turn) return;
        await follow('got', await playCw(got, { plain: true })).done;
      }
    } else {
      void say(item);
      await wait(GO_ON);
      if (me === turn) await next();
    }
  }

  function wrap() {
    turn++;
    phase = 'wrap';
    forget();
    void keepAwake(false);
    const accuracy = log.filter((l) => l.ok).length / Math.max(1, log.length);
    void saveSession({
      mode: `pocket-${stage}`,
      seconds: before + practice.seconds(),
      partial: !!repeat || log.length < ROUND,
      sending: false,
      items: log.length,
      accuracy,
      wpm: receiveSpeeds().charWpm,
    });
    // Same rule as the copy drill: 90% (Koch) or 80% (LICW) opens the next lesson.
    opened = stage === 'characters' && !repeat && log.length >= ROUND ? lessonOpenedBy(accuracy) : null;
  }

  /** Ends the round with the answers so far: they are saved, but a part of a round opens no lesson. */
  function finishEarly() {
    if (!log.length || phase === 'wrap') return;
    engine.stopAll();
    wrap();
  }

  /** Moves to the opened lesson and starts a round in it. */
  function nextLesson() {
    if (!opened) return;
    settings.level[settings.track] = opened.id;
    void begin();
  }

  const threshold = $derived(advanceThreshold());
  const atEnd = $derived(trackLevels().at(-1)?.id === level.id);

  onDestroy(() => {
    turn++;
    signal.receiving = false;
    engine.stopAll();
    void keepAwake(false);
  });

  const right = $derived(log.filter((l) => l.ok).length);
  /** The time to the first key says how fast you knew one character; the questions left empty have none. */
  const timed = $derived(single ? log.filter((l) => l.timed) : []);
  const avgMs = $derived(timed.reduce((a, l) => a + l.ms, 0) / Math.max(1, timed.length));
  const replayed = $derived(log.filter((l) => l.replays > 0));
  const missed = $derived(log.filter((l) => !l.ok));
  /** Words of your own can hold any character. */
  const customKeys = $derived([...new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...distinct.flatMap(textTokens)])].filter((t) => t !== ' '));
  const miss = $derived(phase === 'reveal' && !!last && !last.ok && !strict());
  const right1 = $derived(phase === 'reveal' && !!last?.ok && !strict());
  /** On a computer that types its answers, Replay and Pause sit in one row with Done. */
  const inline = $derived(!keysDrawn() && (phase === 'quiz' || (phase === 'reveal' && !miss)));
  const speeds = $derived(receiveSpeeds());
  const drawn = $derived(last && !strict() ? buildSchedule(last.item, { charWpm: speeds.charWpm, leadIn: 0, tail: 0 }) : null);
  const title = $derived(stage === 'chunks' ? 'Short combinations' : stage.charAt(0).toUpperCase() + stage.slice(1));
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.defaultPrevented) return;
    // Esc ends the round and keeps the answers so far; with none, DrillFrame leaves.
    if (e.key === 'Escape' && log.length && (phase === 'quiz' || phase === 'reveal')) {
      e.preventDefault();
      finishEarly();
      return;
    }
    if (e.altKey && e.code === 'KeyR' && phase === 'quiz' && !hold) {
      e.preventDefault();
      if (!e.repeat) void replay();
      return;
    }
    if (forControl(e) || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter' && phase === 'ready') {
      e.preventDefault();
      void (kept ? carryOn() : begin());
    } else if (e.key === 'Enter' && hold) {
      e.preventDefault();
      void resume();
    } else if (miss) {
      if (e.key === 'Enter') {
        e.preventDefault();
        void next();
      } else if (e.key.toLowerCase() === 'r') void replay();
    }
  }}
/>

{#snippet controls()}
  {#if hold}<Button kind="primary" onclick={resume} hint="Enter">Resume</Button>
  {:else}<Button onclick={replay} hint="Alt+R" disabled={phase !== 'quiz'}>Replay</Button><Button onclick={pause} disabled={phase !== 'quiz'}>Pause</Button>{/if}
  {#if log.length && !upright.current}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
{/snippet}

{#snippet beside()}
  <RoundLog rows={log.map((l) => ({ sent: align(textTokens(l.item), textTokens(l.got)).filter((o) => o.op !== 'ins').map((o) => ({ t: o.want, state: o.op === 'match' ? 'ok' : 'miss' })), got: l.got, ok: l.ok }))} />
{/snippet}

<DrillFrame
  title={title}
  eyebrow="{level.name}{upright.current && phase !== 'ready' ? '' : ` · ${speedShort(speeds.charWpm, speeds.effectiveWpm)}`}"
  back="pocket"
  side={(phase === 'quiz' || phase === 'reveal') && !strict() ? beside : undefined}
  count={phase === 'quiz' || phase === 'reveal' ? `${Math.min(n + (phase === 'quiz' ? 1 : 0), total)} / ${total}` : ''}
  running={phase !== 'ready' && phase !== 'wrap' && phase !== 'empty'}
  review={miss}
  leave={log.length && (phase === 'quiz' || phase === 'reveal') ? { label: 'Finish now', onclick: finishEarly } : undefined}
  answers={phase === 'quiz' || phase === 'reveal' || phase === 'wrap' ? log.map((l) => (strict() && phase !== 'wrap' ? 'in' : l.ok ? 'ok' : 'miss')) : undefined}
  {total}
  waiting={phase === 'quiz'}
  setup={phase === 'ready'}
  chars={stage === 'characters' ? level.known : undefined}
>
  {#if phase === 'ready'}
    <div class="intro">
      {#if kept}
        <p class="how">You answered {kept.log.length} of {kept.repeat?.length ?? ROUND} questions before you left this round.</p>
        <p class="muted">You can carry on with the next question, or start again. Starting again drops the answers you gave.</p>
      {:else}
        <p class="how">{single ? 'Listen, then press the key for what you heard.' : 'Listen, type what you heard, then press Done.'}</p>
        <p class="muted">There are {ROUND} questions{stage === 'characters' ? ` from the ${level.known.length} characters in your lessons so far` : ''}.{stage === 'phrases' ? ' Use the space key between words.' : ''}</p>
      {/if}
    </div>
  {:else if phase === 'loading'}
    <div class="grow" aria-busy="true"><Display /></div>
  {:else if phase === 'empty'}
    {#if stage === 'custom'}<p>Choose at least 2 different characters or words for your custom set.</p>
    {:else}<p>Your lesson ({level.name}) doesn't have enough characters for {title.toLowerCase()} yet.</p>{/if}
  {:else if phase === 'learn'}
    {#snippet shape()}<RhythmView rows={[{ label: '', marks: buildSchedule(learnItem, { charWpm: speeds.charWpm, leadIn: 0, tail: 0 }).marks, tone: 'rx' }]} labelWidth={0} unit={1.2 / speeds.charWpm} center />{/snippet}
    <div class="grow">
      <Display label={learnAt.of > 1 ? `New character ${learnAt.n} of ${learnAt.of}` : 'New character'} tone="rx" live meta="{speeds.charWpm} wpm" foot={learnItem && !strict() ? shape : undefined}>
        {#if learnItem}
          <TokenText tokens={[{ t: learnItem }]} size="display" />
          {#if signName(learnItem)}<p>{signName(learnItem)}</p>{/if}
          <p class="muted">{learnPlay ? `Playing ${learnPlay} of 3` : 'Listen'}</p>
        {/if}
      </Display>
    </div>
  {:else if phase === 'wrap'}
    {#snippet notes()}
      {#if repeat}<p>Repeating missed questions doesn't count towards the next lesson.</p>
      {:else if log.length < ROUND}<p>You answered {log.length} of {ROUND} questions.</p>
      {:else if opened}<p>You can move on to {opened.name}. It adds <span class="mono">{opened.added.map(displayToken).join(' ')}</span>.</p>
      {:else if stage === 'characters' && atEnd}<p>You are on the last lesson.</p>{/if}
    {/snippet}
    {#snippet review()}
      <ul class="misses">
        {#each missed as m, i (i)}
          <li><Compare want={m.item} got={m.got} small /><Button onclick={() => (engine.stopAll(), void playCw(m.item, { plain: true }))}>Hear it again</Button></li>
        {/each}
      </ul>
    {/snippet}
    <RoundEnd
      items={[
        { label: 'Right', value: `${right} of ${log.length}`, tone: right / log.length >= threshold ? 'ok' : '' },
        ...(timed.length ? [{ label: 'Average answer time', value: (avgMs / 1000).toFixed(1), unit: 's' }] : []),
        { label: 'Replayed', value: replayed.length },
      ]}
      rows={log.map((l) => ({ want: l.item, got: l.got }))}
      partial={log.length < total}
      lesson={opened ? { label: 'Next lesson', onclick: nextLesson } : null}
      again={{ label: 'Another round', onclick: () => void begin() }}
      more={[
        ...(missed.length ? [{ label: missed.length === 1 ? 'Repeat the missed question' : `Repeat ${missed.length} missed questions`, onclick: missedAgain }] : []),
        { label: 'All rounds', href: href('pocket') },
      ]}
      {notes}
      review={missed.length ? review : undefined}
      reviewLabel={missed.length === 1 ? 'Review 1 miss' : `Review ${missed.length} misses`}
      missed
    />
  {:else}
    <div class="grow" aria-live="polite">
      {#if (miss || right1) && last && drawn}
        {#snippet foot()}
          {#if last!.rows.length}<RhythmView rows={last!.rows.map((r, k) => ({ ...r, played: played(k ? 'got' : 'sent') }))} labelWidth={72} height={14} unit={1.2 / speeds.charWpm} />
          {:else}<RhythmView rows={[{ label: '', marks: drawn!.marks, chars: drawn!.chars, tone: 'rx', played: played('sent') }]} labelWidth={0} height={14} unit={1.2 / speeds.charWpm} center />{/if}
        {/snippet}
        <Display label={last.ok ? 'Right' : 'Missed'} tone={last.ok ? 'ok' : 'miss'} meta="{speeds.charWpm} wpm" sweep={last.ok ? GO_ON : 0} {foot}>
          <Compare want={last.item} got={last.got} />
        </Display>
      {:else if hold}
        <Display label="Paused" meta="{speeds.charWpm} wpm"><p class="cue still">Paused</p><p class="muted">The same question plays again when you resume.</p></Display>
      {:else}
        <Display label={early ? 'Answer entered' : sounding ? 'Receiving' : 'Type what you heard'} tone="rx" live={sounding} meta="{speeds.charWpm} wpm">
          {#if sounding && !typed.length}<p class="cue">Listen</p>{:else}<Typed {typed} caret={!single} />{/if}
          {#if early}<p class="muted">Your answer will be checked when the sound ends.</p>{/if}
        </Display>
      {/if}
    </div>
    {#if !miss}<Keyboard {onkey} showSpace={stage === 'phrases' || (stage === 'custom' && !single)} showDone={!single} showDel={!single} go={typed.length > 0} disabled={phase !== 'quiz' || hold} keys={stage === 'custom' ? (single ? customSet.chars : customKeys) : level.known} also={stage === 'custom' ? distinct : []} actions={inline ? controls : undefined} />{/if}
  {/if}

  {#snippet footer()}
    {#if phase === 'ready'}
      {#if kept}<Button kind="primary" onclick={carryOn} hint="Enter">Resume round</Button><Button onclick={() => begin()}>Start again</Button>
      {:else}<Button kind="primary" onclick={() => begin()} hint="Enter">Start</Button>{/if}
    {:else if phase === 'empty'}
      {#if stage === 'custom'}<Button kind="primary" href={href('pocket', 'custom')}>Edit custom set</Button>
      {:else}<Button kind="primary" href={href('pocket')}>All rounds</Button>{/if}
    {:else if phase === 'learn'}<Button onclick={skipLearn}>Skip to the questions</Button>
    {:else if miss}
      <Button kind="primary" onclick={() => next()} hint="Enter">Next</Button>
      <Button onclick={replay} hint="R">Replay</Button>
      {#if single && last?.got}<Button onclick={playBoth}>Play both</Button>{/if}
      {#if !upright.current}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
    {:else if (phase === 'quiz' || phase === 'reveal') && !inline}{@render controls()}{/if}
  {/snippet}
</DrillFrame>

<style>
  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    max-width: var(--reading);
  }

  .cue {
    color: var(--rx);
    font-size: var(--size-big);
    font-weight: var(--weight-strong);
  }

  .still {
    color: var(--muted);
  }

  .misses {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
    gap: 0 var(--s-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .misses li {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-1);
    padding: var(--s-2) 0;
    border-bottom: var(--hairline) solid var(--line);
  }
</style>
