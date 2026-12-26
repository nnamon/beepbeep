<script lang="ts">
  // What you have typed so far, large, with the caret after it. A prosign shows
  // as it is written, with a line over it, and a space as a space.
  import { displayToken, isProsign } from '../lib/morse/code';

  let { typed, caret = true }: { typed: readonly string[]; caret?: boolean } = $props();
</script>

<p class="typed mono" class:long={typed.length > 7}>{#each typed as t, i (i)}<span class:prosign={isProsign(t)}>{displayToken(t)}</span>{/each}{#if caret}<span class="caret" aria-hidden="true"></span>{/if}</p>

<style>
  .typed {
    font-size: var(--size-display);
    font-weight: var(--weight-strong);
    line-height: 1.15;
    min-height: 1.15em;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .typed.long {
    font-size: var(--size-xl);
  }

  .prosign {
    text-decoration: overline;
  }
</style>
