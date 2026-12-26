<script lang="ts">
  // After a round: each miss set beside what it should have been, with the
  // sound to hear again. Closed until asked for. Playing one changes no result.
  import Button from './Button.svelte';
  import Compare from './Compare.svelte';
  import { engine } from '../lib/audio/engine';
  import { playCw } from '../lib/train/session';

  let { misses }: { misses: { want: string; got: string; charWpm: number; effectiveWpm?: number }[] } = $props();
  let open = $state(false);

  function hear(m: (typeof misses)[number]) {
    engine.stopAll();
    void playCw(m.want, { charWpm: m.charWpm, effectiveWpm: m.effectiveWpm ?? m.charWpm, plain: true });
  }
</script>

{#if misses.length}
  <div class="misses">
    <div><Button expanded={open} onclick={() => (open = !open)}>{open ? 'Hide misses' : `Review ${misses.length === 1 ? 'the miss' : `${misses.length} misses`}`}</Button></div>
    {#if open}
      <ul>
        {#each misses as m, i (i)}
          <li>
            <Compare want={m.want} got={m.got} small />
            {#if m.want}<Button onclick={() => hear(m)}>Hear it again</Button>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/if}

<style>
  .misses {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
    gap: 0 var(--s-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-1);
    padding: var(--s-2) 0;
    border-bottom: var(--hairline) solid var(--line);
  }
</style>
