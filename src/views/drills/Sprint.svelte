<script lang="ts">
  // Callsign and word sprint: speed rises 2 wpm after each right answer and
  // falls 2 after a miss. Callsigns and words use only your lesson's characters.
  import { onDestroy, onMount } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import RoundEnd from '../../ui/RoundEnd.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import Keyboard, { keysDrawn } from '../../ui/Keyboard.svelte';
  import Typed from '../../ui/Typed.svelte';
  import { practiceClock } from '../../lib/util/clock';
  import { whenHidden } from '../../lib/util/hidden';
  import RhythmView from '../../ui/RhythmView.svelte';
  import { follow, played } from '../../lib/audio/sounding.svelte';
  import { buildSchedule } from '../../lib/morse/schedule';
  import Icon from '../../ui/Icon.svelte';
  import { href } from '../../lib/state/router.svelte';
  import Compare from '../../ui/Compare.svelte';
  import { engine } from '../../lib/audio/engine';
  import { signal } from '../../lib/state/signal.svelte';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import { currentLevel, playCw, receiveSpeeds, saveSession, trackLevels, wait } from '../../lib/train/session';
  import { items } from '../../lib/train/generate';
  import { usesOnly } from '../../lib/train/words';
  import { forControl } from '../../lib/util/keys';
  import { align, sameText, textTokens } from '../../lib/util/text';
  import { mulberry32, pick, randomSeed, shuffle } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';

  const ROUND = 20;
  /** How long a right answer shows before the next one, in ms. */
  const GO_ON = 1200;
  const rng = mulberry32(randomSeed());
  signal.receiving = true;

  let material = $state<'callsigns' | 'words'>('callsigns');
  let stage = $state<'ready' | 'playing' | 'typing' | 'paused' | 'shown' | 'done'>('ready');
  let wpm = $state(receiveSpeeds().charWpm);
  let n = $state(0);
  let item = $state('');
  let typed = $state<string[]>([]);
  let log = $state<{ item: string; got: string; wpm: number; ok: boolean }[]>([]);
  const clock = practiceClock();
  /** Bumped each time something plays, so only the newest one says when it has finished. */
  let playing = 0;
  let pool: string[] = [];
  /** The ones missed in the last round, played again at the speeds they came at. */
  let repeat = $state<{ item: string; wpm: number }[] | null>(null);
  const total = $derived(repeat?.length ?? ROUND);
  let endPerf = 0;
  /** Done was pressed while it still played: the answer is checked after the last tone. */
  let early = $state(false);
  /** Bumped for each item and on leaving, so nothing plays after you have moved on. */
  let turn = 0;

  /** Callsigns or words made only of the characters you know. */
  function buildPool(kind = material): string[] {
    const known = new Set(currentLevel().known);
    return [...new Set(items(rng, kind, known, 60).filter((x) => usesOnly(x, known)))];
  }
  // Callsigns need digits: until the lesson has some, start on words.
  if (buildPool('callsigns').length < 2) material = 'words';
  const tooFew = $derived(stage === 'ready' && buildPool(material).length < 2);

  async function start(again: { item: string; wpm: number }[] | null = null) {
    if (stage !== 'ready' && stage !== 'done') return;
    repeat = again;
    pool = buildPool();
    if (!again && pool.length < 2) return;
    wpm = receiveSpeeds().charWpm;
    n = 0;
    log = [];
    clock.start();
    void keepAwake(true);
    await next();
  }

  /** Right, and the next one follows by itself: the answer keys stay where they are. */
  let brief = $state(false);
  let going = 0;
  async function goOn() {
    const mine = ++going;
    const me = turn;
    brief = true;
    await wait(GO_ON);
    if (mine === going && me === turn && stage === 'shown') await next();
  }

  async function next() {
    going++;
    brief = false;
    const me = ++turn;
    engine.stopAll();
    if (n >= total) return finish();
    item = repeat ? repeat[n].item : pick(rng, pool);
    if (repeat) wpm = repeat[n].wpm;
    typed = [];
    await play(me);
  }

  async function play(me: number) {
    const mine = ++playing;
    early = false;
    stage = 'playing';
    endPerf = Infinity;
    const pb = await playCw(item, { charWpm: wpm, effectiveWpm: wpm, asks: true });
    if (me !== turn || mine !== playing) return;
    endPerf = performance.now() + (pb.startTime - engine.now + pb.duration - 0.2) * 1000;
    await wait(Math.max(0, endPerf - performance.now()));
    if (me !== turn || mine !== playing) return;
    if (early) return submit();
    await pb.done;
    if (me === turn && mine === playing && stage === 'playing') stage = 'typing';
  }

  function onkey(k: string) {
    if (stage !== 'typing' && stage !== 'playing') return;
    if (k === 'DONE') {
      // Enter with nothing typed before it has finished playing is a stray press.
      if (performance.now() >= endPerf) submit();
      else if (typed.length) early = true;
      return;
    }
    early = false;
    if (k === 'DEL') typed.pop();
    else if (k !== ' ') typed.push(k);
  }

  function submit() {
    if (stage !== 'typing' && stage !== 'playing') return;
    clock.touch();
    const got = typed.join('');
    const ok = sameText(item, got);
    log.push({ item, got, wpm, ok });
    n++;
    if (!repeat) wpm = Math.max(5, wpm + (ok ? 2 : -2));
    // Strict mode holds answers until the end of the round.
    if (strict()) void next();
    else {
      stage = 'shown';
      if (settings.autoNext && ok) void goOn();
    }
  }

  /** Plays it again at the speed it came in. While it is still to be answered, the answer waits for the end. */
  async function replay() {
    engine.stopAll();
    going++;
    brief = false;
    if (stage === 'shown' && last) return void follow('sprint', await playCw(last.item, { charWpm: last.wpm, effectiveWpm: last.wpm }));
    await play(turn);
  }

  /** Stands still until Resume, which plays the same one again. What you typed so far stays. */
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
    await play(turn);
  }
  onMount(() => whenHidden(pause));

  /** The same characters with more room between them. */
  async function slower() {
    if (!last) return;
    engine.stopAll();
    going++;
    brief = false;
    follow('sprint', await playCw(last.item, { charWpm: last.wpm, effectiveWpm: Math.max(5, Math.round(last.wpm * 0.6)) }));
  }

  /** Ends the round with the answers so far. */
  function finishEarly() {
    if (!log.length || stage === 'ready' || stage === 'done') return;
    turn++;
    engine.stopAll();
    finish();
  }

  function finish() {
    stage = 'done';
    void keepAwake(false);
    void saveSession({
      mode: 'sprint',
      seconds: clock.seconds(),
      partial: !!repeat || log.length < ROUND,
      sending: false,
      items: log.length,
      accuracy: log.filter((l) => l.ok).length / Math.max(1, log.length),
      wpm: top,
    });
  }

  onDestroy(() => {
    turn++;
    signal.receiving = false;
    engine.stopAll();
    void keepAwake(false);
  });

  /** On a computer that types its answers, Replay and Finish now sit in one row with Done. */
  const inline = $derived(!keysDrawn() && (stage === 'playing' || stage === 'typing' || stage === 'paused' || brief));
  const top = $derived(Math.max(0, ...log.filter((l) => l.ok).map((l) => l.wpm)));
  const last = $derived(log[log.length - 1]);
  const missed = $derived(log.filter((l) => !l.ok));
  const kind = $derived(material === 'callsigns' ? 'callsign' : 'word');
  /** Drawn only once the answer is in. */
  const drawn = $derived(stage === 'shown' && last && !strict() ? buildSchedule(last.item, { charWpm: last.wpm, leadIn: 0, tail: 0 }) : null);
  /** The characters missed, marked in the drawing as in Copy drill. */
  const off = $derived.by(() => {
    if (!drawn || !last || last.ok) return [];
    const ops = align(textTokens(last.item), textTokens(last.got)).filter((o) => o.op !== 'ins');
    return drawn.chars.filter((_, k) => ops[k] && ops[k].op !== 'match');
  });
  /** The first lesson that has enough characters for a round of these. */
  const opensAt = (kind: 'callsigns' | 'words') =>
    trackLevels().find((l) => {
      const known = new Set(l.known);
      return new Set(items(mulberry32(7), kind, known, 60).filter((x) => usesOnly(x, known))).size >= 2;
    })?.name;
</script>

{#snippet speed()}<div class="speed"><h2>Speed</h2><SpeedSteps overall={false} /></div>{/snippet}

{#snippet controls()}
  {#if stage === 'paused'}<Button kind="primary" onclick={resume} hint="Enter">Resume</Button>
  {:else}<Button onclick={replay} hint="Alt+R">Replay</Button><Button onclick={pause}>Pause</Button>{/if}
  {#if log.length}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
{/snippet}

<DrillFrame title="Callsign and word sprint" eyebrow={stage !== 'ready' && upright.current ? currentLevel().name : `${currentLevel().name} · ${material}`}
  side={stage === 'ready' && !tooFew ? speed : undefined}
  sideFirst count={stage !== 'ready' && stage !== 'done' ? `${stage === 'shown' ? n : Math.min(n + 1, total)} / ${total}` : ''}
  running={stage !== 'ready' && stage !== 'done'}
  review={stage === 'shown' && !brief}
  leave={log.length && stage !== 'ready' && stage !== 'done' ? { label: 'Finish now', onclick: finishEarly } : undefined}
  answers={stage !== 'ready' ? log.map((l) => (strict() && stage !== 'done' ? 'in' : l.ok ? 'ok' : 'miss')) : undefined}
  {total}
  chars={buildPool().length > 1 ? currentLevel().known : undefined}
  setup={stage === 'ready'}
>
  {#if stage === 'ready'}
    <Segmented label="Material" bind:value={material} options={[{ value: 'callsigns', label: 'Callsigns' }, { value: 'words', label: 'Words' }]} />
    {#if !tooFew}<p class="muted">Type {ROUND} {material}, starting at {receiveSpeeds().charWpm} wpm. Each right answer adds 2 wpm, and each miss drops 2 wpm (down to 5 wpm).</p>
    {:else}
      {#if buildPool(material === 'callsigns' ? 'words' : 'callsigns').length > 1}
        <p>{currentLevel().name} doesn't have enough characters for {material} yet. Choose {material === 'callsigns' ? 'Words' : 'Callsigns'} above, or a later lesson.</p>
      {:else}
        <p>This drill needs more characters than {currentLevel().name} includes. Words open at {opensAt('words')}, and callsigns open at {opensAt('callsigns')}.</p>
        <div class="ways"><Button href={href('practice', 'lessons')}>Choose a lesson</Button><Button href={href('practice')}>Back to Practice</Button></div>
      {/if}
    {/if}
  {:else if stage === 'done'}
    {#snippet notes()}
      {#if log.length < total}<p>You answered {log.length} of {total} {kind}s.</p>
      {:else if repeat}<p>{repeat.length === 1 ? `You repeated the missed ${kind} at its original speed.` : `You repeated the ${kind}s you missed at their original speeds.`}</p>{/if}
    {/snippet}
    {#snippet review()}
      <ul class="list">
        <li class="heads" aria-hidden="true"><span>wpm</span><span>Sent</span><span>You typed</span></li>
        {#each log as l, k (k)}
          <li class={l.ok ? 'right' : 'wrong'}><span class="num muted">{l.wpm}</span><span class="mono">{l.item}</span><span class="muted mono">{l.got || 'nothing'}</span>{#if !l.ok}<button type="button" class="hear" onclick={() => (engine.stopAll(), void playCw(l.item, { charWpm: l.wpm, effectiveWpm: l.wpm, plain: true }))} aria-label="Hear it again: {textTokens(l.item).join(' ')}"><Icon name="play" size={14} /> Hear it</button>{/if}</li>
        {/each}
      </ul>
    {/snippet}
    <RoundEnd
      items={[
        { label: 'Top speed copied', value: top || 'none', unit: top ? 'wpm' : '' },
        { label: 'Copied', value: `${log.length - missed.length} of ${log.length}` },
      ]}
      rows={log.map((l) => ({ want: l.item, got: l.got }))}
      partial={log.length < total}
      again={{ label: 'Another round', onclick: () => void start() }}
      more={missed.length ? [{ label: missed.length === 1 ? `Repeat the missed ${kind}` : `Repeat ${missed.length} missed ${kind}s`, onclick: () => void start(shuffle(rng, missed.map((l) => ({ item: l.item, wpm: l.wpm })))) }] : []}
      {notes}
      {review}
      missed={missed.length > 0}
    />
  {:else}
    <div class="row grow" aria-live="polite">
      {#if stage === 'shown' && last}
        <Display sweep={brief ? GO_ON : 0} label={last.ok ? 'Right' : 'Missed'} tone={last.ok ? 'ok' : 'miss'} meta="{last.wpm} wpm">
          <Compare want={last.item} got={last.got} />
          <p class="muted">{n >= total ? (total === 1 ? `That was the last ${kind}.` : `You have answered all ${total} ${kind}s.`) : repeat ? `The next one plays at ${repeat[n].wpm} wpm.` : wpm === last.wpm ? `The next one stays at ${wpm} wpm.` : `The next one plays at ${wpm} wpm.`}</p>
          {#snippet foot()}{#if drawn}<RhythmView rows={[{ label: '', marks: drawn.marks, chars: drawn.chars, tone: 'rx', missed: off, played: played('sprint') }]} labelWidth={0} height={14} unit={1.2 / last!.wpm} center />{/if}{/snippet}
        </Display>
      {:else if stage === 'paused'}
        <Display label="Paused" meta="{wpm} wpm"><p class="cue still">Paused</p><p class="muted">The same {kind} plays again when you resume.</p></Display>
      {:else}
        <Display label={early ? 'Answer entered' : stage === 'playing' ? 'Receiving' : 'Type what you heard'} tone="rx" live={stage === 'playing'} meta="{wpm} wpm">
          {#if stage === 'playing' && !typed.length}<p class="cue">Listen</p>{:else}<Typed {typed} />{/if}
          {#if early}<p class="muted">Your answer will be checked when the sound ends.</p>{/if}
        </Display>
      {/if}
    </div>
    {#if stage !== 'shown' || brief}<Keyboard {onkey} disabled={stage === 'shown' || stage === 'paused'} showSpace={false} go={typed.length > 0} keys={currentLevel().known} actions={inline ? controls : undefined} />{/if}
  {/if}

  {#snippet footer()}
    {#if inline}<!-- In one row with Done. -->
    {:else if stage !== 'ready' && stage !== 'done'}
      {#if stage === 'shown' && !brief}<Button kind="primary" onclick={next} hint="Enter">Next</Button>{/if}
      {#if stage === 'paused'}<Button kind="primary" onclick={resume} hint="Enter">Resume</Button>
      {:else}<Button onclick={replay} hint={stage === 'shown' ? 'R' : 'Alt+R'}>Replay</Button>{/if}
      {#if stage === 'playing' || stage === 'typing' || brief}<Button onclick={pause}>Pause</Button>{/if}
      {#if stage === 'shown' && !brief && last && !last.ok}<Button onclick={slower}>Hear it slower</Button>{/if}
      {#if log.length && !upright.current}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
    {:else if stage === 'ready'}
      {#if !tooFew}<Button kind="primary" onclick={() => start()} hint="Enter">Start</Button>{/if}
    {/if}
  {/snippet}
</DrillFrame>

<svelte:window
  onkeydown={(e) => {
    // The press that sent the answer in is not also Next.
    if (e.defaultPrevented) return;
    if (e.key === 'Escape' && log.length && stage !== 'ready' && stage !== 'done') {
      e.preventDefault();
      finishEarly();
    } else if (e.altKey && e.code === 'KeyR' && (stage === 'playing' || stage === 'typing')) {
      e.preventDefault();
      if (!e.repeat) void replay();
    } else if (e.key === 'Enter' && stage === 'ready' && !forControl(e)) {
      e.preventDefault();
      void start();
    } else if (e.key === 'Enter' && stage === 'paused' && !e.repeat && !forControl(e)) {
      e.preventDefault();
      void resume();
    } else if (stage === 'shown' && !e.repeat && !forControl(e) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === 'Enter') {
        e.preventDefault();
        void next();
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

  .list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    max-width: 480px;
  }

  .list li {
    display: grid;
    grid-template-columns: 4ch 1fr 1fr 5em;
    align-items: center;
    gap: var(--s-1);
    border-bottom: var(--hairline) solid var(--line);
    padding: var(--s-1) 0;
  }

  .heads {
    color: var(--muted);
    font-size: var(--size-s);
  }

  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }

  .cue {
    color: var(--rx);
    font-size: var(--size-big);
    font-weight: var(--weight-strong);
  }

  .still {
    color: var(--muted);
  }

  .hear {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font-size: var(--size-s);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .right span:nth-child(2) {
    color: var(--ok);
  }

  .wrong span:nth-child(2) {
    color: var(--fault);
  }
</style>
