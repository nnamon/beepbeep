<script lang="ts">
  // Head copy: a station's turn in a QSO plays with nothing on screen and no
  // typing (optionally three words of notes). Afterwards, questions about what
  // was said.
  import RoundEnd from '../../ui/RoundEnd.svelte';
  import { onDestroy } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Icon from '../../ui/Icon.svelte';
  import Button from '../../ui/Button.svelte';
  import SpeedSteps from '../../ui/SpeedSteps.svelte';
  import Toggle from '../../ui/Toggle.svelte';
  import TokenText from '../../ui/TokenText.svelte';
  import { engine } from '../../lib/audio/engine';
  import { signal } from '../../lib/state/signal.svelte';
  import { maybeTaper, playCw, receiveSpeeds, saveSession } from '../../lib/train/session';
  import { speedShort } from '../../lib/train/classes';
  import { makeIdentity, type BotIdentity } from '../../lib/qso/bot';
  import { editDistance, textTokens } from '../../lib/util/text';
  import { mulberry32, pick, randomSeed } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';

  const rng = mulberry32(randomSeed());
  signal.receiving = true;

  type Field = 'name' | 'qth' | 'rig' | 'ant' | 'wx' | 'ask';
  const ASKS = [
    { text: 'HW CPY?', label: 'How you copy' },
    { text: 'WAT RIG HR?', label: 'Your rig' },
    { text: 'HW IS UR WX?', label: 'Your weather' },
  ];

  let notesAllowed = $state(false);
  let stage = $state<'ready' | 'playing' | 'questions' | 'done'>('ready');
  let id = $state.raw<BotIdentity | null>(null);
  let ask = $state.raw(ASKS[0]);
  let text = $state('');
  let notes = $state('');
  let answers = $state<Record<Field, string>>({ name: '', qth: '', rig: '', ant: '', wx: '', ask: '' });
  let marks = $state<Record<Field, boolean>>({ name: false, qth: false, rig: false, ant: false, wx: false, ask: false });
  const practice = practiceClock(Date.now, 180_000);

  /** The speeds the message was sent at. Playing it again uses the same ones. */
  let at = $state(receiveSpeeds());
  const speeds = $derived(stage === 'ready' ? receiveSpeeds() : at);

  function compose(b: BotIdentity): string {
    ask = pick(rng, ASKS);
    return `GE OM TNX FER CALL = NAME HR IS ${b.name} ${b.name} = QTH IS ${b.qth} ${b.state} = RIG IS ${b.rig} ES ANT IS ${b.ant} = WX HR ${b.wx} = ${ask.text} K`;
  }

  /** Bumped on each start and stop, so an earlier one can't ask its questions. */
  let run = 0;
  /** How much has played, 0 to 1: a steady bar, so you know how long is left. */
  let gone = $state(0);
  let clock: ReturnType<typeof setInterval> | null = null;
  function timeline(pb: { startTime: number; duration: number }) {
    if (clock) clearInterval(clock);
    clock = setInterval(() => (gone = Math.max(0, Math.min(1, (engine.now - pb.startTime) / pb.duration))), 250);
  }

  function stop() {
    run++;
    if (clock) clearInterval(clock);
    engine.stopAll();
    void keepAwake(false);
    stage = 'ready';
  }

  async function start() {
    if (stage === 'playing') return;
    id = makeIdentity(rng);
    text = compose(id);
    at = receiveSpeeds();
    notes = '';
    answers = { name: '', qth: '', rig: '', ant: '', wx: '', ask: '' };
    stage = 'playing';
    gone = 0;
    practice.start();
    void keepAwake(true);
    const me = ++run;
    const pb = await playCw(text, { ...at, asks: true });
    if (me !== run) return;
    timeline(pb);
    await pb.done;
    if (me !== run) return;
    if (clock) clearInterval(clock);
    if (stage === 'playing') stage = 'questions';
    void keepAwake(false);
  }

  /**
   * Copied: exactly, or one letter off in a longer word, or most of a long
   * answer (DIPOLE for a DIPOLE ANTENNA). One or two letters alone are not
   * a copy of a longer word.
   */
  const near = (a: string, b: string) => {
    const x = a.trim().toUpperCase().replace(/\s+/g, ' ');
    const y = b.toUpperCase();
    if (!x) return false;
    if (x === y) return true;
    if (y.length >= 4 && editDistance([...x], [...y]) <= 1) return true;
    return y.includes(x) && x.length >= Math.max(3, Math.ceil(y.length * 0.6));
  };

  function check() {
    const b = id!;
    marks = {
      name: near(answers.name, b.name),
      qth: near(answers.qth, b.qth) || near(answers.qth, `${b.qth} ${b.state}`),
      rig: near(answers.rig, b.rig),
      ant: near(answers.ant, b.ant),
      wx: near(answers.wx, b.wx),
      ask: answers.ask === ask.label,
    };
    stage = 'done';
    const got = Object.values(marks).filter(Boolean).length;
    void saveSession({
      mode: 'head-copy',
      seconds: practice.seconds(),
      sending: false,
      items: 6,
      accuracy: got / 6,
      wpm: at.charWpm,
      effectiveWpm: at.effectiveWpm,
    });
    maybeTaper(got / 6);
  }

  onDestroy(() => {
    run++;
    if (clock) clearInterval(clock);
    signal.receiving = false;
    engine.stopAll();
    void keepAwake(false);
  });

  const fields: { key: Exclude<Field, 'ask'>; label: string }[] = [
    { key: 'name', label: 'Name' },
    { key: 'qth', label: 'Location (QTH)' },
    { key: 'rig', label: 'Radio (rig)' },
    { key: 'ant', label: 'Antenna' },
    { key: 'wx', label: 'Weather' },
  ];
  const sent = (k: Exclude<Field, 'ask'>) => (!id ? '' : k === 'qth' ? `${id.qth} ${id.state}`.trim() : id[k]);
  /** The sentence of the message that held an answer. */
  const PART: Record<Field, number> = { name: 1, qth: 2, rig: 3, ant: 3, wx: 4, ask: 5 };
  const sentence = (k: Field) => text.split(' = ')[PART[k]].replace(/ K$/, '');
  const score = $derived(Object.values(marks).filter(Boolean).length);
</script>

{#snippet part(k: Field)}<button type="button" class="part" onclick={() => (engine.stopAll(), void playCw(sentence(k), at))} aria-label="Hear the part about {k === 'ask' ? 'the question' : fields.find((f) => f.key === k)!.label}"><Icon name="play" size={14} /> Hear this part</button>{/snippet}

{#snippet speed()}<div class="speed"><h2>Speed</h2><SpeedSteps /></div>{/snippet}

<DrillFrame
  title="Head copy"
  eyebrow={speedShort(speeds.charWpm, speeds.effectiveWpm)}
  side={stage === 'ready' ? speed : undefined}
  sideFirst
  setup={stage === 'ready'}
  running={stage === 'playing' || stage === 'questions'}
  progress={stage === 'playing' ? gone : null}
>
  {#if stage === 'ready'}
    <div class="intro">
      <p class="muted">
        Listen to one station's turn in a QSO (a contact between two stations), then answer 6 questions about what they sent.
      </p>
      <Toggle bind:checked={notesAllowed} label="Allow notes" detail="You can write up to 3 words while you listen." />
    </div>
  {:else if stage === 'playing'}
    <Display label="Receiving" tone="rx" live meta="{at.charWpm} wpm"><p class="big">Listen</p></Display>
    {#if notesAllowed}
      <label class="notes">
        <span class="label">Notes, up to 3 words</span>
        <input
          class="mono"
          bind:value={notes}
          autocapitalize="characters"
          autocomplete="off"
          spellcheck="false"
          oninput={() => (notes = notes.split(/\s+/).slice(0, 3).join(' '))}
        />
      </label>
    {/if}
  {:else}
    {#if stage === 'done'}
      {#snippet review()}<Display label="What was sent" tone="rx" align="start" tall={false}><TokenText tokens={textTokens(text).map((t) => ({ t }))} size="l" /></Display>{/snippet}
      <RoundEnd
        items={[{ label: 'Copied', value: `${score} of 6`, tone: score === 6 ? 'ok' : '' }]}
        again={{ label: 'Another message', onclick: () => void start() }}
        more={[{ label: 'Hear the whole message again', onclick: () => (engine.stopAll(), void playCw(text, at)) }]}
        {review}
        reviewLabel="Read the message"
      />
    {/if}
    <form class="qs" onsubmit={(e) => { e.preventDefault(); check(); }}>
      {#if notes}<p class="muted">Your notes: <span class="mono">{notes}</span></p>{/if}
      {#each fields as f (f.key)}
        <label class="q">
          <span class="label">{f.label}</span>
          <input
            class="mono"
            bind:value={answers[f.key]}
            disabled={stage === 'done'}
            autocapitalize="characters"
            autocomplete="off"
            spellcheck="false"
          />
          {#if stage === 'done'}<span class="mark" class:ok={marks[f.key]}>{marks[f.key] ? 'Copied' : 'Missed'}</span>{#if !marks[f.key]}<span class="was">It was <span class="mono">{sent(f.key)}</span></span>{@render part(f.key)}{/if}{/if}
        </label>
      {/each}
      <fieldset class="q">
        <legend class="label">What the station asked about</legend>
        <div class="choices">
          {#each ASKS as a (a.label)}
            <label><input type="radio" name="ask" value={a.label} bind:group={answers.ask} disabled={stage === 'done'} /> {a.label}</label>
          {/each}
        </div>
        {#if stage === 'done'}<span class="mark" class:ok={marks.ask}>{marks.ask ? 'Copied' : 'Missed'}</span>{#if !marks.ask}<span class="was">It asked about {ask.label.toLowerCase()}.</span>{@render part('ask')}{/if}{/if}
      </fieldset>
      {#if stage === 'questions'}<Button kind="primary" type="submit">Check</Button>{/if}
    </form>
  {/if}

  {#snippet footer()}
    {#if stage === 'playing'}<Button onclick={stop} hint="Esc">Stop</Button>{/if}
    {#if stage === 'ready'}<Button kind="primary" onclick={start} hint="Enter">Start</Button>{/if}
  {/snippet}
</DrillFrame>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && stage === 'playing') {
      e.preventDefault();
      stop();
    } else if (e.key === 'Enter' && stage === 'ready' && !forControl(e)) {
      e.preventDefault();
      void start();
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
    gap: var(--s-2);
    max-width: var(--reading);
  }

  .big {
    color: var(--rx);
    font-size: var(--size-xl);
    font-weight: var(--weight-strong);
  }

  .notes,
  .q {
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
  }

  .qs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: var(--s-2) var(--s-3);
    align-items: start;
  }

  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    grid-column: 1 / -1;
  }

  .choices {
    display: flex;
    gap: var(--s-3);
    flex-wrap: wrap;
  }

  .choices label {
    display: inline-flex;
    gap: var(--s-1);
    align-items: center;
    min-height: var(--target-min);
  }

  input:not([type='radio']) {
    min-height: var(--target);
    padding: 0 var(--s-1);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    font-size: var(--size-field);
    text-transform: uppercase;
  }

  input[type='radio'] {
    accent-color: var(--ink);
  }

  .mark {
    font-size: var(--size-s);
    font-weight: var(--weight-strong);
    color: var(--fault);
  }

  .was {
    font-size: var(--size-s);
  }

  .part {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: var(--s-1);
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
  }

  .mark.ok {
    color: var(--ok);
  }
</style>
