<script lang="ts">
  // After a round: the mistake worth practising first, with the drill for it beside it.
  import Button from './Button.svelte';
  import { correction } from '../lib/train/correction';
  import { currentLevel } from '../lib/train/session';
  import { href } from '../lib/state/router.svelte';

  let { rows }: { rows: readonly { want: string; got: string }[] } = $props();
  const c = $derived(correction(rows, currentLevel().known));
</script>

{#if c}
  <div class="correction">
    <p>{c.text}</p>
    <Button href={href(...c.to)}>{c.action}</Button>
  </div>
{/if}

<style>
  .correction {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-1) var(--s-3);
    padding: var(--s-2);
    border: var(--hairline) solid var(--line);
    border-left: 3px solid var(--fault);
    border-radius: var(--radius);
    background: var(--surface);
  }

  p {
    flex: 1 1 220px;
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
    line-height: 1.3;
  }
</style>
