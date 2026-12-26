<script lang="ts">
  // Copy drill: hear a group or word made from your lesson's characters and
  // type it. Characters you miss come up more often. The answer shows after
  // each one, or only at the end in LICW strict mode.
  import { againKind } from '../../lib/state/today.svelte';
  import { onDestroy } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Compare from '../../ui/Compare.svelte';
  import Readout from '../../ui/Readout.svelte';
  import RhythmView, { type RhythmRow } from '../../ui/RhythmView.svelte';
  import { buildSchedule } from '../../lib/morse/schedule';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import TextPicker from '../../ui/TextPicker.svelte';
  import type { SavedText } from '../../lib/state/texts';
  import { cardsFromText } from '../../lib/train/cards';
  import Keyboard from '../../ui/Keyboard.svelte';
  import TokenText, { type Tok } from '../../ui/TokenText.svelte';
  import { engine } from '../../lib/audio/engine';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import { signal } from '../../lib/state/signal.svelte';
  import { advanceThreshold, answer, currentLevel, lessonOpenedBy, maybeTaper, playCw, receiveSpeeds, saveSession, stats } from '../../lib/train/session';
  import { href, route } from '../../lib/state/router.svelte';
  import { pickNext, type ItemStat } from '../../lib/train/srs';
  import { compareRound } from '../../lib/train/scoring';
  import { speedShort } from '../../lib/train/classes';
  import { wordsFromKnown, QSO_WORDS, COMMON_WORDS } from '../../lib/train/words';
  import { displayToken } from '../../lib/morse/code';
  import { listed } from '../../lib/util/list';
  import { decodePart, encodePart } from '../../lib/util/path';
  import { textTokens, align } from '../../lib/util/text';
  import { mulberry32, pick, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';

  const ROUND = 20;
  type Material = 'chars' | 'groups' | 'words' | 'context' | 'text';
  // Presets from links: /practice/copy/<material> or /practice/copy/comfort|stretch.
  const preset = route.path[2] ?? '';
  const session: 'comfort' | 'stretch' | null = preset === 'comfort' || preset === 'stretch' ? preset : null;
  let material = $state<Material>((['chars', 'groups', 'words', 'context'] as const).find((m) => m === preset) ?? 'groups');
  let tapered = $state<number | null>(null);
  let promoted = $state(false);
  let stage = $state<'ready' | 'playing' | 'typing' | 'shown' | 'done'>('ready');
  let i = $state(0);
  let item = $state('');
  let typed = $state<string[]>([]);
  let log: { want: string; got: string }[] = $state([]);
  let replays = 0;
  let endPerf = 0;
  /** Bumped on each new round and on leaving, so a round still playing stops. */
  let run = 0;
  let firstKeyMs = 0;
  let map = new Map<string, ItemStat>();
  const rng = mulberry32(randomSeed());
  const startedAt = Date.now();
  signal.receiving = true;

  /** A round of only the characters missed in the last one. It counts as practice and opens no lesson. */
  // Also from a link: /practice/copy/only/<character>/<character>...
  const linked = preset === 'only' ? [...new Set(route.path.slice(3).map(decodePart))].filter((c) => currentLevel().known.includes(c)) : [];
  let only = $state<string[] | null>(linked.length > 1 ? linked : null);

  // Follows "Next lesson": the next round uses the new lesson's characters.
  const level = $derived(currentLevel());
  const known = $derived(only ?? level.known);

  // Words and short phrases need at least 5 words made of your lesson's characters.
  const fewWords = $derived(wordsFromKnown([...QSO_WORDS, ...COMMON_WORDS], new Set(known)).length < 5);

  // Your own text, a word at a time in its order, round again if it is shorter than a round.
  let texts = $state<SavedText[]>([]);
  const textId = $derived(settings.exercisePrefs.copy?.text ?? null);
  const ownWords = $derived.by(() => {
    const t = texts.find((x) => x.id === textId) ?? texts[0];
    return t ? cardsFromText(t.text, false).map((c) => c.cw).filter(Boolean) : [];
  });

  function makeItem(): string {
    if (material === 'text' && !only) return ownWords[i % ownWords.length];
    const pool = wordsFromKnown([...QSO_WORDS, ...COMMON_WORDS], new Set(known));
    if (material === 'words' && pool.length >= 5) return pick(rng, pool);
    // Context: two or three known words together, so characters land in meaning.
    if (material === 'context' && pool.length >= 5) {
      const n = 2 + Math.floor(rng() * 2);
      return Array.from({ length: n }, () => pick(rng, pool)).join(' ');
    }
    const n = material === 'chars' ? 1 : known.length < 4 ? 1 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 4);
    const recent: string[] = [];
    let g = '';
    for (let k = 0; k < n; k++) {
      const c = pickNext(rng, known, new Map([...map].map(([key, v]) => [key.slice(3), v])), recent);
      recent.push(c);
      g += c;
    }
    return g;
  }

  async function start() {
    if (material === 'text' && !only && !ownWords.length) return;
    if (stage === 'playing' || stage === 'typing' || stage === 'shown') return;
    const me = ++run;
    stage = 'playing';
    map = await stats('rx:');
    if (me !== run) return;
    log = [];
    i = 0;
    void keepAwake(true);
    await next();
  }

  async function next() {
    if (i >= ROUND) return finish();
    item = makeItem();
    typed = [];
    replays = 0;
    firstKeyMs = 0;
    await play();
  }

  async function play() {
    const me = run;
    stage = 'playing';
    engine.stopAll();
    endPerf = Infinity;
    const pb = await playCw(item, speedOverride ?? {});
    if (me !== run) return;
    endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
    stage = 'typing';
    await pb.done;
  }

  async function replay() {
    // After the answer is shown, Replay only plays it again: the answer is already in.
    if (stage === 'shown') {
      engine.stopAll();
      await playCw(item, speedOverride ?? {});
      return;
    }
    replays++;
    await play();
  }

  function onkey(k: string) {
    if (submitting) return;
    if (stage !== 'typing' && stage !== 'playing') {
      return;
    }
    if (k === 'DEL') typed.pop();
    // Enter with nothing typed before it has finished playing is a stray press (often the one that pressed Next).
    else if (k === 'DONE') {
      if (typed.length || performance.now() >= endPerf) submit();
    }
    else if (k !== ' ') {
      if (!firstKeyMs) firstKeyMs = Math.max(0, performance.now() - endPerf);
      typed.push(k);
      if (textTokens(item).length === 1 && typed.length === 1) submit();
    }
  }

  let submitting = false;
  async function submit() {
    if (submitting || (stage !== 'typing' && stage !== 'playing')) return;
    submitting = true;
    const got = typed.join('');
    log.push({ want: item, got });
    // Per-character stats from the alignment. The space between words is not a character.
    const ops = align(textTokens(item), textTokens(got));
    for (const o of ops) {
      if (o.op === 'ins' || o.want === ' ') continue;
      if (o.op === 'match') await answer(map, `rx:${o.want}`, true, firstKeyMs || 1500, 1500);
      else if (o.op === 'sub') await answer(map, `rx:${o.want}`, false, firstKeyMs || 1500, 1500, { want: o.want, got: o.got });
      else await answer(map, `rx:${o.want}`, false, 3000, 1500);
    }
    i++;
    submitting = false;
    if (strict()) await advance();
    else stage = 'shown';
  }

  async function advance() {
    await next();
  }

  function finish() {
    stage = 'done';
    void keepAwake(false);
    const r = summary();
    void saveSession({
      mode: 'copy',
      seconds: Math.round((Date.now() - startedAt) / 1000),
      sending: false,
      items: log.length,
      accuracy: r.accuracy,
      wpm: speeds.charWpm,
      effectiveWpm: speeds.effectiveWpm,
      stretch: session === 'stretch',
      comfort: session === 'comfort',
    });
    if (!session && log.length >= ROUND && !only && material !== 'text') tapered = maybeTaper(r.accuracy);
  }

  /** Ends the round with the answers so far: they are saved, but a part of a round opens no lesson. */
  function finishEarly() {
    if (!log.length || stage === 'done' || stage === 'ready') return;
    run++;
    engine.stopAll();
    finish();
  }

  /** The stretch speed has become comfortable: promote it and set a new stretch. */
  function promote() {
    settings.comfortWpm = settings.stretchWpm;
    settings.stretchWpm = settings.stretchWpm + 4;
    promoted = true;
  }

  function summary() {
    return compareRound(log);
  }

  /** Another round: the whole lesson again, or only what was missed. */
  function again(chars: string[] | null = null) {
    only = chars;
    void start();
  }

  const threshold = advanceThreshold();

  function levelUp() {
    if (nextLevel) settings.level[settings.track] = nextLevel.id;
    only = null;
    stage = 'ready';
  }

  onDestroy(() => {
    run++;
    signal.receiving = false;
    engine.stopAll();
    void keepAwake(false);
  });

  function marked(want: string, got: string): Tok[] {
    return align(textTokens(want), textTokens(got))
      .filter((o) => o.op !== 'ins')
      .map((o) => ({ t: o.op === 'del' ? o.want : o.want, state: o.op === 'match' ? 'ok' : 'miss' }));
  }
  const result = $derived(stage === 'done' ? summary() : null);
  const whole = $derived(log.length >= ROUND);
  /** The characters missed in this round, most often first, up to 5. */
  const missed = $derived.by(() => {
    if (!result) return [];
    const m = new Map<string, number>();
    for (const l of log) for (const o of align(textTokens(l.want), textTokens(l.got))) if (o.op !== 'ins' && o.op !== 'match' && o.want !== ' ') m.set(o.want, (m.get(o.want) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 5);
  });
  /** The two most often taken for each other, for Tell two apart. */
  const mixed = $derived.by(() => {
    const m = new Map<string, number>();
    for (const c of result?.confusions ?? []) {
      const id = [c.want, c.got].sort().join(' ');
      if (level.known.includes(c.want) && level.known.includes(c.got)) m.set(id, (m.get(id) ?? 0) + 1);
    }
    const top = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    return top ? top[0].split(' ') : null;
  });
  const nextLevel = $derived(result && whole && !only && material !== 'text' ? lessonOpenedBy(result.accuracy) : null);
  const speedOverride = session ? { charWpm: settings[`${session}Wpm`], effectiveWpm: settings[`${session}Wpm`] } : null;
  const speeds = $derived(speedOverride ?? receiveSpeeds());
  /** The one just answered: right or not, and its rhythm, drawn only once the answer is in. */
  const gotIt = $derived(typed.join('') === item);
  const rhythm = $derived.by((): RhythmRow[] => {
    if (stage !== 'shown') return [];
    const of = (t: string) => buildSchedule(t, { charWpm: speeds.charWpm, effectiveWpm: speeds.effectiveWpm, leadIn: 0, tail: 0 });
    const it = of(item);
    // One character for another: the two rhythms, one under the other.
    if (!gotIt && textTokens(item).length === 1 && typed.length === 1) {
      return [{ label: 'It was', marks: it.marks, tone: 'rx' }, { label: 'You typed', marks: of(typed[0]).marks, style: 'outline' }];
    }
    return [{ label: '', marks: it.marks, chars: it.chars, tone: 'rx' }];
  });
</script>

<DrillFrame
  title={session === 'stretch' ? 'Stretch session' : session === 'comfort' ? 'Comfort session' : 'Copy drill'}
  eyebrow="{level.name}{only ? ` · only ${only.map(displayToken).join(' ')}` : ''} · {speedShort(speeds.charWpm, speeds.effectiveWpm)}"
  count={stage !== 'ready' && stage !== 'done' ? `${Math.min(i + 1, ROUND)} / ${ROUND}` : ''}
  running={stage !== 'ready' && stage !== 'done'}
  review={stage === 'shown'}
  answers={stage !== 'ready' ? log.map((l) => (strict() && stage !== 'done' ? 'in' : l.want === l.got ? 'ok' : 'miss')) : undefined}
  total={ROUND}
>
  {#if stage === 'ready'}
    <div class="intro">
      {#if !session}<SpeedSteps />{/if}
      <Segmented
        label="Material"
        bind:value={material}
        options={[
          { value: 'chars', label: 'Characters' },
          { value: 'groups', label: 'Groups' },
          { value: 'words', label: 'Words' },
          { value: 'context', label: 'Short phrases' },
          { value: 'text', label: 'Your text' },
        ]}
      />
      {#if material === 'text'}
        <TextPicker bind:texts value={textId} onchange={(id) => (settings.exercisePrefs.copy = { ...settings.exercisePrefs.copy, text: id })} />
        <p class="muted">Copy {ROUND} words from your text, in order. This round doesn't count towards the next lesson.</p>
      {:else}<p class="muted">
        Copy {ROUND} prompts drawn from {only ? 'these' : 'the'} {known.length} characters{only ? '' : ' you know'}. Replays don't affect your score, and
        {strict() ? 'your answers appear at the end.' : 'the answer appears after each one.'}
      </p>{/if}
      {#if only}<p class="muted">This round plays only {listed(only.map(displayToken))}, so it doesn't count towards the next lesson.</p>{/if}
      {#if fewWords && (material === 'words' || material === 'context')}
        <p class="muted">Your lesson doesn't have enough characters to make 5 words yet, so this round plays character groups instead.</p>
      {/if}
    </div>
  {:else if stage === 'done' && result}
    <div class="done">
      <Readout
        big
        items={[
          { label: 'Characters right', value: `${Math.round(result.accuracy * 100)}%`, tone: result.accuracy >= threshold ? 'ok' : '' },
          { label: 'Prompts right', value: `${log.filter((l) => l.want === l.got).length} of ${log.length}` },
          { label: 'Mixed up', value: result.confusions.length },
        ]}
      />
      {#if !whole}<p class="muted">You stopped at {log.length} of {ROUND}. Your answers are saved, though you need a full round to move on to the next lesson.</p>
      {:else if only}<p class="muted">This round used only {listed(only.map(displayToken))}, so it doesn't count towards the next lesson.</p>{/if}
      {#if result.confusions.length}
        <p class="muted">
          Mixed up:
          {[...result.confusions.reduce((m, c) => m.set(`${c.want} heard as ${c.got}`, (m.get(`${c.want} heard as ${c.got}`) ?? 0) + 1), new Map<string, number>())]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([pair, n]) => (n > 1 ? `${pair} (${n} times)` : pair))
            .join(', ')}.
        </p>
      {/if}
      <ul class="list">
        {#each log as l, k (k)}
          <li><TokenText tokens={marked(l.want, l.got)} size="l" graded />{#if l.want !== l.got}<span class="muted">you typed <span class="mono">{l.got || 'nothing'}</span></span>{:else}<span class="visually-hidden">right</span>{/if}</li>
        {/each}
      </ul>
      {#if nextLevel && !session}
        <p>You scored {Math.round(threshold * 100)}% or higher, so {nextLevel.name} is open below.</p>
      {/if}
      {#if tapered}<p>Overall speed moved up to {tapered} wpm, with slightly tighter spacing between characters.</p>{/if}
      {#if session === 'stretch' && whole && result.accuracy >= 0.9 && !promoted}
        <p>You copied {Math.round(result.accuracy * 100)}% at your {settings.stretchWpm} wpm stretch speed.</p>
        <div><Button onclick={promote}>Make {settings.stretchWpm} wpm the comfort speed</Button></div>
      {:else if promoted}
        <p>Comfort is now {settings.comfortWpm} wpm; stretch is {settings.stretchWpm} wpm.</p>
      {/if}
    </div>
  {:else}
    <div class="answer" aria-live="polite">
      {#if stage === 'shown'}
        <Display label={gotIt ? 'Right' : 'Missed'} tone={gotIt ? 'ok' : 'miss'} meta="{speeds.charWpm} wpm">
          <Compare want={item} got={typed.join('')} />
          {#snippet foot()}<div class="heard">
              <RhythmView rows={rhythm} labelWidth={rhythm.length > 1 ? 72 : 0} height={14} unit={1.2 / speeds.charWpm} />
            </div>{/snippet}
        </Display>
      {:else}
        <Display label={stage === 'playing' ? 'Listen' : 'Type what you heard'} tone="rx" live={stage === 'playing'} meta="{speeds.charWpm} wpm">
          <p class="typed mono" class:long={typed.length > 7}>{typed.join('')}<span class="caret" aria-hidden="true"></span></p>
        </Display>
      {/if}
    </div>
    {#if stage !== 'shown'}<Keyboard {onkey} showSpace={false} keys={material === 'text' && !only ? undefined : level.known} />{/if}
  {/if}

  {#snippet footer()}
    {#if stage === 'ready'}
      <Button kind="primary" onclick={start} hint="Enter" disabled={material === 'text' && !ownWords.length}>Start</Button>
    {:else if stage === 'done'}
      <Button kind={againKind()} onclick={() => again()}>Another round</Button>
      {#if missed.length > 1}<Button onclick={() => again(missed)}>Practise {listed(missed.map(displayToken))}</Button>{/if}
      {#if mixed}<Button href={href('practice', 'pair', encodePart(mixed[0]), encodePart(mixed[1]))}>Tell {displayToken(mixed[0])} and {displayToken(mixed[1])} apart</Button>{/if}
      {#if nextLevel && !session}<Button onclick={levelUp}>Next lesson</Button>{/if}
    {:else}
      {#if stage === 'shown'}<Button kind="primary" onclick={advance} hint="Enter">Next</Button>{/if}
      <Button onclick={replay} disabled={stage === 'playing'} hint={stage === 'shown' ? 'R' : ''}>Replay</Button>
      {#if log.length}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
    {/if}
  {/snippet}
</DrillFrame>

<svelte:window
  onkeydown={(e) => {
    // The press that sent the answer in is not also Next.
    if (e.defaultPrevented) return;
    if (e.key === 'Escape' && log.length && stage !== 'done' && stage !== 'ready') {
      e.preventDefault();
      finishEarly();
    } else if (e.key === 'Enter' && stage === 'ready' && !forControl(e)) {
      e.preventDefault();
      void start();
    } else if (stage === 'shown' && !e.repeat && !forControl(e) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === 'Enter') {
        e.preventDefault();
        void advance();
      } else if (e.key.toLowerCase() === 'r') void replay();
    }
  }}
/>

<style>
  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    align-items: stretch;
  }

  .intro p {
    max-width: var(--reading);
  }

  .answer {
    display: flex;
    flex-direction: column;
  }

  .typed {
    font-size: var(--size-display);
    font-weight: var(--weight-strong);
    line-height: 1.15;
    min-height: 1.15em;
    overflow-wrap: anywhere;
  }

  .typed.long {
    font-size: var(--size-xl);
  }


  /* Bars at one scale whatever the length, so a dit never looks like a dah. */
  .heard {
    display: flex;
    justify-content: center;
  }

  .done {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
    gap: 0 var(--s-3);
  }

  .list li {
    display: flex;
    align-items: baseline;
    gap: var(--s-2);
    border-bottom: var(--hairline) solid var(--line);
    padding: var(--s-half) 0;
  }
</style>
