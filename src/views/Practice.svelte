<script module lang="ts">
  /** On the LICW track: which list Practice shows under Today. Kept until the page reloads. */
  const catalogue = $state<{ show: 'licw' | 'drills' }>({ show: 'licw' });
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { route, href } from '../lib/state/router.svelte';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { CAROUSEL_GROUPS, TRACK_NAMES, type TrackId } from '../lib/train/courses';
  import { CLASSES, EXERCISE_GROUPS, classById, groupOf, type ClassId } from '../lib/train/classes';
  import { nameOfExercise, notesOf, routineOf } from '../lib/train/notes';
  import SpeedSteps from '../ui/SpeedSteps.svelte';
  import Select from '../ui/Select.svelte';
  import Exercise from './drills/Exercise.svelte';
  import { currentLevel, laterStage, playCw, receiveSpeeds, trackLevels } from '../lib/train/session';
  import type { Step } from '../lib/train/today';
  import { doneBySession, isDone, lastDone, licwStage, nextStep, practised, roundsOf, setRunning, steps, toggle } from '../lib/state/today.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Stepper from '../ui/Stepper.svelte';
  import Steppers from '../ui/Steppers.svelte';
  import Button from '../ui/Button.svelte';
  import CharTiles from '../ui/CharTiles.svelte';
  import CourseStrip from '../ui/CourseStrip.svelte';
  import Readout from '../ui/Readout.svelte';
  import { soundGate } from '../ui/SoundGate.svelte';
  import { listed } from '../lib/util/list';
  import { engine } from '../lib/audio/engine';
  import { displayToken, signName } from '../lib/morse/code';
  import StartHere from '../ui/StartHere.svelte';
  import Lessons from './Lessons.svelte';
  import PairDrill from './drills/PairDrill.svelte';
  import Icon from '../ui/Icon.svelte';
  import LiveDecoder from './drills/LiveDecoder.svelte';
  import SendDrill from './drills/SendDrill.svelte';
  import HearSend from './drills/HearSend.svelte';
  import CopyDrill from './drills/CopyDrill.svelte';
  import Familiarity from './drills/Familiarity.svelte';
  import TtrDrill from './drills/TtrDrill.svelte';
  import IfrDrill from './drills/IfrDrill.svelte';
  import HeadCopy from './drills/HeadCopy.svelte';
  import Sprint from './drills/Sprint.svelte';

  /** The sliders on the lesson card are out. */
  let speedsOpen = $state(false);

  const mode = $derived(route.path[1] ?? '');
  const level = $derived(currentLevel());
  const levels = $derived(trackLevels());
  const idx = $derived(levels.findIndex((l) => l.id === level.id));
  const speeds = $derived(receiveSpeeds());
  // BC3 and later: every character is known, and the stage replaces the lesson.
  const later = $derived(laterStage());

  const cls = $derived(licwStage());

  const exerciseGroups = $derived(
    EXERCISE_GROUPS.map((g) => ({ g, items: cls.exercises.filter((e) => groupOf(cls, e) === g) })).filter((x) => x.items.length),
  );

  function pickClass(id: ClassId) {
    settings.licwClass = id;
    // Past the carousel the stage stands in for the lesson; the carousel lesson stays saved.
    if (id !== 'bc1' && id !== 'bc2') return;
    if (!level.id.startsWith(`licw-${id}`)) settings.level.licw = levels.find((l) => l.id.startsWith(`licw-${id}`))!.id;
  }

  // Today's list. A step ticks itself when a session of its kind is recorded
  // today; you can also tick it yourself. App reads it again on each change of
  // screen and when the app comes back into view.
  const list = $derived(steps());
  const required = $derived(list.filter((s) => !s.optional));
  const extras = $derived(list.filter((s) => s.optional));
  const doneCount = $derived(required.filter(isDone).length);
  const next = $derived(nextStep());
  /** Opening a step from here starts the session: a line above each drill then leads to the next. */
  function begin() {
    setRunning(true);
    settings.guideSeen = true;
  }
  /** The question about LICW strict mode is on screen, with the one filled button. */
  const asking = $derived(settings.track === 'licw' && !settings.licwAsked);
  const welcome = $derived(!settings.guideSeen && practised() === false);

  /** Its note in Today. On an iPhone the bar that turns sound on comes first: one thing to do at a time. */
  const greet = $derived(welcome && !soundGate.shut);

  const minutesLeft = $derived(required.filter((s) => !isDone(s)).reduce((a, s) => a + (s.minutes * (s.rounds - roundsOf(s))) / s.rounds, 0));

  function setTrack(t: TrackId) {
    settings.track = t;
  }

  function step(d: number) {
    const next = levels[Math.max(0, Math.min(levels.length - 1, idx + d))];
    settings.level[settings.track] = next.id;
  }

  /** The first 2 groups make the left column and the other 2 the right one: as many drills in each. */
  async function toDrills() {
    if (settings.track === 'licw') catalogue.show = 'drills';
    await tick();
    document.getElementById('all-h')?.focus();
    document.getElementById('all-h')?.scrollIntoView();
  }

  const MODES = $derived([
    { group: 'Listen and recognise', items: [
      { id: 'familiarity', name: 'Spot the new character', text: 'Hear a new sound 3 times, then tap whenever it comes up.' },
      { id: 'pair', name: 'Tell two apart', text: 'Choose which of 2 characters you heard.' },
      { id: 'ttr', name: 'Time to recognise (TTR)', text: 'Type each character before the time runs out.' },
      { id: 'head-copy', name: 'Head copy', text: 'Listen to a station, then answer 6 questions. You can take short notes.' },
    ] },
    { group: 'Send and copy', items: [
      { id: 'hear-send', name: 'Hear it, send it', text: 'Listen to a character or word, then send it back.' },
      { id: 'qso-learn', name: 'Learn QSOs', text: 'Practise a QSO (a contact between two stations) one reply at a time.', href: href('qso', 'learn') },
      { id: 'qso', name: 'QSO simulator', text: 'Practise a whole contact. The other station answers what you send.', href: href('qso') },
    ] },
    { group: 'Copy', items: [
      { id: 'copy', name: 'Copy drill', text: "Type what you hear, using your lesson's characters or your own text." },
      { id: 'ifr', name: 'Sound surfing', text: 'Type a steady stream of Morse that keeps going if you miss a character.' },
      { id: 'sprint', name: 'Callsign and word sprint', text: 'Type callsigns or words as the speed rises after each right answer and drops after a miss.' },
      { id: 'comfort', name: 'Comfort session', text: `Copy a round at your comfort speed, ${settings.comfortWpm} wpm.`, href: href('practice', 'copy', 'comfort') },
      { id: 'stretch', name: 'Stretch session', text: `Copy a round at your stretch speed, ${settings.stretchWpm} wpm.`, href: href('practice', 'copy', 'stretch') },
    ] },
    { group: 'Send', items: [
      { id: 'live', name: 'Live decoder', text: strict() ? 'Send anything you like and see what was read after you pause.' : 'Send anything you like and watch it decode live.' },
      { id: 'send', name: 'Send drill', text: 'Send the text on screen and see how it reads back.' },
    ] },
  ]);
</script>

{#if mode === 'class'}
  {#key route.path.join('/')}<Exercise classId={route.path[2] ?? ''} exerciseId={route.path[3] ?? ''} />{/key}
{:else if mode === 'live'}
  <LiveDecoder />
{:else if mode === 'send'}
  <SendDrill />
{:else if mode === 'hear-send'}
  <HearSend />
{:else if mode === 'copy'}
  {#key route.path.join('/')}<CopyDrill />{/key}
{:else if mode === 'familiarity'}
  <Familiarity />
{:else if mode === 'ttr'}
  <TtrDrill />
{:else if mode === 'ifr'}
  <IfrDrill />
{:else if mode === 'head-copy'}
  <HeadCopy />
{:else if mode === 'pair'}
  {#key route.path.join('/')}<PairDrill />{/key}
{:else if mode === 'lessons'}
  <Lessons />
{:else if mode === 'sprint'}
  <Sprint />
{:else}
  <div class="home">
    <section class="course" aria-labelledby="course-h">
      <div class="row-head">
        <h1 id="course-h">Practice</h1>
        <Segmented
          label="Course"
          value={settings.track}
          onchange={setTrack}
          options={[
            { value: 'koch', label: 'Koch' },
            { value: 'licw', label: 'LICW' },
          ]}
        />
      </div>

      {#if asking}
        <div class="ask" role="group" aria-labelledby="ask-h">
          <h2 id="ask-h">LICW strict mode</h2>
          <p class="muted">
            Strict mode hides rhythm drawings and the character reference, holds written answers until the end of copying
            rounds, shows your sending only after you pause, and hides the paddle options in BC1 and BC2. You can change
            this any time in Settings.
          </p>
          <div class="ask-actions">
            <Button kind="primary" onclick={() => { settings.licwStrict = true; settings.licwAsked = true; }}>Turn on</Button>
            <Button onclick={() => { settings.licwStrict = false; settings.licwAsked = true; }}>Not now</Button>
          </div>
        </div>
      {/if}

    </section>

    <!-- On an iPhone the bar that turns sound on comes first: one thing to do at a time. -->
    <section class="today" aria-labelledby="today-h">
      <div class="today-head">
        <h2 id="today-h">Today</h2>
        <span class="muted">{doneCount} of {required.length} done{#if next}<span class="left">{' · '}about {Math.round(minutesLeft)} min left</span>{/if}</span>
        <!-- On a phone the list of drills is a long way down. -->
        <button type="button" class="to-drills" onclick={toDrills}>All drills</button>
      </div>
      {#if greet}<StartHere first={level.added[0]} />{/if}
      {#if !later}
        <!-- On a phone the lesson panel is under Today: which lesson this is, its new sounds, and the way to another. -->
        <div class="now-lesson">
          {#if !welcome}<Button label="Hear {listed(level.added.map((t) => signName(t) || displayToken(t)))}" onclick={() => (engine.stopAll(), void playCw(level.added.join(' '), { plain: true }))}><Icon name="play" size={16} /></Button>{/if}
          <a href={href('practice', 'lessons')}>{level.name}{#if settings.track === 'koch'}{' · '}{#each level.added as t, i (t)}{i ? ' ' : ''}{#if signName(t) && !t.startsWith('<')}{signName(t)}{:else}<span class="mono">{displayToken(t)}</span>{/if}{/each}{/if}<span class="visually-hidden">, choose another lesson</span><Icon name="forward" size={16} /></a>
        </div>
      {/if}
      <!-- One stretch per step, as long as the step takes. -->
      <div class="line" aria-hidden="true">
        {#each required as s (s.id)}<span class:full={isDone(s)} class:now={s.id === next?.id} style:flex-grow={s.minutes}></span>{/each}
      </div>
      {#if !next}
        <div>
          <p class="up-name">All steps are done for today.</p>
          <p class="muted">Your steps start again tomorrow.</p>
        </div>
      {/if}
      {#snippet stepList(list: Step[])}
        <ol class="steps">
          {#each list as s (s.id)}
            <li class:done={isDone(s)} class:next={s.id === next?.id} class:many={s.rounds > 1 && !isDone(s)}>
              <button
                type="button"
                class="tick"
                role="checkbox"
                aria-checked={isDone(s)}
                aria-label="Done: {s.title}"
                title={doneBySession(s) ? 'Done in a session today' : undefined}
                onclick={() => toggle(s)}
              >
                {#if isDone(s)}<Icon name="check" size={16} />{/if}
              </button>
              <a href={href(...s.to)} onclick={begin}>
                <span class="name">{s.title}</span>
                {#if s.optional || s.id === next?.id}<span class="text muted">{s.why}</span>{/if}
              </a>
              <span class="min muted num">{#if s.rounds > 1 && !isDone(s)}<span class="rounds">{roundsOf(s) ? `${roundsOf(s)} of ${s.rounds}` : s.rounds} rounds</span>{/if}{s.minutes} min</span>
              <!-- The step to do now: larger, with the button that opens it. -->
              {#if s.id === next?.id}<div class="start"><Button kind={asking ? 'secondary' : 'primary'} href={href(...s.to)} onclick={begin}>{doneCount ? 'Continue' : 'Start'}</Button></div>{/if}
            </li>
          {/each}
        </ol>
      {/snippet}
      {@render stepList(required)}
      {#if extras.length}
        <h3 class="extra">If you have time</h3>
        {@render stepList(extras)}
      {/if}
    </section>

    <section class="lesson" aria-labelledby="lesson-h">
      <div class="lesson-head">
        <h2 id="lesson-h">{later ? 'LICW syllabus' : TRACK_NAMES[settings.track]}</h2>
        <a href={href('practice', 'lessons')}>All lessons</a>
      </div>
      {#if later}
        <strong class="stage">Stage {later.name}</strong>
      {:else}
        <div class="stepper">
          <Button kind="secondary" label="Previous lesson" disabled={idx <= 0} onclick={() => step(-1)}><Icon name="back" size={18} /></Button>
          <strong>{level.name}</strong>
          <Button kind="secondary" label="Next lesson" disabled={idx >= levels.length - 1} onclick={() => step(1)}><Icon name="forward" size={18} /></Button>
        </div>
        <div class="new">
          <span class="label">Press a new character to hear it</span>
          <CharTiles tokens={level.added} />
        </div>
      {/if}
      {#if later}
        <Readout items={[{ label: 'Characters introduced', value: level.known.length }, { label: 'Characters', value: speeds.charWpm, unit: 'wpm' }, { label: 'Overall', value: speeds.effectiveWpm, unit: 'wpm' }, { label: 'Sending', value: settings.sendWpm, unit: 'wpm' }]} />
      {:else}
        <CourseStrip />
        <Readout items={[{ label: 'Characters', value: speeds.charWpm, unit: 'wpm' }, { label: 'Overall', value: speeds.effectiveWpm, unit: 'wpm' }, { label: 'Sending', value: settings.sendWpm, unit: 'wpm' }]} />
      {/if}
        {#if speedsOpen}
          <div class="speeds" id="lesson-speeds">
            <SpeedSteps />
            <Steppers><Stepper label="Your sending speed" name="sending" value={settings.sendWpm} min={5} max={45} onstep={(d) => (settings.sendWpm += d)} /></Steppers>
          </div>
        {/if}
      <div class="more">
        {#if !strict()}<a class="ref" href={href('reference')}>Character reference</a>{/if}
        <button type="button" class="ref" aria-expanded={speedsOpen} aria-controls="lesson-speeds" onclick={() => (speedsOpen = !speedsOpen)}>{speedsOpen ? 'Close speeds' : 'Change speeds'}</button>
      </div>
    </section>

    {#if settings.track === 'licw'}
      <div class="wide shelf">
        <Segmented label="Show" bind:value={catalogue.show} options={[{ value: 'licw', label: 'LICW exercises' }, { value: 'drills', label: 'All drills' }]} />
      </div>
    {/if}
    {#if settings.track === 'licw' && catalogue.show === 'licw'}
      <section class="bc" aria-labelledby="bc-h">
        <div class="bc-head">
          <h2 id="bc-h">LICW exercises</h2>
          <Select label="Stage" options={CLASSES.map((c) => ({ value: c.id, label: c.name }))} value={cls.id} onchange={pickClass} />
          {#if cls.carousel && settings.licwEnrolled}
            {@const which = cls.carousel}
            <Select label="Lesson you joined at" options={CAROUSEL_GROUPS[which]} value={settings.carousel[which]} onchange={(v) => (settings.carousel[which] = v)} />
          {/if}
          <span class="band muted">{cls.band}</span>
        </div>
        <ul class="routine">
          {#if cls.carousel && settings.licwEnrolled}<li>Pick the lesson where you joined the carousel, then use the lesson arrows above to match where your class is now.</li>{/if}
          {#each routineOf(cls, settings.voice !== 'off') as r (r)}<li>{r}</li>{/each}
        </ul>
        {#each exerciseGroups as { g, items } (g)}
          <h3 class="ex-group">{g}</h3>
          <ol>
            {#each items as e (e.id)}
              <li>
                <a href={e.drill ? href('practice', ...e.drill) : href('practice', 'class', cls.id, e.id)}>
                  <span class="name">{nameOfExercise(e, settings.voice !== 'off')}</span>
                  <span class="text muted">{notesOf(e, settings.voice !== 'off').summary}</span>
                  <span class="chev"><Icon name="forward" size={16} /></span>
                </a>
              </li>
            {/each}
          </ol>
        {/each}
      </section>
    {/if}

    {#if settings.track !== 'licw' || catalogue.show === 'drills'}
    <section class="drills" aria-labelledby="all-h">
      <h2 id="all-h" tabindex="-1">All drills</h2>
      <div class="index">
        {#each [MODES.slice(0, 2), MODES.slice(2)] as col, ci (ci)}
          <div class="col">
            {#each col as g (g.group)}
              <section class="modes" aria-labelledby="g-{g.group}">
                <h3 id="g-{g.group}"><span class="hue" aria-hidden="true">{#if g.group.startsWith('Send')}<span class="tx"></span>{/if}{#if g.group !== 'Send'}<span class="rx"></span>{/if}</span>{g.group}</h3>
                <ul>
                  {#each g.items as m (m.id)}
                    {@const when = lastDone(m.id)}
                    <li>
                      <a href={m.href ?? href('practice', m.id)}>
                        <span class="name">{m.name}</span>
                        <span class="when muted">{#if when}<span class="visually-hidden">, last done </span>{when}{/if}</span>
                        <span class="text muted">{m.text}</span>
                        <span class="chev"><Icon name="forward" size={16} /></span>
                      </a>
                    </li>
                  {/each}
                </ul>
              </section>
            {/each}
          </div>
        {/each}
      </div>
    </section>
    {/if}
  </div>
{/if}

<style>
  .home {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: var(--s-3);
    align-items: start;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .course {
    grid-column: 1 / -1;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }

  .row-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
    flex-wrap: wrap;
  }

  .ask {
    border-left: 2px solid var(--signal);
    padding: var(--s-1) 0 var(--s-1) var(--s-2);
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    max-width: var(--reading);
  }

  .ask-actions {
    display: flex;
    gap: var(--s-1);
    flex-wrap: wrap;
    margin-top: var(--s-1);
  }

  .shelf {
    padding-top: var(--s-3);
  }

  .shelf + :is(.bc, .drills) {
    padding-top: 0;
  }

  .bc,
  .drills {
    grid-column: 1 / -1;
    padding-top: var(--s-3);
  }

  .drills > h2,
  .bc-head h2 {
    font-size: var(--size-l);
  }

  .bc-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--s-2) var(--s-3);
  }

  .bc-head h2 {
    flex-basis: 100%;
  }

  .band {
    padding-bottom: var(--s-1);
  }

  .routine {
    margin: var(--s-2) 0 0;
    padding-left: 1.2em;
    max-width: var(--reading);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .ex-group {
    margin-top: var(--s-3);
    font-size: var(--size-s);
    color: var(--muted);
    font-weight: var(--weight-strong);
  }

  .bc ol {
    list-style: none;
    margin: var(--s-1) 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0 var(--s-3);
    border-top: var(--hairline) solid var(--line);
  }

  .bc li {
    display: flex;
  }

  .bc a {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 1fr) auto;
    align-content: center;
    column-gap: var(--s-2);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
    text-decoration: none;
  }

  :is(.bc, .modes, .steps) a:hover .name {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .name {
    font-weight: var(--weight-strong);
  }

  .text {
    font-size: var(--size-s);
  }


  .today,
  .lesson {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    min-width: 0;
    padding: var(--s-3);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .to-drills {
    display: none;
    margin-left: auto;
    min-height: var(--target);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-decoration: underline;
  }

  @media (max-width: 760px) {
    /* The steps say their minutes; one line for the head. */
    .left {
      display: none;
    }

    .to-drills {
      display: block;
    }
  }

  #all-h {
    scroll-margin-top: var(--s-8);
  }

  #all-h:focus {
    outline: none;
  }

  .today {
    grid-column: span 7;
  }

  .lesson {
    grid-column: span 5;
  }

  .today-head,
  .lesson-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 var(--s-2);
    font-size: var(--size-s);
  }

  .lesson-head a,
  .ref {
    display: inline-flex;
    align-items: center;
    min-height: var(--target-min);
    margin: -12px 0;
    color: var(--muted);
    font-size: var(--size-s);
  }

  .more {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 var(--s-3);
  }

  button.ref {
    padding: 0;
    border: 0;
    background: none;
    text-decoration: underline;
  }

  .speeds {
    display: flex;
    flex-direction: column;
  }

  .line {
    display: flex;
    gap: 3px;
  }

  .line span {
    flex-basis: 0;
    height: 8px;
    border-radius: 1px;
    background: var(--line);
  }

  /* The step to do next is outlined, so nothing looks done before it is. */
  .line .now {
    border: var(--hairline) solid var(--signal);
    background: none;
  }

  .line .full {
    background: var(--ok);
  }

  .now-lesson {
    display: none;
  }

  .up-name {
    text-wrap: balance;
    font-size: var(--size-big);
    font-weight: var(--weight-strong);
    line-height: 1.2;
    letter-spacing: -0.01em;
  }

  .steps .next {
    --pad: var(--s-1);
    --tick-top: 7px;
  }

  .next .name {
    font-size: var(--size-big);
    line-height: 1.2;
    letter-spacing: -0.01em;
    text-wrap: balance;
  }

  .next .text {
    margin-top: var(--s-half);
    font-size: var(--size-m);
  }

  .start {
    grid-column: 2 / -1;
  }

  .start :global(.btn) {
    min-width: 144px;
    font-size: var(--size-l);
  }

  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .steps li {
    --pad: var(--s-half);

    /* Where each circle starts, level with the first line of its step. */
    --tick-top: 2px;

    position: relative;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--s-1) var(--s-2);
    padding: var(--pad) 0;
  }

  /* The steps run in order: a rule joins each circle to the next. */
  .steps li:not(:last-child)::before,
  .steps li + li::after {
    content: '';
    position: absolute;
    left: 13px;
    width: 2px;
    background: var(--line);
  }

  /* From the circle down to the end of its row, then from the top of the next row to its circle. */
  .steps li:not(:last-child)::before {
    top: calc(var(--pad) + var(--tick-top) + 28px);
    bottom: 0;
  }

  .steps li + li::after {
    top: 0;
    height: calc(var(--pad) + var(--tick-top));
  }

  .steps .done:not(:last-child)::before,
  .steps .done + li::after {
    background: var(--ok);
  }

  .tick {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    margin-top: var(--tick-top);
    padding: 0;
    border: 2px solid var(--muted);
    border-radius: 50%;
    background: var(--surface);
    color: var(--bg);
  }

  /* The circle stays small; the area you can tap is a full-size square around it. */
  .tick::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: var(--target);
    height: var(--target);
    transform: translate(-50%, -50%);
  }

  .next .tick {
    border-color: var(--signal);
  }

  .done .tick {
    border-color: var(--ok);
    background: var(--ok);
  }

  .steps a {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: var(--target);
    padding-top: var(--s-half);
    text-decoration: none;
  }

  .done .name {
    color: var(--muted);
  }

  .min {
    padding-top: var(--s-half);
    font-size: var(--size-s);
    text-align: right;
  }

  .rounds {
    display: block;
  }

  .extra {
    padding-top: var(--s-1);
    border-top: var(--hairline) solid var(--line);
  }

  .stage {
    font-size: var(--size-big);
    line-height: 1.2;
  }

  .stepper {
    display: flex;
    align-items: center;
    gap: var(--s-1);
  }

  .stepper :global(.btn) {
    padding: 0 var(--s-1);
  }

  .stepper strong {
    flex: 1;
    min-width: 0;
    text-align: center;
    font-size: var(--size-big);
    line-height: 1.2;
  }

  .new {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .index {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--s-3) var(--s-5);
    align-items: start;
    margin-top: var(--s-2);
  }

  .col {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }

  .modes ul {
    list-style: none;
    margin: var(--s-1) 0 0;
    padding: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .modes a {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-content: center;
    column-gap: var(--s-2);
    min-height: 60px;
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
    text-decoration: none;
  }

  .modes .text {
    grid-column: 1 / 3;
  }

  .chev {
    grid-column: 3;
    grid-row: 1 / 3;
    align-self: center;
    display: flex;
    color: var(--muted);
  }

  .bc .chev {
    grid-column: 2;
  }

  .bc a:hover .chev,
  .modes a:hover .chev {
    color: var(--ink);
  }

  /* Amber for sending, blue for receiving, as on every drill's display. */
  .hue {
    display: inline-flex;
    gap: 3px;
    margin-right: var(--s-1);
    vertical-align: 0.1em;
  }

  .hue span {
    width: 8px;
    height: 8px;
    background: var(--rx);
  }

  .hue .tx {
    background: var(--signal);
  }

  .when {
    font-size: var(--size-s);
  }

  @media (max-width: 860px) {
    .home {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--s-2);
    }

    .today,
    .lesson {
      grid-column: 1 / -1;
      gap: var(--s-1);
      padding: var(--s-2);
    }

    .start :global(.btn) {
      width: 100%;
    }

    .now-lesson {
      display: flex;
      align-items: center;
      gap: var(--s-1);
    }

    .now-lesson :global(.btn) {
      min-height: var(--target-min);
      min-width: var(--target-min);
      padding: 0;
    }

    .now-lesson a {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 0.3em;
      min-height: var(--target-min);
      font-weight: var(--weight-strong);
      text-decoration: none;
    }

    .now-lesson a :global(svg) {
      margin-left: auto;
      color: var(--muted);
    }

    .next .name {
      font-size: var(--size-l);
    }

    .next .text {
      margin-top: 0;
      font-size: var(--size-s);
    }

    .steps .next {
      --tick-top: 2px;
    }

    /* The minutes sit in the corner, so the words below use the whole width. */
    .steps a {
      grid-column: 2 / -1;
    }

    .steps .name {
      padding-right: 64px;
    }

    .steps .many .name {
      padding-right: 128px;
    }

    /* A tap on the minutes opens the step under them. */
    .min {
      pointer-events: none;
      position: absolute;
      top: var(--pad);
      right: 0;
    }

    .rounds {
      display: inline;
    }

    .rounds::after {
      content: ', ';
    }

    .index {
      grid-template-columns: minmax(0, 1fr);
    }

    .bc ol {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .bc ol {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
