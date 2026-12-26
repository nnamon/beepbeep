<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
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
    back?: string;
    side?: Snippet;
    /** The side holds settings to look at before Start: on a phone it comes before the buttons. */
    sideFirst?: boolean;
    children: Snippet;
    footer?: Snippet;
  } = $props();

  $effect(() => (running ? drillFocus() : undefined));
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

<section class="drill" class:wide={!!side} class:review>
  <div class="top">
    <a class="back" href={href(back)} aria-label="Back"><Icon name="back" size={18} /></a>
    <div class="titles">
      <h1>{title}</h1>
      {#if eyebrow}<p class="eyebrow">{eyebrow}</p>{/if}
    </div>
    {#if count}<span class="count num">{count}</span>{/if}
  </div>
  {#if answers}<RoundBar {answers} {total} />
  {:else if progress !== null}<div class="progress" aria-hidden="true"><span style:width="{Math.min(1, progress) * 100}%"></span></div>{/if}
  <div class="body" class:has-side={!!side}>
    <div class="main">{@render children()}</div>
    {#if side}<aside class="side" class:first={sideFirst}>{@render side()}</aside>{/if}
  </div>
  {#if footer}<div class="footer">{@render footer()}</div>{/if}
</section>

<style>
  .drill {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    max-width: 760px;
    margin: 0 auto;
  }

  .drill.wide {
    max-width: 1040px;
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

    .review .footer {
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

    .drill:has(.main > :global(.kb)) .main {
      display: contents;
    }

    .drill:has(.main > :global(.kb)) .main > :global(*) {
      order: 1;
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
