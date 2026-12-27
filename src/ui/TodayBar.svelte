<script lang="ts">
  // While you work through Today: which step this drill is, and, once it is
  // done, a button for the next one. Above the drill on every screen a step opens.
  import Button from './Button.svelte';
  import { href, route } from '../lib/state/router.svelte';
  import { ending, isDone, nextStep, roundsOf, stepAfter, stepAt, steps } from '../lib/state/today.svelte';

  const step = $derived(stepAt(route.path));
  const required = $derived(steps().filter((s) => !s.optional));
  const at = $derived(step ? required.findIndex((s) => s.id === step.id) : -1);
  const done = $derived(!!step && isDone(step));
  const next = $derived(nextStep());
  /** Some of its rounds are done: go again, or go on to the next step. */
  const part = $derived(step && !done ? roundsOf(step) : 0);
  const skip = $derived(step && part ? stepAfter(step) : null);
  const where = $derived(at >= 0 ? `Today, step ${at + 1} of ${required.length}` : 'Today, extra practice');
</script>

{#if step}
  <section class="today-bar" class:done aria-label="Today">
    <span class="track" aria-hidden="true">
      {#each required as s, i (s.id)}<span class:full={isDone(s)} class:here={i === at}></span>{/each}
    </span>
    <span class="where" role="status"
      >{#if done}{next ? (at >= 0 ? `Step ${at + 1} of ${required.length} is done.` : 'Extra practice is done.') : 'All steps are done for today.'}{:else if step.rounds > 1}{where}: {part ? `${part} of ${step.rounds} rounds done` : `${step.rounds} rounds`}{:else}{where}{/if}</span
    >
    {#if ending.n}<!-- The result below has the button. -->
    {:else if done}
      {#if next}<Button kind="primary" href={href(...next.to)}>Next: {next.title}</Button>
      {:else}<Button kind="primary" href={href('practice')}>Back to Practice</Button>{/if}
    {:else if skip}<Button href={href(...skip.to)}>Go on to {skip.title}</Button>{/if}
  </section>
{/if}

<style>
  .today-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
    width: 100%;
    max-width: calc(1120px + var(--safe-left) + var(--safe-right));
    margin: 0 auto;
    padding: var(--s-1) calc(var(--s-3) + var(--safe-right)) 0 calc(var(--s-3) + var(--safe-left));
    font-size: var(--size-s);
    color: var(--muted);
  }

  .track {
    display: inline-flex;
    gap: var(--s-half);
  }

  .track span {
    width: var(--s-3);
    height: var(--s-half);
    border-radius: 1px;
    background: var(--line);
  }

  .track .full {
    background: var(--ok);
  }

  .track .here {
    background: var(--signal);
  }

  .track .here.full {
    background: var(--ok);
  }

  .where {
    flex: 1 1 auto;
  }

  .done .where {
    color: var(--ink);
  }

  .today-bar :global(.btn) {
    max-width: 100%;
    white-space: normal;
  }

  /* One filled button on a screen: while the drill has one of its own, this one is plain. */
  :global(:root:has(main :is(.btn.primary, .key.go, .play.start))) .today-bar :global(.btn.primary) {
    border-color: var(--muted);
    background: transparent;
    color: var(--ink);
    font-weight: var(--weight-regular);
  }

  @media (max-width: 760px) {
    .today-bar {
      padding: var(--s-1) calc(var(--s-2) + var(--safe-right)) 0 calc(var(--s-2) + var(--safe-left));
    }
  }

  @media (max-width: 600px) {
    .today-bar :global(.btn) {
      flex: 1 1 100%;
    }
  }
</style>
