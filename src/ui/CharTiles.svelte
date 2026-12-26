<script lang="ts">
  // A lesson's characters, each with its rhythm drawn to one scale. Press one to
  // hear it. LICW strict mode shows no rhythm, only the character.
  import RhythmView from './RhythmView.svelte';
  import TokenText from './TokenText.svelte';
  import { buildSchedule } from '../lib/morse/schedule';
  import { displayToken } from '../lib/morse/code';
  import { strict } from '../lib/state/settings.svelte';
  import { playCw } from '../lib/train/session';

  let { tokens }: { tokens: string[] } = $props();

  const marks = $derived(tokens.map((t) => buildSchedule(t, { charWpm: 20, leadIn: 0, tail: 0 }).marks));
  const long = (m: { start: number; end: number }[]) => m[m.length - 1].end - m[0].start;
  const span = $derived(Math.max(0.01, ...marks.map(long)));
</script>

<ul class="tiles">
  {#each tokens as t, i (t)}
    <li>
      <button type="button" onclick={() => playCw(t, { plain: true })} aria-label="Play {displayToken(t)}">
        <TokenText tokens={[{ t }]} size="xl" />
        {#if !strict()}<span class="bars"><RhythmView rows={[{ label: '', marks: marks[i] }]} labelWidth={0} height={8} fixedSpan={span} /></span>{/if}
      </button>
    </li>
  {/each}
</ul>

<style>
  .tiles {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(88px, 1fr));
    gap: var(--s-1);
  }

  button {
    width: 100%;
    min-height: var(--target);
    padding: var(--s-1) var(--s-2) var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    text-align: left;
  }

  button:hover {
    border-color: var(--signal);
  }

  .bars {
    display: block;
  }

  /* Phones: the rhythm sits beside a lone character, so Today's Start button stays in view. */
  @media (max-width: 600px) {
    li:only-child button {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--s-3);
      padding: var(--s-half) var(--s-2);
    }

    button {
      padding: var(--s-half) var(--s-2) var(--s-1);
    }
  }
</style>
