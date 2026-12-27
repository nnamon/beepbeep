<script lang="ts">
  // The frame round one or more Steppers, and "Hear this speed" under it.
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let { children, onhear }: { children: Snippet; onhear?: () => void } = $props();
</script>

<div class="speeds">{@render children()}</div>
{#if onhear}<button type="button" class="hear" onclick={onhear}><Icon name="play" size={14} /> Hear this speed</button>{/if}

<style>
  .speeds {
    display: flex;
    flex-wrap: wrap;
    gap: 1px;
    align-self: flex-start;
    width: 100%;
    max-width: 480px;
    overflow: hidden;
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--line);
  }

  .hear {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: var(--s-1);
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
  }

  .hear:hover {
    color: var(--ink);
  }
</style>
