<script lang="ts">
  // Every lesson of the course on one screen: what each adds and how well you
  // copy it. Choosing one makes it the lesson the drills use.
  import { onMount } from 'svelte';
  import Icon from '../ui/Icon.svelte';
  import { go, href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
  import { getItems } from '../lib/state/db';
  import { advanceThreshold, trackLevels } from '../lib/train/session';
  import { TRACK_NAMES, type Level } from '../lib/train/courses';
  import { windowStats, type ItemStat } from '../lib/train/srs';
  import { displayToken, isProsign } from '../lib/morse/code';

  let rx = $state<Map<string, ItemStat>>(new Map());
  onMount(async () => {
    rx = await getItems('rx:').catch(() => new Map<string, ItemStat>());
  });

  const levels = $derived(trackLevels());
  const current = $derived((levels.find((l) => l.id === settings.level[settings.track]) ?? levels[0]).id);
  const groups = $derived(
    settings.track === 'licw'
      ? [
          { name: 'BC1', items: levels.filter((l) => l.id.startsWith('licw-bc1')) },
          { name: 'BC2', items: levels.filter((l) => l.id.startsWith('licw-bc2')) },
        ]
      : [{ name: '', items: levels }],
  );

  /** Share of a lesson's own new characters copied right in the last 30 days, or null before there are answers. */
  function copied(l: Level): number | null {
    const since = Date.now() - 30 * 864e5;
    const w = l.added.map((c) => windowStats(rx.get(`rx:${c}`), since)).filter((x) => x !== null);
    const n = w.reduce((a, x) => a + x.n, 0);
    return n ? w.reduce((a, x) => a + x.accuracy * x.n, 0) / n : null;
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
  <p class="muted lead">
    The drills use the characters of the lesson you choose and of every lesson before it. The percentage is how often you
    copied the lesson's new characters right in the last 30 days.
  </p>
  {#each groups as g (g.name)}
    {#if g.name}<h2>{g.name}</h2>{/if}
    <ol>
      {#each g.items as l (l.id)}
        {@const c = copied(l)}
        <li>
          <button type="button" class:on={l.id === current} aria-current={l.id === current ? 'true' : undefined} onclick={() => choose(l)}>
            <span class="name">{l.name}{#if l.id === current}<span class="here">, your lesson</span>{/if}</span>
            <span class="chars mono"
              >{#each l.added as t, i (t)}{#if i}{' '}{/if}<span class:prosign={isProsign(t)}>{displayToken(t)}</span>{/each}{#if l.addedWords}{` ${l.addedWords.join(' ')}`}{/if}</span
            >
            <span class="pc num" class:good={c !== null && c >= advanceThreshold()}>{c === null ? 'no data yet' : `${Math.round(c * 100)}%`}</span>
          </button>
        </li>
      {/each}
    </ol>
  {/each}
</section>

<style>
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
    grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
    gap: var(--s-1);
  }

  button {
    width: 100%;
    height: 100%;
    display: grid;
    gap: var(--s-half);
    padding: var(--s-1) var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: transparent;
    text-align: left;
  }

  button:hover {
    border-color: var(--muted);
  }

  .on {
    border-color: var(--signal);
    background: var(--signal-soft);
  }

  .name,
  .pc {
    font-size: var(--size-s);
    color: var(--muted);
  }

  .on .name,
  .on .pc,
  .good {
    color: var(--ink);
  }

  .chars {
    font-size: var(--size-l);
    line-height: 1.4;
  }
</style>
