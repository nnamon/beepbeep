<script lang="ts">
  // On a computer, beside a round: each prompt answered so far, newest first,
  // with what you answered when it was missed. LICW strict mode shows none of
  // this until the round ends. Phones leave it out: the results list it all.
  import TokenText, { type Tok } from './TokenText.svelte';

  let { rows }: { rows: { sent: Tok[]; got: string; ok: boolean; /** What to say of a miss in place of what was typed. */ says?: string }[] } = $props();
  const right = $derived(rows.filter((r) => r.ok).length);
  const last = $derived(rows.map((r, i) => ({ ...r, n: i + 1 })).reverse().slice(0, 8));
</script>

<div class="log">
  <h2>This round</h2>
  <p class="figure"><span class="num">{right}</span> right{#if rows.length}{' '}<span class="muted">of {rows.length} · {Math.round((right / rows.length) * 100)}%</span>{/if}</p>
  {#if last.length}
    <ol>
      {#each last as r (r.n)}
        <li>
          <span class="n num">{r.n}</span>
          <TokenText tokens={r.sent} size="m" graded />
          <span class="got">{r.ok ? 'right' : r.says ? r.says : `you typed ${r.got || 'nothing'}`}</span>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="muted">Your answers appear here as you go.</p>
  {/if}
</div>

<style>
  h2 {
    margin-bottom: var(--s-1);
    font-size: var(--size-m);
  }

  .figure {
    margin-bottom: var(--s-2);
  }

  .figure .num {
    font-size: var(--size-xl);
    font-weight: var(--weight-strong);
    line-height: 1;
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
    border-top: var(--hairline) solid var(--line);
  }

  li {
    display: grid;
    grid-template-columns: 3ch minmax(0, 1fr) auto;
    align-items: baseline;
    gap: var(--s-1);
    min-height: 40px;
    padding: var(--s-half) 0;
    border-bottom: var(--hairline) solid var(--line);
    overflow-wrap: anywhere;
  }

  .n,
  .got {
    color: var(--muted);
    font-size: var(--size-s);
  }

  @media (max-width: 860px) {
    .log {
      display: none;
    }
  }
</style>
