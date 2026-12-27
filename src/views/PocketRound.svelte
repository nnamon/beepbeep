<script lang="ts">
  // A pocket round: learn new characters, then 20 questions answered on the
  // full keyboard. A miss plays the right answer and your pick back to back.
  // In LICW strict mode the answers are shown only at the end.
  import { againKind } from '../lib/state/today.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import Button from '../ui/Button.svelte';
  import Icon from '../ui/Icon.svelte';
  import Keyboard from '../ui/Keyboard.svelte';
  import Readout from '../ui/Readout.svelte';
  import TokenText from '../ui/TokenText.svelte';
  import RhythmView, { type RhythmRow } from '../ui/RhythmView.svelte';
  import { engine, IS_IOS } from '../lib/audio/engine';
  import { follow, played } from '../lib/audio/sounding.svelte';
  import Correction from '../ui/Correction.svelte';
  import { nameOf } from '../lib/train/compare';
  import { say } from '../lib/audio/speech';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { signal } from '../lib/state/signal.svelte';
  import { go, href } from '../lib/state/router.svelte';
  import { advanceThreshold, answer, currentLevel, lessonOpenedBy, playCw, receiveSpeeds, saveSession, stats, trackLevels, wait } from '../lib/train/session';
  import type { Level } from '../lib/train/courses';
  import Misses from '../ui/Misses.svelte';
  import Compare from '../ui/Compare.svelte';
  import Typed from '../ui/Typed.svelte';
  import RoundBar from '../ui/RoundBar.svelte';
  import { drillFocus } from '../lib/state/focus.svelte';
  import { pickNext, type ItemStat } from '../lib/train/srs';
  import { items, type Material } from '../lib/train/generate';
  import { CHUNKS, COMMON_WORDS, QSO_WORDS, usesOnly, wordsFromKnown } from '../lib/train/words';
  import { buildSchedule } from '../lib/morse/schedule';
  import { displayToken, signName } from '../lib/morse/code';
  import { sameText, textTokens } from '../lib/util/text';
  import { mulberry32, pick, randomSeed, shuffle } from '../lib/util/random';
  import { keepAwake } from '../lib/util/wakelock';
  import { getKv } from '../lib/state/db';
  import { customSetOf } from '../lib/state/records';
  import { forControl } from '../lib/util/keys';
  import { practiceClock } from '../lib/util/clock';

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
  const rng = mulberry32(randomSeed());
  // Re-read at the start of each round, so a lesson opened at the wrap-up applies to the next one.
  let level = $state.raw(currentLevel());
  let known = new Set(currentLevel().known);
  let opened = $state<Level | null>(null);
  const single = $derived(stage === 'characters' || (stage === 'custom' && !customSet.words.length));
  signal.receiving = true;
  $effect(() => (phase !== 'ready' && phase !== 'wrap' && phase !== 'empty' ? drillFocus() : undefined));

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


  onMount(() => {
    if (!untrack(() => now)) return;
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
    if (stage === 'custom' && !customSet.chars.length && !customSet.words.length) {
      customSet = customSetOf(await getKv('pocket.custom', null).catch(() => customSet));
    }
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

  async function next() {
    last = null;
    turn++;
    engine.stopAll();
    if (n >= total) return wrap();
    item = pickItem();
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
    if (single) typed = [];
    endPerf = Infinity;
    const pb = await playCw(item);
    if (me !== turn || mine !== playing) return;
    endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
    await wait(Math.max(0, endPerf - performance.now()));
    if (me !== turn || mine !== playing) return;
    if (early) return submit();
    await pb.done;
  }

  function onkey(k: string) {
    if (phase === 'reveal') {
      if (k === 'DONE') void next();
      return;
    }
    if (phase !== 'quiz') return;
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
    const got = typed.join('');
    const ok = sameText(item, got);
    const slow = single ? 1500 : 2500 + 300 * item.length;
    // Replays don't count against you: timing runs from the end of the last play.
    const ms = firstKey || slow;
    log.push({ item, got, ok, ms, timed: firstKey > 0, replays });
    practice.touch();
    n++;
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
      await wait(800);
      if (me === turn) await next();
    }
  }

  function wrap() {
    turn++;
    phase = 'wrap';
    void keepAwake(false);
    const accuracy = log.filter((l) => l.ok).length / Math.max(1, log.length);
    void saveSession({
      mode: `pocket-${stage}`,
      seconds: practice.seconds(),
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

  const pairs = $derived.by(() => {
    const c = new Map<string, { want: string; got: string; n: number }>();
    for (const l of log) {
      if (l.ok || !l.got) continue;
      const id = `${l.item} ${l.got}`;
      const p = c.get(id) ?? { want: l.item, got: l.got, n: 0 };
      p.n++;
      c.set(id, p);
    }
    return [...c.values()].sort((a, b) => b.n - a.n).slice(0, 5);
  });
  /** Prosigns by their letters, as they are written everywhere else. */
  const shownAs = (t: string) => textTokens(t).map(displayToken).join('');
  const right = $derived(log.filter((l) => l.ok).length);
  /** The time to the first key says how fast you knew one character; the questions left empty have none. */
  const timed = $derived(single ? log.filter((l) => l.timed) : []);
  const avgMs = $derived(timed.reduce((a, l) => a + l.ms, 0) / Math.max(1, timed.length));
  const replayed = $derived(log.filter((l) => l.replays > 0));
  const missed = $derived(log.filter((l) => !l.ok));
  /** Words of your own can hold any character. */
  const customKeys = $derived([...new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...distinct.flatMap(textTokens)])].filter((t) => t !== ' '));
  const title = $derived(stage === 'chunks' ? 'Short combinations' : stage.charAt(0).toUpperCase() + stage.slice(1));
</script>

<svelte:window
  onkeydown={(e) => {
    // As in the other drills: Esc ends the round and keeps the answers so far; with none, or after the round, it leaves.
    if (e.key === 'Escape') {
      if (log.length && (phase === 'quiz' || phase === 'reveal')) finishEarly();
      else go('pocket');
      return;
    }
    if (e.altKey && e.code === 'KeyR' && phase === 'quiz') {
      e.preventDefault();
      if (!e.repeat) void replay();
      return;
    }
    if (forControl(e) || e.repeat) return;
    if (e.key === 'Enter' && phase === 'ready') {
      e.preventDefault();
      void begin();
    } else if (e.key === 'Enter' && phase === 'wrap') {
      // Enter does what the first button does.
      e.preventDefault();
      if (opened) nextLesson();
      else void begin();
    } else if (e.key === 'Enter' && phase === 'reveal' && last && !last.ok) {
      e.preventDefault();
      void next();
    }
  }}
/>

<section class="round">
  <div class="top">
    <a class="back" href={href('pocket')} aria-label="Back to Pocket"><Icon name="back" size={18} /></a>
    <span class="muted">{stage === 'characters' ? level.name : title}</span>
    {#if log.length && (phase === 'quiz' || phase === 'reveal')}<button type="button" class="finish" onclick={finishEarly}>Finish now</button>{/if}
    {#if phase === 'quiz' || phase === 'reveal'}<span class="num muted">{Math.min(n + (phase === 'quiz' ? 1 : 0), total)} / {total}</span>{/if}
  </div>
  <RoundBar answers={log.map((l) => (strict() && phase !== 'wrap' ? 'in' : l.ok ? 'ok' : 'miss'))} {total} waiting={phase === 'quiz'} />

  {#if phase === 'ready'}
    <div class="center well">
      <p class="muted">The round has {ROUND} questions{stage === 'characters' ? ` from the ${level.known.length} characters in your lessons so far` : ''}.{#if stage === 'phrases'}&#32;Use the space key between words.{/if}</p>
      <button type="button" class="play start" onclick={() => begin()} aria-label="Start the round"><Icon name="play" size={40} /></button>
      <span class="muted">Start</span>
    </div>
  {:else if phase === 'loading'}
    <div class="center well" aria-busy="true"></div>
  {:else if phase === 'empty'}
    {#if stage === 'custom'}
      <p>Choose at least 2 different characters or words for your custom set.</p>
      <div class="actions"><Button kind="primary" href={href('pocket', 'custom')}>Edit custom set</Button></div>
    {:else}
      <p class="muted">Your lesson ({level.name}) doesn't have enough characters for {title.toLowerCase()} yet. </p>
      <div class="actions"><Button kind="primary" href={href('pocket')}>All rounds</Button></div>
    {/if}
  {:else if phase === 'learn'}
    <div class="center well rx">
      <span class="label">{learnAt.of > 1 ? `New character ${learnAt.n} of ${learnAt.of}` : 'New character'}</span>
      {#if learnItem}
        <TokenText tokens={[{ t: learnItem }]} size="display" />
        {#if signName(learnItem)}<p>{signName(learnItem)}</p>{/if}
        {#if !strict()}<div class="rhythm"><RhythmView rows={[{ label: '', marks: buildSchedule(learnItem, { charWpm: receiveSpeeds().charWpm, leadIn: 0, tail: 0 }).marks, tone: 'rx' }]} labelWidth={0} unit={1.2 / receiveSpeeds().charWpm} center /></div>{/if}
        <p class="muted">{learnPlay ? `Playing ${learnPlay} of 3` : 'Listen'}</p>
      {/if}
    </div>
    <div class="actions skip"><Button onclick={skipLearn}>Skip to the questions</Button></div>
  {:else if phase === 'wrap'}
    <Readout
      big
      items={[
        { label: 'Right', value: `${right} of ${log.length}`, tone: right / log.length >= threshold ? 'ok' : '' },
        ...(timed.length ? [{ label: 'Average time to your first key press', value: (avgMs / 1000).toFixed(1), unit: 's' }] : []),
        { label: 'Replayed', value: replayed.length },
      ]}
    />
    {#if opened}
      <p class="opened">You got {right} of {log.length} right. {opened.name} adds <span class="mono">{opened.added.map(displayToken).join(' ')}</span>.</p>
    {:else if stage === 'characters'}
      <p class="muted">{repeat ? "You repeated the questions you missed. This round doesn't count towards the next lesson." : atEnd ? 'This is the last lesson. You can repeat the round.' : `${log.length < ROUND ? `You answered ${log.length} of ${ROUND} questions. ` : ''}If you score at least ${Math.round(threshold * 100)}% in a full round, BeepBeep suggests the next lesson.`}</p>
    {/if}
    <Correction rows={log.map((l) => ({ want: l.item, got: l.got }))} />
    {#if missed.length}
      <Misses misses={missed.map((l) => ({ want: l.item, got: l.got, charWpm: receiveSpeeds().charWpm, effectiveWpm: receiveSpeeds().effectiveWpm }))} />
    {/if}
    {#if replayed.length}
      <p class="muted">Replayed: <span class="mono">{[...new Set(replayed.map((l) => shownAs(l.item)))].join(' ')}</span></p>
    {/if}
    {#if pairs.length}
      <h3>Mixed up</h3>
      <ul class="pairs">
        {#each pairs as p (`${p.want} ${p.got}`)}
          <li>You typed <span class="mono">{shownAs(p.got)}</span> instead of <span class="mono">{shownAs(p.want)}</span>{#if p.n > 1}<span class="muted">, {p.n} times</span>{/if}</li>
        {/each}
      </ul>
    {/if}
    <div class="actions">
      {#if opened}<Button kind="primary" onclick={nextLesson}>Next lesson</Button>{/if}
      <Button kind={opened ? 'secondary' : againKind()} onclick={() => begin()}>{opened ? `Stay on ${level.name}` : 'Another round'}</Button>
      {#if missed.length}<Button onclick={missedAgain}>{missed.length === 1 ? 'Repeat the missed question' : `Repeat ${missed.length} missed questions`}</Button>{/if}
      <Button href={href('pocket')}>All rounds</Button>
    </div>
  {:else}
    <div class="center well {phase === 'reveal' && last && !strict() ? (last.ok ? 'ok' : 'miss') : 'rx'}" aria-live="polite">
      <button type="button" class="play" onclick={replay} aria-label="Play again" disabled={phase !== 'quiz' && !(phase === 'reveal' && last && !last.ok)}>
        <Icon name="play" size={40} />
      </button>
      {#if phase === 'reveal' && last && !strict()}
        <span class="label">{last.ok ? 'Right' : 'It was'}</span>
        <Compare want={last.item} got={last.got} />
        {#if last.rows.length && !strict()}<div class="rhythm"><RhythmView rows={last.rows.map((r, k) => ({ ...r, played: played(k ? 'got' : 'sent') }))} labelWidth={90} unit={1.2 / receiveSpeeds().charWpm} /></div>{/if}
      {:else}
        <span class="muted">{early ? 'Answer entered. BeepBeep checks it when the sound ends.' : 'Press Play to hear it again.'}</span>
        <Typed {typed} caret={!single} />
      {/if}
    </div>
    <div class="kb">
      {#if phase === 'reveal' && last && !last.ok}
        <div class="after">
          {#if single && last.got}<Button onclick={playBoth}>Play both</Button>{/if}
          <Button kind="primary" wide onclick={next} hint="Enter">Next</Button>
        </div>
      {/if}
      <Keyboard {onkey} showSpace={stage === 'phrases' || (stage === 'custom' && !single)} showDone={!single} showDel={!single} go={typed.length > 0} disabled={phase !== 'quiz'} keys={stage === 'custom' ? (single ? customSet.chars : customKeys) : level.known} also={stage === 'custom' ? distinct : []} />
    </div>
  {/if}
</section>

<style>
  .after {
    display: flex;
    gap: var(--s-1);
  }

  @media (max-width: 600px) {
    .skip :global(.btn) {
      width: 100%;
    }
  }

  .round {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    width: 100%;
    max-width: 560px;
    margin: 0 auto;

    /* Roughly the screen less the header, its padding and the notch and home bar. */
    min-height: calc(100dvh - 200px - var(--safe-top) - var(--safe-bottom));
  }

  /* While a phone hides the header and the tabs, the round has their height too. */
  :global(:root[data-focus]) .round {
    min-height: calc(100dvh - var(--s-4) - var(--safe-top) - var(--safe-bottom));
  }

  /* On a larger screen the display is as tall as the other drills' and no taller. */
  @media (min-width: 761px) and (min-height: 501px) {
    .round,
    :global(:root[data-focus]) .round {
      min-height: 0;
    }

    .center.well {
      min-height: 360px;
    }
  }

  .top {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    justify-content: space-between;
  }

  .back {
    color: var(--muted);
    min-width: var(--target-min);
    min-height: var(--target-min);
    display: inline-flex;
    align-items: center;
  }

  .finish {
    min-height: var(--target-min);
    margin-left: auto;
    padding: 0 var(--s-1);
    border: 0;
    background: none;
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
  }

  .center {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-1);
    padding: var(--s-2) 0;
    text-align: center;
    flex: 1;
  }

  .well {
    justify-content: center;
    border: var(--hairline) solid var(--line);
    border-top: 2px solid var(--line);
    border-radius: var(--radius);
    background: var(--well);
  }

  .well > p {
    padding: 0 var(--s-2);
  }

  .well.rx {
    border-top-color: var(--rx);
  }

  .well.ok {
    border-top-color: var(--ok);
  }

  .well.miss {
    border-top-color: var(--fault);
  }

  .ok > .label {
    color: var(--ok);
  }

  .miss > .label {
    color: var(--fault);
  }

  .play {
    width: 112px;
    height: 112px;
    border-radius: 50%;
    border: 2px solid var(--rx);
    background: var(--rx-soft);
    color: var(--rx);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-bottom: var(--s-1);
  }

  .play.start {
    border-color: var(--signal);
    background: var(--signal-fill);
    color: var(--signal-ink);
  }

  /* Pressed: it gives a little, as the answer keys do. */
  .play:active:not(:disabled) {
    transform: translateY(1px);
    border-color: var(--ink);
  }

  @media (prefers-reduced-motion: reduce) {
    .play:active:not(:disabled) {
      transform: none;
    }
  }

  /* The answer is in: it matters more than playing the sound again. */
  .miss > .play {
    width: 72px;
    height: 72px;
  }

  .play:disabled {
    opacity: 0.6;
  }

  .rhythm {
    width: 100%;
    max-width: 360px;
    padding: 0 var(--s-2);
  }

  .kb {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    margin-top: auto;
  }

  .opened {
    border-left: 2px solid var(--ok);
    padding-left: var(--s-1);
  }

  .pairs {
    list-style: none;
    padding: 0;
    margin: 0;
  }


  .actions {
    display: flex;
    gap: var(--s-1);
    flex-wrap: wrap;
  }

  /* On phones the answer keys stay on screen just above the tab bar, whatever the screen height. */
  @media (max-width: 760px) and (min-height: 501px) {
    .kb {
      position: sticky;
      bottom: calc(var(--tabbar) + var(--s-1));
      background: var(--bg);
      padding-top: var(--s-1);
      z-index: 5;
    }

    /*
     * After a miss the keys are off until Next, and on most phones they would cover the answer.
     * Next takes their place at the bottom, and the keys come back with the next one.
     */
    .kb:has(> .after) > :global(.kb) {
      display: none;
    }
  }

  /* Short phones (an iPhone SE in Safari): a smaller play button and tighter spacing, so the answer still fits. */
  @media (max-width: 760px) and (min-height: 501px) and (max-height: 600px) {
    .round {
      gap: var(--s-1);
    }

    .center {
      padding: var(--s-1) 0;
    }

    .play {
      width: 72px;
      height: 72px;
    }
  }

  /* A phone on its side: the answer keys go beside the round instead of below the fold. */
  @media (orientation: landscape) and (max-height: 500px) {
    .round {
      min-height: 0;
      gap: var(--s-1);
    }

    .round:has(> .kb) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-rows: auto auto 1fr;
      gap: var(--s-1) var(--s-4);
      align-items: start;
      max-width: 1000px;
    }

    .round:has(> .kb) > * {
      grid-column: 1;
    }

    .round > .kb {
      grid-column: 2;
      grid-row: 1 / -1;
      margin-top: 0;
    }

    .center {
      padding: 0;
    }

    .play {
      width: 72px;
      height: 72px;
    }
  }
</style>
