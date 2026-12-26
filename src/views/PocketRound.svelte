<script lang="ts">
  // A pocket round: learn new characters, then 20 questions answered on the
  // full keyboard. A miss plays the right answer and your pick back to back.
  // In LICW strict mode the answers are shown only at the end.
  import { againKind } from '../lib/state/today.svelte';
  import { onDestroy } from 'svelte';
  import Button from '../ui/Button.svelte';
  import Icon from '../ui/Icon.svelte';
  import Keyboard from '../ui/Keyboard.svelte';
  import Readout from '../ui/Readout.svelte';
  import TokenText from '../ui/TokenText.svelte';
  import RhythmView, { type RhythmRow } from '../ui/RhythmView.svelte';
  import { engine } from '../lib/audio/engine';
  import { say } from '../lib/audio/speech';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { signal } from '../lib/state/signal.svelte';
  import { go, href } from '../lib/state/router.svelte';
  import { advanceThreshold, answer, currentLevel, lessonOpenedBy, playCw, receiveSpeeds, saveSession, stats, wait } from '../lib/train/session';
  import type { Level } from '../lib/train/courses';
  import Compare from '../ui/Compare.svelte';
  import RoundBar from '../ui/RoundBar.svelte';
  import { drillFocus } from '../lib/state/focus.svelte';
  import { encodePart } from '../lib/util/path';
  import { pickNext, type ItemStat } from '../lib/train/srs';
  import { items, type Material } from '../lib/train/generate';
  import { CHUNKS, COMMON_WORDS, QSO_WORDS, usesOnly, wordsFromKnown } from '../lib/train/words';
  import { buildSchedule } from '../lib/morse/schedule';
  import { displayToken, signName } from '../lib/morse/code';
  import { textTokens } from '../lib/util/text';
  import { mulberry32, pick, randomSeed } from '../lib/util/random';
  import { keepAwake } from '../lib/util/wakelock';
  import { getKv } from '../lib/state/db';
  import { customSetOf } from '../lib/state/records';
  import { forControl } from '../lib/util/keys';

  let { stage, customSet: initialSet }: { stage: string; customSet: { chars: string[]; words: string[] } } = $props();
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

  let phase = $state<'ready' | 'loading' | 'learn' | 'quiz' | 'reveal' | 'wrap' | 'empty'>('ready');
  let n = $state(0);
  let item = $state('');
  let typed = $state<string[]>([]);
  let learnItem = $state('');
  let learnPlay = $state(0);
  let last = $state<{ item: string; got: string; ok: boolean; rows: RhythmRow[] } | null>(null);
  let log = $state<{ item: string; got: string; ok: boolean; ms: number; replays: number }[]>([]);
  let replays = 0;
  let pool: string[] = [];
  let map = new Map<string, ItemStat>();
  let recent: string[] = [];
  let endPerf = 0;
  let firstKey = 0;
  /**
   * Bumped for each new question, each new round and on leaving. Anything
   * still waiting from an earlier question (a reveal, the next question)
   * checks it and stops, so nothing plays after you have moved on.
   */
  let turn = 0;
  const startedAt = Date.now();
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
        return [...customSet.chars, ...customSet.words];
      // Generated, then kept only if they use the characters you know.
      case 'callsigns':
      case 'phrases':
        return [...new Set(items(rng, stage, known, 80).filter((x) => usesOnly(x, known)))];
      default:
        return [];
    }
  }


  async function begin() {
    const me = ++turn;
    engine.stopAll();
    level = currentLevel();
    known = new Set(level.known);
    opened = null;
    n = 0;
    log = [];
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
    const fresh = stage === 'characters' ? level.added.filter((c) => !(map.get(`rx:${c}`)?.seen)) : [];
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
    for (const c of fresh) {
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
    if (stage === 'callsigns' || stage === 'phrases') return pick(rng, pool);
    const keys = pool;
    const m = new Map([...map].map(([k, v]) => [k.slice(prefix.length), v]));
    const it = pickNext(rng, keys, m, recent);
    recent = [...recent, it].slice(-3);
    return it;
  }

  async function next() {
    turn++;
    engine.stopAll();
    if (n >= ROUND) return wrap();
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
      return void (await playCw(item, { plain: true }));
    }
    replays++;
    engine.stopAll();
    await play();
  }

  async function play() {
    endPerf = Infinity;
    const pb = await playCw(item);
    endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
    await pb.done;
  }

  function onkey(k: string) {
    if (phase === 'reveal') {
      if (k === 'DONE') void next();
      return;
    }
    if (phase !== 'quiz') return;
    if (k === 'DEL') return void typed.pop();
    // Enter with nothing typed before the question has played is a stray press, not an answer.
    if (k === 'DONE') return void (typed.length || performance.now() >= endPerf ? submit() : undefined);
    if (k === ' ' && single) return;
    // Time from the end of the last play; an answer before it ends counts as instant.
    if (!firstKey) firstKey = Math.max(1, performance.now() - endPerf);
    typed.push(k);
    if (single) void submit();
  }

  async function submit() {
    if (phase !== 'quiz') return;
    const me = turn;
    phase = 'reveal';
    const got = typed.join('');
    const ok = textTokens(got).join('') === textTokens(item).join('');
    const slow = single ? 1500 : 2500 + 300 * item.length;
    // Replays don't count against you: timing runs from the end of the last play.
    const ms = firstKey || slow;
    log.push({ item, got, ok, ms, replays });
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
      rows.push({ label: 'It was', marks: a.marks }, { label: 'Your pick', marks: b.marks, style: 'outline' });
    }
    last = { item, got, ok, rows };
    if (!ok) {
      await (await playCw(item, { plain: true })).done;
      if (me !== turn) return;
      if (single && got && textTokens(got).length === 1) {
        await wait(250);
        if (me !== turn) return;
        await (await playCw(got, { plain: true })).done;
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
      seconds: Math.round((Date.now() - startedAt) / 1000),
      sending: false,
      items: log.length,
      accuracy,
      wpm: receiveSpeeds().charWpm,
    });
    // Same rule as the copy drill: 90% (Koch) or 80% (LICW) opens the next lesson.
    opened = stage === 'characters' && log.length >= ROUND ? lessonOpenedBy(accuracy) : null;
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

  onDestroy(() => {
    turn++;
    signal.receiving = false;
    engine.stopAll();
    void keepAwake(false);
  });

  const pairs = $derived.by(() => {
    const c = new Map<string, number>();
    for (const l of log) if (!l.ok && l.got) c.set(`${l.item}>${l.got}`, (c.get(`${l.item}>${l.got}`) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  });
  /** The pair mixed up most, if both are characters of this lesson: Tell two apart practises it. */
  const mixed = $derived(pairs.map(([p]) => p.split('>')).find((p) => p.every((c) => level.known.includes(c))) ?? null);
  const right = $derived(log.filter((l) => l.ok).length);
  const avgMs = $derived(log.length ? log.reduce((a, l) => a + l.ms, 0) / log.length : 0);
  const replayed = $derived(log.filter((l) => l.replays > 0));
  const missed = $derived(log.filter((l) => !l.ok));
  const title = $derived(stage.charAt(0).toUpperCase() + stage.slice(1));
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape') {
      go('pocket');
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
    <span class="num muted">{Math.min(n + (phase === 'quiz' ? 1 : 0), ROUND)} / {ROUND}</span>
  </div>
  <RoundBar answers={log.map((l) => (strict() && phase !== 'wrap' ? 'in' : l.ok ? 'ok' : 'miss'))} total={ROUND} />

  {#if phase === 'ready'}
    <div class="center well">
      <p class="muted">This round asks {ROUND} questions{stage === 'characters' ? ` from the ${level.known.length} characters you know` : ''}.</p>
      <button type="button" class="play start" onclick={begin} aria-label="Start the round"><Icon name="play" size={40} /></button>
      <span class="muted">Start</span>
    </div>
  {:else if phase === 'loading'}
    <div class="center well" aria-busy="true"></div>
  {:else if phase === 'empty'}
    {#if stage === 'custom'}
      <p class="muted">Add at least 2 characters or words to your custom set on the Pocket screen.</p>
    {:else}
      <p class="muted">Your lesson ({level.name}) doesn't have enough characters for {title.toLowerCase()} yet. Pick another round, or build a custom set.</p>
    {/if}
  {:else if phase === 'learn'}
    <div class="center well rx">
      <span class="label">New character</span>
      {#if learnItem}
        <TokenText tokens={[{ t: learnItem }]} size="display" />
        {#if signName(learnItem)}<p>{signName(learnItem)}</p>{/if}
        <p class="muted">{learnPlay ? `Playing ${learnPlay} of 3` : 'Listen'}</p>
      {/if}
    </div>
    <div class="actions"><Button onclick={skipLearn}>Skip to the questions</Button></div>
  {:else if phase === 'wrap'}
    <Readout
      big
      items={[
        { label: 'Right', value: `${right} of ${log.length}`, tone: right / log.length >= threshold ? 'ok' : '' },
        { label: 'Average answer', value: (avgMs / 1000).toFixed(1), unit: 's' },
        { label: 'Replayed', value: replayed.length },
      ]}
    />
    {#if opened}
      <p class="opened">You scored {Math.round(threshold * 100)}% or more. Move on to {opened.name} to add <span class="mono">{opened.added.map(displayToken).join(' ')}</span>.</p>
    {:else if stage === 'characters'}
      <p class="muted">{log.length < ROUND ? `You stopped at ${log.length} of ${ROUND}, and your answers are saved. ` : ''}Score {Math.round(threshold * 100)}% or more across a full round to move on to the next lesson.</p>
    {/if}
    {#if missed.length}
      <h3>Missed</h3>
      <ul class="missed">
        {#each missed as l, k (k)}
          <li><span class="mono">{l.item}</span> <span class="muted">you typed {l.got || 'nothing'}</span></li>
        {/each}
      </ul>
    {/if}
    {#if replayed.length}
      <p class="muted">Replayed: <span class="mono">{[...new Set(replayed.map((l) => l.item))].join(' ')}</span></p>
    {/if}
    {#if pairs.length}
      <h3>Mixed up</h3>
      <ul class="pairs">
        {#each pairs as [p, count] (p)}
          <li class="mono">{p.split('>')[0]} as {p.split('>')[1]} <span class="muted num">×{count}</span></li>
        {/each}
      </ul>
    {/if}
    <div class="actions">
      {#if opened}<Button kind="primary" onclick={nextLesson}>Next lesson</Button>{/if}
      <Button kind={opened ? 'secondary' : againKind()} onclick={begin}>{opened ? `Stay on ${level.name}` : 'Another round'}</Button>
      {#if mixed}<Button href={href('practice', 'pair', encodePart(mixed[0]), encodePart(mixed[1]))}>Tell {displayToken(mixed[0])} and {displayToken(mixed[1])} apart</Button>{/if}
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
        {#if last.rows.length && !strict()}<div class="rhythm"><RhythmView rows={last.rows} labelWidth={90} unit={1.2 / receiveSpeeds().charWpm} /></div>{/if}
      {:else}
        <span class="muted">Tap to replay</span>
        <p class="typed mono">{typed.join('') || ' '}</p>
      {/if}
    </div>
    <div class="kb">
      {#if phase === 'reveal' && last && !last.ok}
        <Button kind="primary" wide onclick={next} hint="Enter">Next</Button>
      {/if}
      <Keyboard {onkey} showSpace={!single} showDone={!single} disabled={phase !== 'quiz'} keys={stage === 'custom' ? undefined : level.known} />
    </div>
  {/if}
</section>

<style>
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
    background: var(--signal);
    color: var(--signal-ink);
  }

  .play:disabled {
    opacity: 0.6;
  }

  .typed {
    font-size: var(--size-xl);
    font-weight: var(--weight-strong);
    line-height: 1.2;
    min-height: 1.2em;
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

  .pairs,
  .missed {
    list-style: none;
    padding: 0;
    margin: 0;
  }

  .missed {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-half) var(--s-3);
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
    .kb:has(> :global(.btn)) > :global(.kb) {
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
