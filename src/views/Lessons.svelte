<script lang="ts">
  // Every lesson of the course on one screen: what each adds and how well you
  // copy it. Choosing one makes it the lesson the drills use.
  import { onDestroy, onMount, tick } from 'svelte';
  import { engine } from '../lib/audio/engine';
  import Icon from '../ui/Icon.svelte';
  import { decodePart } from '../lib/util/path';
  import { go, href, route } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
  import { getItems } from '../lib/state/db';
  import { CLASSES, type ClassId } from '../lib/train/classes';
  import { advanceThreshold, currentLevel, laterStage, playCw, receiveSpeeds, trackLevels } from '../lib/train/session';
  import { TRACK_NAMES, type Level } from '../lib/train/courses';
  import { windowStats, type ItemStat } from '../lib/train/srs';
  import { displayToken, isProsign, signName, tokenize } from '../lib/morse/code';
  import { nameOf } from '../lib/train/compare';

  let rx = $state<Map<string, ItemStat>>(new Map());
  onMount(async () => {
    rx = await getItems('rx:').catch(() => new Map<string, ItemStat>());
    // Your lesson is often far down the list: bring it into view, with the ones around it.
    await tick();
    // Opened from a character on Progress: the lesson that adds it, ready to choose.
    const asked = levels.findIndex((l) => l.id === decodePart(route.path[2] ?? ''));
    if (asked >= 0) {
      const it = document.querySelector<HTMLElement>(`.lessons [data-lesson="${asked}"]`);
      it?.scrollIntoView({ block: 'center' });
      return it?.focus({ preventScroll: true });
    }
    const mine = document.querySelector<HTMLElement>('.lessons [aria-current="true"]');
    // A lesson that already shows at the bottom of the screen stays there: the title would scroll away for nothing.
    if (mine && mine.getBoundingClientRect().top > window.innerHeight - 80) mine.scrollIntoView({ block: 'center' });
  });

  function toMine() {
    const mine = document.querySelector<HTMLElement>('.lessons [aria-current="true"]');
    mine?.scrollIntoView({ block: 'center' });
    mine?.focus({ preventScroll: true });
  }

  /** Plays a lesson's new characters; the lesson you are on doesn't change. */
  function hear(l: Level) {
    engine.stopAll();
    void playCw([...l.added, ...(l.addedWords ?? [])].join(' '), { charWpm: receiveSpeeds().charWpm, effectiveWpm: Math.min(8, receiveSpeeds().effectiveWpm), plain: true });
  }
  /** Which lesson adds a character: it comes into view with the focus on it, and is not chosen. */
  let wanted = $state('');
  let found = $state('');
  function find(e: SubmitEvent) {
    e.preventDefault();
    const w = wanted.trim().toUpperCase();
    const t = tokenize(w.length > 1 && !w.startsWith('<') ? `<${w}>` : w)[0];
    const n = t ? levels.findIndex((l) => l.added.includes(t)) : -1;
    if (n < 0) {
      found = `No lesson in this course adds ${w}.`;
      return;
    }
    found = `${levels[n].name} adds ${nameOf(t)}.`;
    const it = document.querySelector<HTMLElement>(`.lessons [data-lesson="${n}"]`);
    it?.scrollIntoView({ block: 'center' });
    it?.focus({ preventScroll: true });
  }
  onDestroy(() => engine.stopAll());
  const list = (t: string[]) => (t.length > 1 ? `${t.slice(0, -1).join(', ')} and ${t[t.length - 1]}` : (t[0] ?? ''));

  const levels = $derived(trackLevels());
  const current = $derived(laterStage() ? '' : (levels.find((l) => l.id === settings.level[settings.track]) ?? levels[0]).id);
  /** The LICW stages after the carousel, where every character is known. */
  const stages = $derived(settings.track === 'licw' ? CLASSES.filter((c) => !c.carousel) : []);
  const here = $derived(laterStage()?.id ?? '');
  const at = $derived(here ? levels.length : levels.findIndex((l) => l.id === current) + 1);
  const known = $derived(currentLevel().known.length);
  const total = $derived(new Set(levels.flatMap((l) => l.added)).size);

  function chooseStage(id: ClassId) {
    settings.licwClass = id;
    go('practice');
  }

  const groups = $derived(
    settings.track === 'licw'
      ? [
          { name: 'BC1', items: levels.filter((l) => l.id.startsWith('licw-bc1')) },
          { name: 'BC2', items: levels.filter((l) => l.id.startsWith('licw-bc2')) },
        ]
      : [
          { name: 'Lessons 1 to 10', items: levels.slice(0, 10) },
          { name: 'Lessons 11 to 20', items: levels.slice(10, 20) },
          { name: 'Lessons 21 to 30', items: levels.slice(20, 30) },
          { name: 'Lessons 31 to 39', items: levels.slice(30, 39) },
          { name: 'Lessons 40 to 44: prosigns', items: levels.slice(39) },
        ],
  );

  /** How a lesson's own new characters were copied in the last 30 days, or null before there are answers. */
  function copied(l: Level): { share: number; right: number; n: number } | null {
    const since = Date.now() - 30 * 864e5;
    const w = l.added.map((c) => windowStats(rx.get(`rx:${c}`), since)).filter((x) => x !== null);
    const n = w.reduce((a, x) => a + x.n, 0);
    const right = Math.round(w.reduce((a, x) => a + x.accuracy * x.n, 0));
    return n ? { share: right / n, right, n } : null;
  }

  function choose(l: Level) {
    settings.level[settings.track] = l.id;
    // Past the carousel the stage stands in for the lesson: a carousel lesson brings its own stage back.
    if (settings.track === 'licw') settings.licwClass = l.id.startsWith('licw-bc2') ? 'bc2' : 'bc1';
    go('practice');
  }
</script>

<section class="lessons">
  <div class="top">
    <a class="back" href={href('practice')} aria-label="Back"><Icon name="back" size={18} /></a>
    <div>
      <h1>Choose a lesson</h1>
      <p class="muted small">{TRACK_NAMES[settings.track]}</p>
    </div>
  </div>
  <div class="sum">
    <div class="at">
      <p>{here ? '' : `Lesson ${at} of ${levels.length} · `}<span class="num">{known}</span> of <span class="num">{total}</span> characters</p>
      <button type="button" class="mine" onclick={toMine}>Go to my {here ? 'stage' : 'lesson'}</button>
    </div>
    <div class="track" aria-hidden="true"><span style:width="{(known / total) * 100}%"></span></div>
  </div>
  <p class="muted lead">
    Each lesson includes the characters from earlier lessons. Press Play to hear the new characters without changing
    lessons. {#if rx.size}Each percentage is your accuracy for those characters in the last 30 days.{/if}
  </p>
  <form class="find" onsubmit={find}>
    <label><span class="label">Find a character</span><input class="mono" bind:value={wanted} maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="R" /></label>
    <button type="submit" class="mine" disabled={!wanted.trim()}>Find</button>
    {#if found}<button type="button" class="mine" onclick={() => { wanted = found = ''; toMine(); }}>Clear</button>{/if}
    <p role="status" class="muted">{found}</p>
  </form>
  {#each groups as g (g.name)}
    {#if g.name}<h2>{g.name}</h2>{/if}
    {#if g.name.endsWith('prosigns')}<p class="muted lead">A prosign is 2 letters sent as 1 character, with no gap between them.</p>{/if}
    <ol>
      {#each g.items as l (l.id)}
        {@const n = levels.indexOf(l) + 1}
        {@const c = copied(l)}
        <li>
          <button type="button" data-lesson={n - 1} class:on={l.id === current} class:past={n < at || !!here} class:ahead={!here && n > at} aria-current={l.id === current ? 'true' : undefined} onclick={() => choose(l)}>
            <span class="name">{l.name}</span>
            <span class="chars mono" class:tight={[...l.added, ...(l.addedWords ?? [])].map(displayToken).join(' ').length > 5}
              >{#each l.added as t, i (t)}{#if i}{' '}{/if}<span class:prosign={isProsign(t)}>{displayToken(t)}</span>{/each}{#if l.addedWords}{` ${l.addedWords.join(' ')}`}{/if}</span
            >
            {#if settings.track === 'koch' && l.added.length && l.added.every(isProsign)}<span class="sign muted">{l.added.map(signName).join(', ')}</span>{/if}
            {#if c !== null}
              <span class="pc num" class:good={c.share >= advanceThreshold()}><span class="visually-hidden">, copied </span>{Math.round(c.share * 100)}%</span>
            {/if}
            {#if c !== null || n <= at || here}<span class="note"><span class="visually-hidden">, </span>{#if l.id === current}<span class="visually-hidden">Current lesson, </span>{/if}{c ? `${c.right} of ${c.n} right` : l.id === current ? '' : 'No answers yet'}{#if l.id === current && !c}<span aria-hidden="true">Current lesson</span><span class="visually-hidden">no answers yet</span>{/if}</span>{/if}
            {#if c}<span class="meter" class:good={c.share >= advanceThreshold()} aria-hidden="true"><span style:width="{c.share * 100}%"></span></span>{/if}
          </button>
          <button type="button" class="hear" aria-label="Hear {list([...l.added.map(displayToken), ...(l.addedWords ?? [])])}" onclick={() => hear(l)}><Icon name="play" size={18} /></button>
        </li>
      {/each}
    </ol>
  {/each}
  {#if stages.length}
    <h2>After the carousel</h2>
    <p class="muted lead">These stages use all {total} characters. Picking one changes the exercises on Practice, and BC3 to ADV 3 also set the speeds.</p>
    <ol class="stages">
      {#each stages as c (c.id)}
        <li>
          <button type="button" class:on={c.id === here} aria-current={c.id === here ? 'true' : undefined} onclick={() => chooseStage(c.id)}>
            <strong>{c.name}{#if c.id === here}<span class="here">, your stage</span>{/if}</strong>
            <span class="muted small">{c.band}</span>
          </button>
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  button {
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-content: start;
    gap: var(--s-half) var(--s-1);
    padding: var(--s-1) var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    text-align: left;
  }

  button:hover {
    border-color: var(--muted);
  }

  .lessons {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .top {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }

  .back {
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--target);
    min-height: var(--target);
    margin-left: calc(-1 * var(--s-2));
  }

  .find {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: var(--s-1);
  }

  .find label {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .find input {
    width: 8rem;
    min-height: var(--target);
    padding: 0 var(--s-1);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--size-field);
    text-transform: uppercase;
  }

  .find button {
    width: auto;
    margin-left: 0;
    min-height: var(--target);
    height: auto;
  }

  .find p {
    align-self: center;
  }

  .at {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }

  .sum {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .track {
    height: 8px;
    background: var(--line);
  }

  .track span {
    display: block;
    height: 100%;
    background: var(--ok);
  }

  .meter {
    grid-column: 1 / -1;
    height: 3px;
    background: var(--line);
  }

  .meter span {
    display: block;
    height: 100%;
    background: var(--muted);
  }

  .meter.good span {
    background: var(--ok);
  }

  h2 {
    margin-top: var(--s-2);
    font-size: var(--size-l);
  }

  li {
    display: flex;
    min-width: 0;
  }

  /* Its own button beside the lesson: it plays the characters and changes nothing. */
  .hear {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--target-min);
    min-height: var(--target-min);
    padding: 0;
    border-left: 0;
    border-radius: 0 var(--radius) var(--radius) 0;
    color: var(--muted);
  }

  li > button:first-child:not(:last-child) {
    border-radius: var(--radius) 0 0 var(--radius);
  }

  .mine {
    display: inline-flex;
    align-items: center;
    width: auto;
    height: auto;
    min-height: var(--target-min);
    margin-left: auto;
    padding: 0;
    border: 0;
    background: none;
    text-decoration: underline;
    text-underline-offset: 3px;
    white-space: nowrap;
  }

  .stages {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
  }

  .stages button {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 76px;
  }

  .lead {
    max-width: var(--reading);
  }

  .small {
    font-size: var(--size-s);
  }

  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(164px, 1fr));
    gap: var(--s-1);
  }


  /* Lessons behind you carry a green edge; the ones to come are drawn on the page, not raised from it. */
  .past {
    border-left: 3px solid var(--ok);
    padding-left: 14px;
  }

  .ahead {
    background: transparent;
  }

  .ahead .chars {
    color: var(--muted);
    font-weight: var(--weight-regular);
  }

  .on {
    border: 2px solid var(--ink);
    background: var(--surface-2);
  }

  .name,
  .pc {
    font-size: var(--size-s);
    color: var(--muted);
    white-space: nowrap;
  }

  .note {
    grid-column: 1 / -1;
    font-size: var(--size-s);
    line-height: 1.3;
    color: var(--muted);
  }

  .sign {
    grid-column: 1 / -1;
    font-size: var(--size-s);
    line-height: 1.3;
  }

  .chars.tight {
    font-size: var(--size-m);
    line-height: 1.87;
    white-space: nowrap;
  }

  .on .note,
  .on .name {
    color: var(--ink);
  }

  .pc.good {
    color: var(--ok);
  }

  .chars {
    grid-column: 1;
    grid-row: 2;
    font-weight: var(--weight-strong);
    font-size: var(--size-l);
    line-height: 1.4;
  }
</style>
