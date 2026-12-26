<script lang="ts" module>
  /** One prompt of a round: right, missed, or only answered (while LICW strict mode holds the answers back). */
  export type Answered = 'ok' | 'miss' | 'in';
</script>

<script lang="ts">
  // The round as one short bar for each prompt: which were right and which were
  // missed. The count beside the title says the same in words.
  let { answers, total }: { answers: Answered[]; total: number } = $props();
</script>

<div class="round" aria-hidden="true">
  {#each { length: total }, i (i)}<span class="{answers[i] ?? ''}" class:now={i === answers.length}></span>{/each}
</div>

<style>
  .round {
    display: flex;
    align-items: center;
    gap: 3px;
    height: var(--s-1);
  }

  span {
    flex: 1;
    height: 4px;
    background: var(--line);
  }

  .now {
    background: var(--muted);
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
