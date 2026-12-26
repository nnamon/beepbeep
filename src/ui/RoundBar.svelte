<script lang="ts" module>
  /** One prompt of a round: right, missed, or only answered (while LICW strict mode holds the answers back). */
  export type Answered = 'ok' | 'miss' | 'in';
</script>

<script lang="ts">
  // The round as one short bar for each prompt: which were right and which were
  // missed. A screen reader hears how each one went.
  let { answers, total, waiting = false }: { answers: Answered[]; total: number; /** The next prompt is playing or waiting for its answer: its bar is marked. */ waiting?: boolean } = $props();
  const last = $derived(answers[answers.length - 1]);
</script>

<p class="visually-hidden" role="status">
  {#if last}{answers.length} of {total}. {last === 'ok' ? 'Right' : last === 'miss' ? 'Missed' : 'Answered'}.{/if}
</p>
<div class="round" class:many={total > 24} aria-hidden="true">
  {#each { length: total }, i (i)}<span class="{answers[i] ?? ''}" class:now={waiting && i === answers.length}></span>{/each}
</div>

<style>
  .round {
    display: flex;
    align-items: center;
    gap: 3px;
    height: var(--s-1);
  }

  .many {
    gap: 2px;
  }

  @media (max-width: 600px) {
    .many {
      gap: 1px;
    }
  }

  span {
    flex: 1;
    height: 4px;
    background: var(--line);
    transition: background-color var(--transition), height var(--transition);
  }

  /* The one you are on: an outline, as tall as a miss, waiting to be filled. */
  .now {
    height: var(--s-1);
    border: 1.5px solid var(--ink);
    background: none;
  }

  .ok {
    background: var(--ok);
  }

  /* Taller as well as red, so the colour is not all there is. */
  .miss {
    height: var(--s-1);
    background: var(--fault);
  }

  .in {
    background: var(--ink);
  }
</style>
