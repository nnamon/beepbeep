<script lang="ts">
  import { route, href } from '../lib/state/router.svelte';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { CAROUSEL_GROUPS, TRACK_NAMES, type TrackId } from '../lib/train/courses';
  import { CLASSES, EXERCISE_GROUPS, classById, groupOf, type ClassId } from '../lib/train/classes';
  import Select from '../ui/Select.svelte';
  import Exercise from './drills/Exercise.svelte';
  import { currentLevel, laterStage, receiveSpeeds, trackLevels } from '../lib/train/session';
  import type { Step } from '../lib/train/today';
  import { doneBySession, isDone, licwStage, nextStep, practised, setRunning, steps, toggle } from '../lib/state/today.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Button from '../ui/Button.svelte';
  import CharTiles from '../ui/CharTiles.svelte';
  import StartHere from '../ui/StartHere.svelte';
  import Lessons from './Lessons.svelte';
  import PairDrill from './drills/PairDrill.svelte';
  import Value from '../ui/Value.svelte';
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
  const welcome = $derived(!settings.guideSeen && practised() !== null);

  function setTrack(t: TrackId) {
    settings.track = t;
  }

  function step(d: number) {
    const next = levels[Math.max(0, Math.min(levels.length - 1, idx + d))];
    settings.level[settings.track] = next.id;
  }

  const MODES = $derived([
    { group: 'Send', items: [
      { id: 'live', name: 'Live decoder', text: 'Decodes your sending as you key.' },
      { id: 'send', name: 'Send drill', text: 'Send the text shown and see what was received.' },
    ] },
    { group: 'Send and copy', items: [
      { id: 'hear-send', name: 'Hear it, send it', text: 'Copy a character or word, then send it.' },
      { id: 'qso-learn', name: 'Learn QSOs', text: 'Guided lessons take you through each part of a QSO, a contact with another station. Repeat each step until you get it right.', href: href('qso', 'learn') },
      { id: 'qso', name: 'QSO simulator', text: 'Make whole contacts with a simulated station: a chat, a contest, a park activation and more.', href: href('qso') },
    ] },
    { group: 'Copy', items: [
      { id: 'copy', name: 'Copy drill', text: "Type groups or words made from your lesson's characters." },
      { id: 'pair', name: 'Tell two apart', text: 'Hear two characters in random order and press the one you heard.' },
      { id: 'familiarity', name: 'Spot the new character', text: 'Tap each time the new character plays.' },
      { id: 'ttr', name: 'Time to recognise (TTR)', text: 'Type each character before a voice names it.' },
      { id: 'ifr', name: 'Sound surfing', text: 'Copy a continuous stream without stopping.' },
      { id: 'head-copy', name: 'Head copy', text: 'Listen without writing, then answer questions.' },
      { id: 'sprint', name: 'Callsign and word sprint', text: 'Copy callsigns or words as the speed rises.' },
      { id: 'comfort', name: 'Comfort session', text: `Copy at ${settings.comfortWpm} wpm, a speed you copy easily.`, href: href('practice', 'copy', 'comfort') },
      { id: 'stretch', name: 'Stretch session', text: `Copy at ${settings.stretchWpm} wpm, a speed that pushes you.`, href: href('practice', 'copy', 'stretch') },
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
  <CopyDrill />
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

      {#if settings.track === 'licw' && !settings.licwAsked}
        <div class="ask" role="group" aria-labelledby="ask-h">
          <h2 id="ask-h">LICW strict mode</h2>
          <p class="muted">
            It follows LICW's method closely: no rhythm bars or character reference, your sending is shown only when you
            finish, receive drills show the answers at the end, and BC lessons use the straight key. You can change this in
            Settings.
          </p>
          <div class="ask-actions">
            <Button kind="primary" onclick={() => { settings.licwStrict = true; settings.licwAsked = true; }}>Turn on</Button>
            <Button onclick={() => { settings.licwStrict = false; settings.licwAsked = true; }}>Not now</Button>
          </div>
        </div>
      {/if}

    </section>

    {#if welcome}<div class="wide"><StartHere /></div>{/if}

    <section class="lesson" aria-labelledby="lesson-h">
      <div class="lesson-head">
        <h2 id="lesson-h">{later ? 'LICW syllabus' : TRACK_NAMES[settings.track]}</h2>
        <div class="links">
          {#if !later}<a href={href('practice', 'lessons')}>All lessons</a>{/if}
          {#if !strict()}<a href={href('reference')}>Character reference</a>{/if}
        </div>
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
          <span class="label">New in this lesson. Press one to hear it.</span>
          <CharTiles tokens={level.added} />
        </div>
      {/if}
      <dl class="facts">
        <div><dt>Characters known</dt><dd class="num">{level.known.length}</dd></div>
        <div>
          <dt>Receive speed</dt>
          <dd>
            <Value value={speeds.charWpm} unit="wpm" />
            {#if speeds.charWpm !== speeds.effectiveWpm}<span class="muted small">characters, {speeds.effectiveWpm} wpm overall</span>{/if}
          </dd>
        </div>
      </dl>
    </section>

    <section class="today" aria-labelledby="today-h">
      <div class="today-head">
        <h2 id="today-h">Today</h2>
        <span class="muted">{doneCount} of {required.length} done · about {required.reduce((a, x) => a + x.minutes, 0)} min</span>
      </div>
      <div class="go">
        {#if next}
          <Button kind="primary" href={href(...next.to)} onclick={begin}>{doneCount ? 'Continue' : 'Start'}</Button>
          <span class="muted">{doneCount ? 'Next is' : 'First is'} {next.title}, about {next.minutes} min.</span>
        {:else}
          <p>You have done every step for today. The list starts again tomorrow.</p>
        {/if}
      </div>
      {#snippet stepList(list: Step[])}
        <ol class="steps">
          {#each list as s (s.id)}
            <li class:done={isDone(s)} class:next={s.id === next?.id}>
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
                <span class="text muted">{s.why}</span>
              </a>
              <span class="min muted num">{s.minutes} min</span>
            </li>
          {/each}
        </ol>
      {/snippet}
      {@render stepList(required)}
      {#if extras.length}
        <h3 class="ex-group">If you have time</h3>
        {@render stepList(extras)}
      {/if}
    </section>

    {#if settings.track === 'licw'}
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
          {#if cls.carousel && settings.licwEnrolled}<li>Set the lesson you joined at here. Then use the Previous lesson and Next lesson buttons at the top to match the lesson your class is on.</li>{/if}
          {#each cls.routine as r (r)}<li>{r}</li>{/each}
        </ul>
        {#each exerciseGroups as { g, items } (g)}
          <h3 class="ex-group">{g}</h3>
          <ol>
            {#each items as e (e.id)}
              <li>
                <a href={e.drill ? href('practice', ...e.drill) : href('practice', 'class', cls.id, e.id)}>
                  <span class="name">{e.name}</span>
                  <span class="text muted">{e.summary}</span>
                </a>
              </li>
            {/each}
          </ol>
        {/each}
      </section>
    {/if}

    <h2 class="wide all">All drills</h2>
    {#each [MODES.slice(0, 2), MODES.slice(2)] as col, ci (ci)}
      <div class="col">
    {#each col as g (g.group)}
      <section class="modes" aria-labelledby="g-{g.group}">
        <h3 id="g-{g.group}">{g.group}</h3>
        <ul>
          {#each g.items as m (m.id)}
            <li>
              <a href={m.href ?? href('practice', m.id)}>
                <span class="name">{m.name}</span>
                <span class="text muted">{m.text}</span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
      </div>
    {/each}
  </div>
{/if}

<style>
  .home {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: var(--s-4) var(--s-5);
    align-items: start;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .all {
    padding-top: var(--s-3);
    border-top: var(--hairline) solid var(--line);
    font-size: var(--size-l);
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

  .lesson {
    grid-column: span 4;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .lesson-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 var(--s-2);
  }

  .lesson h2 {
    color: var(--muted);
    font-size: var(--size-s);
  }

  .stage {
    font-size: var(--size-l);
  }

  .new {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .facts {
    margin: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .facts div {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 var(--s-2);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .facts dt {
    color: var(--muted);
  }

  .facts dd {
    margin: 0;
    text-align: right;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s-2);
  }

  .links a {
    display: inline-flex;
    align-items: center;
    min-height: var(--target-min);
    color: var(--muted);
    font-size: var(--size-s);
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
    min-width: 9ch;
    text-align: center;
    font-size: var(--size-l);
  }

  .today {
    grid-column: span 8;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .today-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--s-1) var(--s-3);
  }

  .go {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
    padding: var(--s-1) 0 var(--s-2);
  }

  .go :global(.btn) {
    min-width: 128px;
  }

  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .next .tick {
    border-color: var(--signal);
  }

  .steps li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .tick {
    position: relative;
    width: 28px;
    height: 28px;
    border: 1.5px solid var(--muted);
    border-radius: 50%;
    background: none;
    color: var(--signal-ink);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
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

  .done .tick {
    background: var(--signal);
    border-color: var(--signal);
  }

  .steps a {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: var(--target-min);
    text-decoration: none;
    min-width: 0;
  }

  .steps a:hover .name {
    text-decoration: underline;
    text-decoration-color: var(--signal);
    text-underline-offset: 3px;
  }

  .done .name {
    color: var(--muted);
  }

  .min {
    font-size: var(--size-s);
  }

  .small {
    font-size: var(--size-s);
    max-width: var(--reading);
  }

  .bc {
    grid-column: 1 / -1;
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
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0 var(--s-3);
    border-top: var(--hairline) solid var(--line);
  }

  .bc a {
    display: flex;
    flex-direction: column;
    padding: var(--s-2) 0;
    border-bottom: var(--hairline) solid var(--line);
    text-decoration: none;
  }

  .bc a:hover .name {
    text-decoration: underline;
    text-decoration-color: var(--signal);
    text-underline-offset: 3px;
  }

  .col {
    grid-column: span 6;
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
  }

  .modes ul {
    list-style: none;
    margin: var(--s-1) 0 0;
    padding: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .modes li a {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: var(--target);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
    text-decoration: none;
  }

  .modes li a:hover .name {
    text-decoration: underline;
    text-decoration-color: var(--signal);
    text-underline-offset: 3px;
  }

  .name {
    font-weight: var(--weight-strong);
  }

  .text {
    font-size: var(--size-s);
  }

  @media (max-width: 860px) {
    .home {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--s-3);
    }

    .lesson {
      gap: var(--s-1);
    }

    .facts,
    .facts div {
      padding: 0;
      border: 0;
      font-size: var(--size-s);
    }

    .lesson,
    .today,
    .col {
      grid-column: 1 / -1;
    }

    .bc ol {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
