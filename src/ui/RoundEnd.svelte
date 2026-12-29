<script lang="ts">
  // The end of a round, the same in every drill: the result, the mistake worth
  // knowing about, then one thing to press. The answers and the other choices
  // are below, folded away.
  import { untrack, type Snippet } from 'svelte';
  import Button from './Button.svelte';
  import Readout from './Readout.svelte';
  import { correction } from '../lib/train/correction';
  import { firstMove } from '../lib/train/roundend';
  import { currentLevel } from '../lib/train/session';
  import { href, route } from '../lib/state/router.svelte';
  import { detour, ending, wayBack, isDone, nextStep, roundsOf, stepAfter, stepAt } from '../lib/state/today.svelte';
  import { forControl } from '../lib/util/keys';

  interface Way {
    label: string;
    onclick?: () => void;
    href?: string;
  }

  let {
    items = [],
    rows = [],
    partial = false,
    lesson: lessonWay = null,
    again: againWay,
    more = [],
    notes,
    review,
    reviewLabel = 'Review answers',
    missed = false,
  }: {
    items?: { label: string; value: string | number; unit?: string; tone?: '' | 'ok' }[];
    /** Each prompt and its answer: the mistake to practise comes from these. */
    rows?: readonly { want: string; got: string }[];
    /** Ended before the last prompt. */
    partial?: boolean;
    /** The next lesson, or whatever follows this drill. */
    lesson?: Way | null;
    again: { label: string; onclick: () => void };
    more?: Way[];
    notes?: Snippet;
    review?: Snippet;
    reviewLabel?: string;
    /** Something was missed: the answers are open from the start. */
    missed?: boolean;
  } = $props();

  // One object each, so they can be told apart below.
  const again = $derived<Way>(againWay);
  const lesson = $derived<Way | null>(lessonWay);

  // The line above the drill leaves the buttons to this one.
  $effect(() => {
    untrack(() => ending.n++);
    return () => untrack(() => void ending.n--);
  });

  const back = $derived<Way | null>(wayBack());

  const fix = $derived(correction(rows, currentLevel().known));
  const step = $derived(stepAt(route.path));
  const next = $derived(nextStep());
  const move = $derived(firstMove({ step: step && { done: isDone(step), rounds: step.rounds }, next: !!next, back: !!back, lesson: !!lesson, slips: fix?.times ?? 0, partial }));

  const fixWay = $derived<Way | null>(
    // Already on that drill: its link would lead nowhere.
    fix && href(...fix.to) !== href(...route.path) ? { label: fix.action, href: href(...fix.to), onclick: () => leaveFor(href(...fix.to)) } : null,
  );
  /** The drill for the mistake starts at once, and its result leads back here. From one such drill to another, back to the first. */
  function leaveFor(to: string) {
    const name = route.path[0] === 'pocket' ? 'Pocket' : (document.querySelector('main h1')?.textContent?.trim() ?? 'Practice');
    Object.assign(detour, { to, start: true, back: back ?? { label: `Back to ${name}`, href: href(...route.path) } });
  }
  /** Today's round is the step's own drill, also when this one played only a few characters. */
  const todayRound = $derived<Way | null>(
    step && { label: `Start round ${Math.min(step.rounds, roundsOf(step) + 1)} of ${step.rounds}`, ...(href(...step.to) === href(...route.path) ? { onclick: again.onclick } : { href: href(...step.to) }) },
  );
  const first = $derived.by((): Way => {
    if (move === 'todayRound') return todayRound!;
    if (move === 'todayNext') return { label: `Next: ${next!.title}`, href: href(...next!.to) };
    if (move === 'home') return { label: 'Back to Practice', href: href('practice') };
    if (move === 'back') return back!;
    if (move === 'lesson') return lesson!;
    if (move === 'fix' && fixWay) return fixWay;
    if (move === 'full') return { label: 'Start a full round', onclick: again.onclick };
    return again;
  });
  /** The first button plays this drill again. */
  const repeats = $derived(first.onclick === again.onclick);
  const second = $derived<Way | null>(lesson && first !== lesson ? lesson : !repeats ? again : (back ?? fixWay));
  const rest = $derived.by(() => {
    const out: Way[] = [];
    if (back && first !== back && second !== back) out.push(back);
    if (fixWay && first !== fixWay && second !== fixWay) out.push(fixWay);
    if (!repeats && second !== again) out.push(again);
    out.push(...more);
    const skip = move === 'todayRound' && step && roundsOf(step) ? stepAfter(step) : null;
    if (skip) out.push({ label: `Go on to ${skip.title}`, href: href(...skip.to) });
    return out;
  });

  let go: HTMLElement;
  const shownAt = performance.now();
</script>

<svelte:window
  onkeydown={(e) => {
    // The press that gave the last answer is not also this one.
    if (e.key !== 'Enter' || e.defaultPrevented || e.repeat || forControl(e) || performance.now() - shownAt < 250) return;
    e.preventDefault();
    go.querySelector<HTMLElement>('.btn.primary')?.click();
  }}
/>

{#snippet way(w: Way, kind: 'primary' | 'secondary')}
  {#if w.href}<Button {kind} href={w.href} onclick={w.onclick} hint={kind === 'primary' ? 'Enter' : ''}>{w.label}</Button>
  {:else}<Button {kind} onclick={() => w.onclick?.()} hint={kind === 'primary' ? 'Enter' : ''}>{w.label}</Button>{/if}
{/snippet}

<div class="end">
  {#if items.length}<Readout big {items} />{/if}
  {#if fix}<p class="slip">{fix.text}</p>{/if}
  {#if notes}<div class="notes">{@render notes()}</div>{/if}
  <div class="go" bind:this={go}>
    {@render way(first, 'primary')}
    {#if second}{@render way(second, 'secondary')}{/if}
    {#if rest.length === 1}{@render way(rest[0], 'secondary')}{/if}
  </div>
  {#if review}
    <details open={missed}>
      <summary>{reviewLabel}</summary>
      <div class="in">{@render review()}</div>
    </details>
  {/if}
  {#if rest.length > 1}
    <details>
      <summary>More options</summary>
      <div class="in ways">{#each rest as w (w.label)}{@render way(w, 'secondary')}{/each}</div>
    </details>
  {/if}
</div>

<style>
  .end {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .slip {
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
    line-height: 1.3;
  }

  .notes {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    max-width: var(--reading);
  }

  .notes:not(:has(*)) {
    display: none;
  }

  .go,
  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }

  .end :global(.btn) {
    max-width: 100%;
    white-space: normal;
  }

  details {
    border-top: var(--hairline) solid var(--line);
  }

  summary {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    min-height: var(--target);
    cursor: pointer;
    font-weight: var(--weight-strong);
    list-style: none;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary::before {
    content: '+';
    width: 1ch;
    color: var(--muted);
    font-family: var(--font-mono);
  }

  details[open] > summary::before {
    content: '−';
  }

  .in {
    padding-bottom: var(--s-2);
  }

  @media (max-width: 600px) {
    /* The first one across, the others share a row. */
    .go :global(.btn) {
      flex: 1 1 40%;
    }

    .go :global(.btn.primary) {
      flex-basis: 100%;
    }

    .ways :global(.btn) {
      flex: 1 1 auto;
    }
  }
</style>
