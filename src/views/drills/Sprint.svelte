<script lang="ts">
  // Callsign and word sprint: speed rises 2 wpm after each right answer and
  // falls 2 after a miss. Callsigns and words use only your lesson's characters.
  import { againKind } from '../../lib/state/today.svelte';
  import { onDestroy } from 'svelte';
  import DrillFrame, { upright } from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Readout from '../../ui/Readout.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import Keyboard, { keysDrawn } from '../../ui/Keyboard.svelte';
  import Typed from '../../ui/Typed.svelte';
  import { practiceClock } from '../../lib/util/clock';
  import Correction from '../../ui/Correction.svelte';
  import RhythmView from '../../ui/RhythmView.svelte';
  import { follow, played } from '../../lib/audio/sounding.svelte';
  import { buildSchedule } from '../../lib/morse/schedule';
  import Misses from '../../ui/Misses.svelte';
  import { href } from '../../lib/state/router.svelte';
  import Compare from '../../ui/Compare.svelte';
  import { engine } from '../../lib/audio/engine';
  import { signal } from '../../lib/state/signal.svelte';
  import { settings, strict } from '../../lib/state/settings.svelte';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import { currentLevel, playCw, receiveSpeeds, saveSession, wait } from '../../lib/train/session';
  import { items } from '../../lib/train/generate';
  import { usesOnly } from '../../lib/train/words';
  import { forControl } from '../../lib/util/keys';
  import { sameText } from '../../lib/util/text';
  import { mulberry32, pick, randomSeed, shuffle } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';

  const ROUND = 20;
  /** How long a right answer shows before the next one, in ms. */
  const GO_ON = 1200;
  const rng = mulberry32(randomSeed());
  signal.receiving = true;

  let material = $state<'callsigns' | 'words'>('callsigns');
  let stage = $state<'ready' | 'playing' | 'typing' | 'shown' | 'done'>('ready');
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
    const pb = await playCw(item, { charWpm: wpm, effectiveWpm: wpm });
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
  const inline = $derived(!keysDrawn() && (stage === 'playing' || stage === 'typing' || brief));
  const top = $derived(Math.max(0, ...log.filter((l) => l.ok).map((l) => l.wpm)));
  const last = $derived(log[log.length - 1]);
  const missed = $derived(log.filter((l) => !l.ok));
  const kind = $derived(material === 'callsigns' ? 'callsign' : 'word');
  /** Drawn only once the answer is in. */
  const drawn = $derived(stage === 'shown' && last && !strict() ? buildSchedule(last.item, { charWpm: last.wpm, leadIn: 0, tail: 0 }) : null);
</script>

{#snippet speed()}<div class="speed"><h2>Speed</h2><SpeedSteps overall={false} /></div>{/snippet}

{#snippet controls()}
  <Button onclick={replay} hint="Alt+R">Replay</Button>
  {#if log.length}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
{/snippet}

<DrillFrame title="Callsign and word sprint" eyebrow="{currentLevel().name} · {material === 'callsigns' ? 'callsigns' : 'words'}"
  side={stage === 'ready' ? speed : undefined}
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
    <p class="muted">Type each {material === 'callsigns' ? 'callsign' : 'word'} you hear. The round has {ROUND} {material}, and the first plays at {receiveSpeeds().charWpm} wpm. The speed goes up by 2 wpm after a correct answer. After a miss it drops by 2 wpm, down to 5 wpm.</p>
    {#if tooFew}
      {#if buildPool(material === 'callsigns' ? 'words' : 'callsigns').length > 1}
        <p>{currentLevel().name} doesn't have enough characters for {material} yet. Choose {material === 'callsigns' ? 'Words' : 'Callsigns'} above, or a later lesson.</p>
      {:else}
        <p>Your lesson needs more characters for this drill. Choose another lesson or return to Practice.</p>
        <div class="ways"><Button href={href('practice', 'lessons')}>All lessons</Button><Button href={href('practice')}>Back to Practice</Button></div>
      {/if}
    {/if}
  {:else if stage === 'done'}
    <Readout
      big
      items={[
        { label: 'Top speed copied', value: top || 'none', unit: top ? 'wpm' : '' },
        { label: 'Copied', value: `${log.filter((l) => l.ok).length} of ${log.length}` },
      ]}
    />
    {#if repeat}<p class="muted">You repeated the {kind}s you missed, at the speeds they first played.</p>
    {:else if log.length < ROUND}<p class="muted">You answered {log.length} of {ROUND} {kind}s.</p>{/if}
    <Correction rows={log.map((l) => ({ want: l.item, got: l.got }))} />
    <Misses misses={log.filter((l) => !l.ok).map((l) => ({ want: l.item, got: l.got, charWpm: l.wpm }))} />
    <ul class="list">
      <li class="heads" aria-hidden="true"><span>wpm</span><span>Sent</span><span>You typed</span></li>
      {#each log as l, k (k)}
        <li class={l.ok ? 'right' : 'wrong'}><span class="num muted">{l.wpm}</span><span class="mono">{l.item}</span><span class="muted mono">{l.got || 'nothing'}</span></li>
      {/each}
    </ul>
  {:else}
    <div class="row grow" aria-live="polite">
      {#if stage === 'shown' && last}
        <Display label={last.ok ? 'Right' : 'Missed'} tone={last.ok ? 'ok' : 'miss'} meta="{last.wpm} wpm">
          <Compare want={last.item} got={last.got} />
          <p class="muted">{n >= total ? `You have answered all ${total} ${kind}s.` : repeat ? `The next one plays at ${repeat[n].wpm} wpm.` : wpm === last.wpm ? `The next one stays at ${wpm} wpm.` : `The next one plays at ${wpm} wpm.`}</p>
          {#snippet foot()}{#if drawn}<RhythmView rows={[{ label: '', marks: drawn.marks, chars: drawn.chars, tone: 'rx', played: played('sprint') }]} labelWidth={0} height={14} unit={1.2 / last!.wpm} center />{/if}{/snippet}
        </Display>
      {:else}
        <Display label={early ? 'Answer entered' : stage === 'playing' ? 'Receiving' : 'Type what you heard'} tone="rx" live={stage === 'playing'} meta="{wpm} wpm">
          {#if stage === 'playing' && !typed.length}<p class="cue">Listen</p>{:else}<Typed {typed} />{/if}
          {#if early}<p class="muted">BeepBeep checks it when the sound ends.</p>{/if}
        </Display>
      {/if}
    </div>
    {#if stage !== 'shown' || brief}<Keyboard {onkey} disabled={stage === 'shown'} showSpace={false} go={typed.length > 0} keys={currentLevel().known} actions={inline ? controls : undefined} />{/if}
  {/if}

  {#snippet footer()}
    {#if inline}<!-- In one row with Done. -->
    {:else if stage !== 'ready' && stage !== 'done'}
      {#if stage === 'shown' && !brief}<Button kind="primary" onclick={next} hint="Enter">Next</Button>{/if}
      <Button onclick={replay} hint={stage === 'shown' ? 'R' : ''}>Replay</Button>
      {#if log.length && !upright.current}<Button kind="quiet" onclick={finishEarly} hint="Esc">Finish now</Button>{/if}
    {:else}
      <Button kind={stage === 'done' ? againKind() : 'primary'} onclick={() => start()} hint="Enter" disabled={tooFew}>{stage === 'done' ? 'Again' : 'Start'}</Button>
      {#if stage === 'done' && missed.length}<Button onclick={() => start(shuffle(rng, missed.map((l) => ({ item: l.item, wpm: l.wpm }))))}>{missed.length === 1 ? `Repeat the missed ${kind}` : `Repeat ${missed.length} missed ${kind}s`}</Button>{/if}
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
    } else if (e.key === 'Enter' && (stage === 'ready' || stage === 'done') && !forControl(e)) {
      e.preventDefault();
      void start();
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
    grid-template-columns: 4ch 1fr 1fr;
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

  .right span:nth-child(2) {
    color: var(--ok);
  }

  .wrong span:nth-child(2) {
    color: var(--fault);
  }
</style>
