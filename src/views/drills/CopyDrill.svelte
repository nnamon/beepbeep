<script lang="ts">
  // Copy drill: hear a group or word made from your lesson's characters and
  // type it. Characters you miss come up more often. The answer shows after
  // each one, or only at the end in LICW strict mode.
  import { onDestroy, onMount } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Compare from '../../ui/Compare.svelte';
  import RoundEnd from '../../ui/RoundEnd.svelte';
  import RhythmView, { type RhythmRow } from '../../ui/RhythmView.svelte';
  import { buildSchedule } from '../../lib/morse/schedule';
  import Icon from '../../ui/Icon.svelte';
  import { follow, played } from '../../lib/audio/sounding.svelte';
  import { nameOf } from '../../lib/train/compare';
  import RoundLog from '../../ui/RoundLog.svelte';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import TextPicker from '../../ui/TextPicker.svelte';
  import type { SavedText } from '../../lib/state/texts';
  import { cardsFromText } from '../../lib/train/cards';
  import Keyboard, { keysDrawn } from '../../ui/Keyboard.svelte';
  import Typed from '../../ui/Typed.svelte';
  import TokenText, { type Tok } from '../../ui/TokenText.svelte';
  import { engine } from '../../lib/audio/engine';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import { signal } from '../../lib/state/signal.svelte';
  import { advanceThreshold, answer, currentLevel, lessonOpenedBy, maybeTaper, playCw, receiveSpeeds, saveSession, stats, wait } from '../../lib/train/session';
  import { href, route } from '../../lib/state/router.svelte';
  import { pickNext, type ItemStat } from '../../lib/train/srs';
  import { compareRound, shownPct } from '../../lib/train/scoring';
  import { speedShort } from '../../lib/train/classes';
  import { wordsFromKnown, QSO_WORDS, COMMON_WORDS } from '../../lib/train/words';
  import { displayToken } from '../../lib/morse/code';
  import { listed } from '../../lib/util/list';
  import { decodePart, encodePart } from '../../lib/util/path';
  import { textTokens, align, sameText } from '../../lib/util/text';
  import { mulberry32, pick, randomSeed, shuffle } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';
  import { onDetour } from '../../lib/state/today.svelte';
  import { whenHidden } from '../../lib/util/hidden';

  const ROUND = 20;
  /** How long a right answer shows before the next prompt, in ms. */
  const GO_ON = 1200;
  type Material = 'chars' | 'groups' | 'words' | 'context' | 'text';
  // Presets from links: /practice/copy/<material> or /practice/copy/comfort|stretch.
  const preset = route.path[2] ?? '';
  const session: 'comfort' | 'stretch' | null = preset === 'comfort' || preset === 'stretch' ? preset : null;
  let material = $state<Material>((['chars', 'groups', 'words', 'context'] as const).find((m) => m === preset) ?? 'groups');
  let tapered = $state<number | null>(null);
  let promoted = $state(false);
  let stage = $state<'ready' | 'playing' | 'typing' | 'paused' | 'shown' | 'done'>('ready');
  let i = $state(0);
  let item = $state('');
  let typed = $state<string[]>([]);
  let log: { want: string; got: string }[] = $state([]);
  let replays = 0;
  let endPerf = 0;
  /** Bumped on each new round and on leaving, so a round still playing stops. */
  let run = 0;
  let firstKeyMs = 0;
  /** The answer is in, but the prompt is still playing: it is checked after the last tone. */
  let early = $state(false);
  let map = new Map<string, ItemStat>();
  const rng = mulberry32(randomSeed());
  const clock = practiceClock();
  /** Bumped each time something plays, so only the newest one says when it has finished. */
  let playing = 0;
  signal.receiving = true;

  /** A round of only the characters missed in the last one. It counts as practice and opens no lesson. */
  // Also from a link: /practice/copy/only/<character>/<character>...
  const linked = preset === 'only' ? [...new Set(route.path.slice(3).map(decodePart))].filter((c) => currentLevel().known.includes(c)) : [];
  let only = $state<string[] | null>(linked.length > 1 ? linked : null);
  /** One character missed: it comes up in every prompt, among the rest of the lesson. */
  let favour = $state<string | null>(linked.length === 1 ? linked[0] : null);
  /** The prompts missed in the last round, played again in a new order. */
  let repeat = $state<string[] | null>(null);
  /** Characters: every prompt is one character, so one key is the whole answer. Any other material can be longer, and waits for Done. */
  const single = $derived(material === 'chars');
  const total = $derived(repeat?.length ?? ROUND);
  /** A round that is practice, and opens no lesson. */
  const aside = $derived(!!only || !!favour || !!repeat);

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

  /** The words come from your own text, also when the missed ones are repeated: they can hold any character. */
  const own = $derived(material === 'text' && !only && !favour);
  const ownKeys = $derived([...new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...ownWords.flatMap(textTokens)])].filter((t) => t !== ' '));

  function makeItem(): string {
    if (repeat) return repeat[i];
    if (material === 'text' && !only && !favour) return ownWords[i % ownWords.length];
    const pool = wordsFromKnown([...QSO_WORDS, ...COMMON_WORDS], new Set(known));
    if (favour) return makeGroup();
    if (material === 'words' && pool.length >= 5) return pick(rng, pool);
    // Context: two or three known words together, so characters land in meaning.
    if (material === 'context' && pool.length >= 5) {
      const n = 2 + Math.floor(rng() * 2);
      return Array.from({ length: n }, () => pick(rng, pool)).join(' ');
    }
    return makeGroup();
  }

  function makeGroup(): string {
    const n = material === 'chars' ? 1 : known.length < 4 ? 1 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 4);
    const recent: string[] = [];
    let g = '';
    for (let k = 0; k < n; k++) {
      const c = pickNext(rng, known, new Map([...map].map(([key, v]) => [key.slice(3), v])), recent);
      recent.push(c);
      g += c;
    }
    if (!favour || g.includes(favour)) return g;
    // In place of one of the others, so the prompts are as long as ever.
    const at = Math.floor(rng() * textTokens(g).length);
    return n === 1 && rng() < 0.5 ? g : textTokens(g).map((t, k) => (k === at ? favour : t)).join('');
  }

  async function start() {
    if (material === 'text' && !aside && !ownWords.length) return;
    if (stage !== 'ready' && stage !== 'done') return;
    const me = ++run;
    stage = 'playing';
    map = await stats('rx:');
    if (me !== run) return;
    log = [];
    i = 0;
    clock.start();
    void keepAwake(true);
    await next();
  }

  async function next() {
    if (i >= total) return finish();
    item = makeItem();
    typed = [];
    replays = 0;
    firstKeyMs = 0;
    await play();
  }

  async function play() {
    const me = run;
    const mine = ++playing;
    stage = 'playing';
    early = false;
    if (single) typed = [];
    engine.stopAll();
    endPerf = Infinity;
    const pb = await playCw(item, { ...speedOverride, asks: true });
    if (me !== run || mine !== playing) return;
    endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
    await wait(Math.max(0, endPerf - performance.now()));
    if (me !== run || mine !== playing) return;
    if (early) return void submit();
    await pb.done;
    // You can type while it plays. The display says Listen until the last tone has ended.
    if (me === run && mine === playing && stage === 'playing') stage = 'typing';
  }

  /** Stands still until Resume, which plays the same prompt again. What you typed so far stays. */
  function pause() {
    if (brief) {
      going++;
      brief = false;
    } else if (stage === 'playing' || stage === 'typing') {
      playing++;
      engine.stopAll();
      early = false;
      stage = 'paused';
    } else return;
    clock.pause();
  }
  async function resume() {
    if (stage !== 'paused') return;
    clock.touch();
    await play();
  }
  onMount(() => whenHidden(pause));
  onMount(() => onDetour(() => void start()));

  /** The same characters with more room between them. */
  async function slower() {
    going++;
    brief = false;
    engine.stopAll();
    follow('sent', await playCw(item, { charWpm: speeds.charWpm, effectiveWpm: Math.max(5, Math.round(speeds.effectiveWpm * 0.6)) }));
  }

  async function replay() {
    // After the answer is shown, Replay only plays it again: the answer is already in.
    if (stage === 'shown') {
      going++;
      brief = false;
      engine.stopAll();
      follow('sent', await playCw(item, speedOverride ?? {}));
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
    const over = performance.now() >= endPerf;
    if (k === 'DONE') {
      // Enter with nothing typed before it has finished playing is a stray press (often the one that pressed Next).
      if (over) submit();
      else if (typed.length) early = true;
      return;
    }
    // Typing on after Done takes the Done back.
    early = false;
    if (k === 'DEL') typed.pop();
    else if (k !== ' ' || spaced) {
      if (!firstKeyMs || single) firstKeyMs = Math.max(1, performance.now() - endPerf);
      if (single) typed = [k];
      else typed.push(k);
      if (single && over) submit();
      else if (single) early = true;
    }
  }

  /** After one character was taken for another: both, one after the other. */
  async function playPair(want: string, got: string) {
    const me = run;
    const mine = ++playing;
    engine.stopAll();
    for (const [k, t] of [want, got].entries()) {
      if (k) await wait(300);
      if (me !== run || mine !== playing || stage !== 'shown') return;
      await follow(k ? 'got' : 'want', await playCw(t, { ...(speedOverride ?? {}), plain: true })).done;
    }
  }

  /** Right, and the next one follows by itself: the answer keys stay where they are. */
  let brief = $state(false);
  let going = 0;
  async function goOn() {
    const mine = ++going;
    const me = run;
    brief = true;
    await wait(GO_ON);
    if (mine === going && me === run && stage === 'shown') await advance();
  }

  let submitting = false;
  async function submit() {
    if (submitting || (stage !== 'typing' && stage !== 'playing')) return;
    submitting = true;
    clock.touch();
    const got = typed.join('');
    log.push({ want: item, got });
    // Per-character stats from the alignment. The space between words is not a character.
    const ops = align(textTokens(item), textTokens(got));
    // How long you took says something about one character on its own, not about each one of a group.
    const ms = textTokens(item).length === 1 ? firstKeyMs : 0;
    for (const o of ops) {
      if (o.op === 'ins' || o.want === ' ') continue;
      if (o.op === 'match') await answer(map, `rx:${o.want}`, true, ms, 1500);
      else if (o.op === 'sub') await answer(map, `rx:${o.want}`, false, ms, 1500, { want: o.want, got: o.got });
      else await answer(map, `rx:${o.want}`, false, 0, 1500);
    }
    i++;
    submitting = false;
    if (strict()) await advance();
    else {
      stage = 'shown';
      if (settings.autoNext && sameText(item, got)) void goOn();
    }
  }

  async function advance() {
    going++;
    brief = false;
    playing++;
    await next();
  }

  function finish() {
    stage = 'done';
    void keepAwake(false);
    const r = summary();
    void saveSession({
      mode: 'copy',
      seconds: clock.seconds(),
      sending: false,
      items: log.length,
      accuracy: r.accuracy,
      wpm: speeds.charWpm,
      effectiveWpm: speeds.effectiveWpm,
      stretch: session === 'stretch',
      comfort: session === 'comfort',
      partial: log.length < total,
      only: aside,
      ...(aside ? { chars: repeat ? [] : (only ?? [favour!]) } : {}),
      own,
    });
    if (!session && log.length >= ROUND && !aside && material !== 'text') tapered = maybeTaper(r.accuracy);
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
  function again(chars: string[] = []) {
    only = chars.length > 1 ? chars : linked.length > 1 && !chars.length ? linked : null;
    favour = chars.length === 1 ? chars[0] : linked.length === 1 && !chars.length ? linked[0] : null;
    repeat = null;
    void start();
  }

  /** The prompts missed, once more. */
  function missedAgain() {
    repeat = shuffle(rng, log.filter((l) => !sameText(l.want, l.got)).map((l) => l.want));
    void start();
  }

  const threshold = advanceThreshold();

  function levelUp() {
    if (nextLevel) settings.level[settings.track] = nextLevel.id;
    only = favour = repeat = null;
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
  /** On a computer that types its answers, Replay and Finish now sit in one row with Done. */
  const inline = $derived(!keysDrawn() && (stage === 'playing' || stage === 'typing' || stage === 'paused' || brief));
  const result = $derived(stage === 'done' ? summary() : null);
  const whole = $derived(log.length >= total);
  /** More than one word: the space between them is part of the answer. */
  const spaced = $derived(material === 'context' && !aside && !fewWords ? true : item.includes(' '));
  /** The characters missed in this round, most often first, up to 5. */
  const missed = $derived.by(() => {
    if (!result) return [];
    const m = new Map<string, number>();
    for (const l of log) for (const o of align(textTokens(l.want), textTokens(l.got))) if (o.op !== 'ins' && o.op !== 'match' && o.want !== ' ') m.set(o.want, (m.get(o.want) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 5);
  });
  const nextLevel = $derived(result && whole && !aside && material !== 'text' ? lessonOpenedBy(result.accuracy) : null);
  const speedOverride = session ? { charWpm: settings[`${session}Wpm`], effectiveWpm: settings[`${session}Wpm`] } : null;
  const speeds = $derived(speedOverride ?? receiveSpeeds());
  /** The one just answered: right or not, and its rhythm, drawn only once the answer is in. */
  const gotIt = $derived(sameText(item, typed.join('')));
  /** In a group with just one character taken for another: that pair, drawn one under the other. */
  const swapped = $derived.by(() => {
    if (stage !== 'shown' || gotIt || strict()) return null;
    const off = align(textTokens(item), textTokens(typed.join(''))).filter((o) => o.op !== 'match');
    const o = off[0];
    return off.length === 1 && o.op === 'sub' && o.want !== ' ' && o.got !== ' ' ? { want: o.want, got: o.got } : null;
  });
  const pairRows = $derived.by((): RhythmRow[] => {
    if (!swapped || textTokens(item).length === 1) return [];
    const of = (t: string) => buildSchedule(t, { charWpm: speeds.charWpm, leadIn: 0, tail: 0 }).marks;
    return [
      { label: displayToken(swapped.want), marks: of(swapped.want), tone: 'rx', played: played('want') },
      { label: displayToken(swapped.got), marks: of(swapped.got), style: 'outline', played: played('got') },
    ];
  });
  const wrong = $derived(log.filter((l) => !sameText(l.want, l.got)).length);
  const rhythm = $derived.by((): RhythmRow[] => {
    if (stage !== 'shown') return [];
    const of = (t: string) => buildSchedule(t, { charWpm: speeds.charWpm, effectiveWpm: speeds.effectiveWpm, leadIn: 0, tail: 0 });
    const it = of(item);
    // One character for another: the two rhythms, one under the other.
    if (!gotIt && textTokens(item).length === 1 && typed.length === 1) {
      return [{ label: 'Sent', marks: it.marks, tone: 'rx', played: played('sent') ?? played('want') }, { label: 'You typed', marks: of(typed[0]).marks, style: 'outline', played: played('got') }];
    }
    // The characters missed, marked in the drawing too.
    const ops = align(textTokens(item), textTokens(typed.join(''))).filter((o) => o.op !== 'ins');
    const missed = it.chars.filter((_, k) => ops[k] && ops[k].op !== 'match' && ops[k].want !== ' ');
    return [{ label: '', marks: it.marks, chars: it.chars, tone: 'rx', missed, played: played('sent') }];
  });
</script>

{#snippet beside()}
  {#if stage === 'ready'}<div class="speed"><h2>Speed</h2><SpeedSteps /></div>
  {:else}<RoundLog rows={log.map((l) => ({ sent: marked(l.want, l.got), got: l.got, ok: sameText(l.want, l.got) }))} />{/if}
{/snippet}

{#snippet controls()}
  {#if stage === 'paused'}<Button kind="primary" onclick={resume} hint="Enter">Resume</Button>
  {:else}<Button onclick={replay} hint="Alt+R">Replay</Button><Button onclick={pause}>Pause</Button>{/if}
  {#if log.length}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
{/snippet}

<DrillFrame
  title={session === 'stretch' ? 'Stretch session' : session === 'comfort' ? 'Comfort session' : 'Copy drill'}
  eyebrow="{level.name}{only ? ` · only ${only.map(displayToken).join(' ')}` : favour ? ` · practising ${nameOf(favour)}` : ''}{stage !== 'ready' && upright.current ? '' : ` · ${speedShort(speeds.charWpm, speeds.effectiveWpm)}`}"
  count={stage !== 'ready' && stage !== 'done' ? `${stage === 'shown' ? i : Math.min(i + 1, total)} / ${total}` : ''}
  running={stage !== 'ready' && stage !== 'done'}
  review={stage === 'shown' && !brief}
  leave={log.length && stage !== 'ready' && stage !== 'done' ? { label: 'Finish now', onclick: finishEarly } : undefined}
  answers={stage !== 'ready' ? log.map((l) => (strict() && stage !== 'done' ? 'in' : sameText(l.want, l.got) ? 'ok' : 'miss')) : undefined}
  {total}
  side={(stage === 'ready' && !session) || (stage !== 'ready' && stage !== 'done' && !strict()) ? beside : undefined}
  sideFirst={stage === 'ready'}
  setup={stage === 'ready'}
  chars={own ? undefined : known}
>
  {#if stage === 'ready'}
    <div class="intro">
      <Segmented
        label="Material"
        bind:value={material}
        options={[
          { value: 'chars', label: 'Characters' },
          { value: 'groups', label: 'Groups' },
          // One character to practise goes into characters and groups: the lists of words need not hold it.
          ...(favour ? [] : [{ value: 'words' as const, label: 'Words' }, { value: 'context' as const, label: 'Short phrases' }]),
          ...(only || favour ? [] : [{ value: 'text' as const, label: 'Your text' }]),
        ]}
      />
      {#if material === 'text'}
        <TextPicker bind:texts value={textId} onchange={(id) => (settings.exercisePrefs.copy = { ...settings.exercisePrefs.copy, text: id })} />
        <p class="muted">Each round plays {ROUND} words in order, looping if your text is shorter. Rounds with your own text don't count towards the next lesson.</p>
      {:else}<p class="how">{single ? 'Listen and press the key for each character.' : 'Type what you hear, then press Done.'}</p>
      <p class="muted">
        You will hear {ROUND} {material === 'chars' ? 'characters' : material === 'words' && !fewWords ? 'words' : material === 'context' && !fewWords ? 'short phrases' : 'groups'} from {known.length <= 5 ? listed(known.map(nameOf)) : `your lesson's ${known.length} characters`}.
        Replays don't change your score, and {strict() ? 'the answers appear at the end of the round.' : 'you see the right answer after each one.'}
        {material === 'context' && !fewWords ? 'Use the space key between words.' : ''}
      </p>{/if}
      {#if only}<p class="muted">This round plays only {listed(only.map(nameOf))}, so it doesn't count towards the next lesson.</p>
      {:else if favour}<p class="muted">{nameOf(favour)} comes up more often in this round, so it doesn't count towards the next lesson.</p>{/if}
      {#if fewWords && (material === 'words' || material === 'context')}
        <p class="muted">Fewer than 5 words use only your lesson's characters. You will hear groups of characters instead.</p>
      {/if}
    </div>
  {:else if stage === 'done' && result}
    {#snippet notes()}
      {#if !whole}<p>You answered {log.length} of {total} prompts.</p>
      {:else if aside}<p>{repeat ? 'Repeating missed prompts' : only ? `A round with only ${listed(only.map(nameOf))}` : `A round focused on ${nameOf(favour!)}`} doesn't count towards the next lesson.</p>{/if}
      {#if nextLevel && !session}<p>You can move on to {nextLevel.name}.</p>{/if}
      {#if tapered}<p>Your overall speed went up to {tapered} wpm. The gaps between characters are a little shorter.</p>{/if}
      {#if promoted}<p>Your comfort speed is now {settings.comfortWpm} wpm, and your stretch speed is {settings.stretchWpm} wpm.</p>{/if}
    {/snippet}
    {#snippet review()}
      <ul class="list">
        {#each log as l, k (k)}
          <li><TokenText tokens={marked(l.want, l.got)} size="l" graded />{#if !sameText(l.want, l.got)}<span class="muted">You typed <span class="mono">{l.got || 'nothing'}</span></span><button type="button" class="hear" onclick={() => (engine.stopAll(), void playCw(l.want, { ...(speedOverride ?? {}), plain: true }))} aria-label="Hear it again: {textTokens(l.want).map(displayToken).join(' ')}"><Icon name="play" size={14} /> Hear it</button>{:else}<span class="visually-hidden">right</span>{/if}</li>
        {/each}
      </ul>
    {/snippet}
    <RoundEnd
      items={[
        { label: 'Characters right', value: shownPct(result.accuracy, [threshold]), tone: result.accuracy >= threshold ? 'ok' : '' },
        { label: 'Prompts right', value: `${log.length - wrong} of ${log.length}` },
        { label: 'Character speed', value: speeds.charWpm, unit: 'wpm' },
      ]}
      rows={log}
      partial={!whole}
      lesson={nextLevel && !session ? { label: 'Next lesson', onclick: levelUp } : null}
      again={{ label: 'Another round', onclick: again }}
      more={[
        ...(session === 'stretch' && whole && result.accuracy >= 0.9 && !promoted ? [{ label: `Make ${settings.stretchWpm} wpm the comfort speed`, onclick: promote }] : []),
        ...(wrong ? [{ label: wrong === 1 ? 'Repeat the missed prompt' : `Repeat ${wrong} missed prompts`, onclick: missedAgain }] : []),
        ...(missed.length > 1 ? [{ label: `Practise ${listed(missed.map(nameOf))}`, onclick: () => again(missed) }] : []),
      ]}
      {notes}
      {review}
      missed={wrong > 0}
    />
  {:else}
    <div class="answer grow" aria-live="polite">
      {#if stage === 'shown'}
        <Display sweep={brief ? GO_ON : 0} label={gotIt ? 'Right' : 'Missed'} tone={gotIt ? 'ok' : 'miss'} meta="{speeds.charWpm} wpm">
          <Compare want={item} got={typed.join('')} />
          {#snippet foot()}<div class="heard">
              <RhythmView rows={rhythm} labelWidth={rhythm.length > 1 ? 72 : 0} height={14} unit={1.2 / speeds.charWpm} />
            </div>
            {#if pairRows.length}<div class="heard two"><RhythmView rows={pairRows} labelWidth={32} height={14} unit={1.2 / speeds.charWpm} /></div>{/if}{/snippet}
        </Display>
      {:else if stage === 'paused'}
        <Display label="Paused" meta="{speeds.charWpm} wpm"><p class="cue still">Paused</p><p class="muted">The same prompt plays again when you resume.</p></Display>
      {:else}
        <Display label={early ? 'Answer entered' : stage === 'playing' ? 'Receiving' : 'Type what you heard'} tone="rx" live={stage === 'playing'} meta="{speeds.charWpm} wpm">
          {#if stage === 'playing' && !typed.length}<p class="cue">Listen</p>{:else}<Typed {typed} />{/if}
          {#if early}<p class="muted">Your answer will be checked when the sound ends.</p>{/if}
        </Display>
      {/if}
    </div>
    {#if stage !== 'shown' || brief}<Keyboard {onkey} disabled={stage === 'shown' || stage === 'paused'} showSpace={spaced} showDel={!single} go={typed.length > 0} keys={own ? ownKeys : known} also={own ? ownWords : []} actions={inline ? controls : undefined} />{/if}
  {/if}

  {#snippet footer()}
    {#if stage === 'ready'}
      <Button kind="primary" onclick={start} hint="Enter" disabled={material === 'text' && !ownWords.length}>Start</Button>
    {:else if stage === 'done'}
      <!-- RoundEnd has the buttons. -->
    {:else if !inline}
      {#if stage === 'shown' && !brief}<Button kind="primary" onclick={advance} hint="Enter">Next</Button>{/if}
      {#if stage === 'paused'}<Button kind="primary" onclick={resume} hint="Enter">Resume</Button>
      {:else}<Button onclick={replay} hint={stage === 'shown' ? 'R' : 'Alt+R'}>Replay</Button>{/if}
      {#if stage === 'playing' || stage === 'typing' || brief}<Button onclick={pause}>Pause</Button>{/if}
      {#if stage === 'shown' && !brief && !gotIt && textTokens(item).length > 1}<Button onclick={slower}>Hear it slower</Button>{/if}
      {#if swapped}<Button onclick={() => playPair(swapped!.want, swapped!.got)}>Play {nameOf(swapped.want)} and {nameOf(swapped.got)}</Button>{/if}
      {#if log.length && !upright.current}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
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
    } else if (e.altKey && e.code === 'KeyR' && (stage === 'playing' || stage === 'typing')) {
      e.preventDefault();
      if (!e.repeat) void replay();
    } else if (e.key === 'Enter' && stage === 'paused' && !e.repeat && !forControl(e)) {
      e.preventDefault();
      void resume();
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
  .speed {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .speed h2 {
    font-size: var(--size-m);
  }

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

  .cue {
    color: var(--rx);
    font-size: var(--size-big);
    font-weight: var(--weight-strong);
  }

  .still {
    color: var(--muted);
  }

  /* Bars at one scale whatever the length, so a dit never looks like a dah. */
  .hear {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    min-height: var(--target-min);
    min-width: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font-size: var(--size-s);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .heard {
    display: flex;
    justify-content: center;
  }

  .two {
    margin-top: var(--s-2);
    padding-top: var(--s-2);
    border-top: var(--hairline) solid var(--line);
  }

  .list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
    gap: 0 var(--s-3);
  }

  .list li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
    min-height: var(--target-min);
    border-bottom: var(--hairline) solid var(--line);
    white-space: nowrap;
  }
</style>
