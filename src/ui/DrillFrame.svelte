<script module lang="ts">
  import { MediaQuery } from 'svelte/reactivity';

  /** A phone held upright: the answer keys are at the bottom, so what ends a round sits at the top, away from the thumbs. */
  export const upright = new MediaQuery('(max-width: 760px) and (min-height: 501px)');
  /** Room for something beside the drill. */
  const roomy = new MediaQuery('(min-width: 861px)');
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  import Heard from './Heard.svelte';
  import RoundBar, { type Answered } from './RoundBar.svelte';
  import { drillFocus } from '../lib/state/focus.svelte';
  import { go, href } from '../lib/state/router.svelte';

  let {
    title,
    eyebrow = '',
    count = '',
    progress = null,
    answers,
    total = 0,
    running = false,
    review = false,
    flow = false,
    dock = false,
    setup = false,
    chars,
    waiting,
    leave,
    back = 'practice',
    side,
    sideFirst = false,
    children,
    footer,
  }: {
    title: string;
    eyebrow?: string;
    count?: string;
    /** How far through the round, 0 to 1: a thin bar under the title. */
    progress?: number | null;
    /** Or, for a round of prompts that are right or wrong, how each one went, out of `total`. */
    answers?: Answered[];
    total?: number;
    /** Something is playing or being answered: on a phone it gets the whole screen. */
    running?: boolean;
    /** The answer is showing: on a phone the buttons take the place of the answer keys, Next at the bottom under the thumbs. */
    review?: boolean;
    /** The answer can be longer than the screen: the buttons follow it, and never cover it. */
    flow?: boolean;
    /** The answers are large pads: on an upright phone they stay just above the buttons, in one place all through the round. */
    dock?: boolean;
    /** Not started yet. Where there is room, the choices and Start share one panel. */
    setup?: boolean;
    /** The characters the drill can play: before it starts, where there is room, each one can be heard. */
    chars?: readonly string[];
    /** The next prompt is playing or waiting for its answer. Without it: whenever a round runs and no answer is showing. */
    waiting?: boolean;
    /** What ends the round early. On an upright phone it shows at the top; elsewhere the drill puts it in its footer. */
    leave?: { label: string; onclick: () => void };
    back?: string;
    side?: Snippet;
    /** The side holds settings to look at before Start: on a phone it comes before the buttons. */
    sideFirst?: boolean;
    children: Snippet;
    footer?: Snippet;
  } = $props();

  $effect(() => (running ? drillFocus() : undefined));

  const panel = $derived(setup && roomy.current);
</script>

<!-- Esc leaves the drill (which ends it), unless the drill used Esc itself, e.g. to stop and show results. -->
<svelte:window
  onkeydown={(e) => {
    if (e.key !== 'Escape') return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    setTimeout(() => {
      if (!e.defaultPrevented) go(...back.split('/'));
    }, 0);
  }}
/>

<section class="drill" class:setup class:wide={!!side} class:review class:flow class:dock>
  <div class="top">
    <a class="back" href={href(back)} aria-label="Back"><Icon name="back" size={18} /></a>
    <div class="titles">
      <h1>{title}</h1>
      <!-- On an upright phone the count stays here all through the round, so nothing moves when Finish now appears. -->
      {#if (count && upright.current) || eyebrow}
        <p class="eyebrow">{#if count && upright.current}<span class="count num">{count}</span>{#if eyebrow}{' · '}{/if}{/if}{eyebrow}</p>
      {/if}
    </div>
    {#if upright.current}{#if leave}<button type="button" class="leave" onclick={leave.onclick}>{leave.label}</button>{/if}
    {:else if count}<span class="count num">{count}</span>{/if}
  </div>
  {#if answers}<RoundBar {answers} {total} waiting={waiting ?? (running && !review)} />
  {:else if progress !== null}<div class="progress" aria-hidden="true"><span style:width="{Math.min(1, progress) * 100}%"></span></div>{/if}
  <div class="body" class:has-side={!!side}>
    <div class="main" class:panel>
      {@render children()}
      {#if footer && panel}<div class="footer">{@render footer()}</div>{/if}
      {#if panel && chars?.length}<Heard {chars} />{/if}
    </div>
    {#if side}<aside class="side" class:first={sideFirst}>{@render side()}</aside>{/if}
  </div>
  {#if footer && !panel}<div class="footer">{@render footer()}</div>{/if}
</section>

<style>
  .drill {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    width: 100%;
    max-width: 760px;
    margin: 0 auto;
  }

  .drill.wide {
    max-width: 1080px;
  }

  @media (min-width: 861px) and (min-height: 700px) {
    .drill {
      padding-top: clamp(0px, 8dvh, calc(var(--s-8) + var(--s-4)));
    }

    .drill:not(.wide) {
      max-width: 760px;
    }
  }

  .progress {
    height: 3px;
    margin-top: calc(-1 * var(--s-1));
    background: var(--line);
  }

  .progress span {
    display: block;
    height: 100%;
    background: var(--ok);
    transition: width var(--transition);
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

  .back:hover {
    color: var(--ink);
  }

  .titles {
    flex: 1;
    min-width: 0;
  }

  .titles h1 {
    line-height: 1.15;
  }

  .eyebrow {
    margin-top: 2px;
    font-size: var(--size-s);
    color: var(--muted);
  }

  .count {
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
    white-space: nowrap;
  }

  .eyebrow .count {
    color: var(--ink);
    font-size: var(--size-m);
  }

  .leave {
    flex: none;
    min-height: var(--target);
    padding: 0 var(--s-1);
    border: 0;
    background: none;
    color: var(--muted);
    text-decoration: underline;
  }

  .body {
    display: grid;
    gap: var(--s-4);
  }

  .body.has-side {
    grid-template-columns: minmax(0, 1fr) 288px;
  }

  .side {
    border-left: var(--hairline) solid var(--line);
    padding-left: var(--s-3);
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }

  .main {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    min-width: 0;
  }

  /* The choices and Start in one panel, and the speeds in another beside it. */
  .panel,
  .has-side:has(> .panel) .side.first {
    padding: var(--s-4);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .has-side:has(> .panel) .side.first {
    padding: var(--s-3);
  }

  .panel > .footer {
    margin-top: auto;
  }

  .footer {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
    align-items: center;
  }

  @media (max-width: 860px) {
    .body.has-side {
      grid-template-columns: minmax(0, 1fr);
    }

    .side {
      border-left: 0;
      padding-left: 0;
      border-top: var(--hairline) solid var(--line);
      padding-top: var(--s-2);
    }

    .side.first {
      padding-top: 0;
      border-top: 0;
    }

    /* The answers so far: only where there is room beside the drill. */
    .side:has(> :global(.log)) {
      display: none;
    }
  }

  @media (max-width: 600px) {
    .titles h1 {
      font-size: var(--size-l);
    }

    .drill {
      gap: var(--s-2);
    }

    .footer :global(.btn) {
      flex: 1 1 auto;
    }
  }

  /*
   * A phone held upright: the drill, then its buttons, then anything at the side. The answer keys
   * come last, at the bottom of the screen where the thumbs are, with Replay and Stop just above.
   */
  @media (max-width: 760px) and (min-height: 501px) {
    .body {
      display: contents;
    }

    .main {
      order: 1;
    }

    .footer {
      order: 2;
    }

    .side {
      order: 3;
    }

    .side.first {
      order: 1;
    }

    .drill:has(.main > :global(.kb)),
    .drill.review {
      flex: 1;
      width: 100%;
    }

    .eyebrow {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .review:not(.flow) .footer {
      position: sticky;
      bottom: calc(var(--tabbar) + var(--s-1));
      z-index: 5;
      margin-top: auto;
      padding-top: var(--s-1);
      background: var(--bg);
    }

    .review .footer :global(.btn.primary) {
      order: 1;
      flex: 1 1 100%;
    }

    /* Before the start, however long the choices are, the button to begin is in reach. */
    .setup .footer {
      position: sticky;
      bottom: var(--tabbar);
      z-index: 4;
      margin: 0 calc(-1 * var(--s-2));
      padding: var(--s-1) var(--s-2);
      border-top: var(--hairline) solid var(--line);
      background: var(--bg);
    }

    /* With the touch key out, above its pad. */
    :global(.shell.keying) .setup .footer {
      bottom: calc(120px + var(--s-3) + var(--safe-bottom));
    }

    .dock {
      flex: 1;
    }

    .dock .main {
      flex: 1;
      justify-content: flex-end;
    }

    /* The pads take the height, and are the same size before and after a miss. */
    .dock .main > :global(.pads) {
      flex: 0 1 60dvh;
    }

    /* One row of buttons before and after a miss, so the pads don't move. */
    .dock.review .footer :global(.btn.primary) {
      flex: 1 1 40%;
    }

    /* Four buttons: two rows of two, so they cover less of the result. */
    .review .footer:has(> :global(.btn:nth-child(4))) :global(.btn) {
      flex: 1 1 40%;
    }

    .drill:has(.main > :global(.kb)) .main {
      display: contents;
    }

    .drill:has(.main > :global(.kb)) .main > :global(*) {
      order: 1;
    }

    /* What you hear or type takes the height between the title and the keys, so nothing moves when the answer shows. */
    .drill:has(.main > :global(.kb)) .main > :global(.grow),
    .review:not(.flow) .main {
      flex: 1;
    }

    .main > :global(.grow) {
      display: flex;
      flex: 1;
      flex-direction: column;
    }

    .main > :global(.grow > .display) {
      flex: 1;
    }

    .drill:has(.main > :global(.kb)) .main > :global(.kb) {
      order: 4;
      position: sticky;
      bottom: calc(var(--tabbar) + var(--s-1));
      z-index: 5;
      margin-top: auto;
      background: var(--bg);
    }
  }

  /*
   * A phone on its side: too short for the answer keys under the drill, so they go beside it.
   * The title, the drill and its buttons fill the left column; the keys fill the right.
   */
  @media (orientation: landscape) and (max-height: 500px) {
    .drill {
      gap: var(--s-2);
      max-width: none;
    }

    .titles h1 {
      font-size: var(--size-l);
    }

    /* Rows sized by the left column; the last row takes whatever height the keys need beyond it. */
    .drill:has(.main > :global(.kb)) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-rows: repeat(7, auto) 1fr;
      gap: 0 var(--s-4);
      align-items: start;
    }

    .drill:has(.main > :global(.kb)) :is(.body, .main) {
      display: contents;
    }

    /* Spaced with margins, so rows the drill does not use add no height. */
    .drill:has(.main > :global(.kb)) > *,
    .drill:has(.main > :global(.kb)) .main > :global(*) {
      grid-column: 1;
      margin-bottom: var(--s-2);
    }

    .drill:has(.main > :global(.kb)) .main > :global(.kb) {
      grid-column: 2;
      grid-row: 1 / -1;
      margin: 0;
    }
  }
</style>
