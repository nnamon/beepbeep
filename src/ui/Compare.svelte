<script lang="ts">
  // An answer with a mistake in it: the text large, and the other side small
  // under it, letter for letter. A missing letter is an outlined empty place.
  // The first mistake is named in a sentence below.
  import { displayToken, isProsign } from '../lib/morse/code';
  import { compareWords, firstMistake, UNKNOWN, type Column } from '../lib/train/compare';
  import { textTokens } from '../lib/util/text';

  let {
    want,
    got,
    how = 'typed',
    onunknown,
  }: {
    want: string;
    got: string;
    /** Typed by the learner: what was sent shows large. Sent by the learner: what was received does. */
    how?: 'typed' | 'sent';
    /** Pressing the nth character that could not be read. */
    onunknown?: (n: number) => void;
  } = $props();

  const words = $derived(compareWords(want, got));
  const long = $derived(textTokens(want).length > 7);
  const right = $derived(words.every((w) => w.every((c) => c.ok)));
  /** Both sides show when there are two to compare: not for a single character, which the sentence covers, nor for no answer. */
  const both = $derived(!right && textTokens(want).length > 1 && (how === 'sent' || !!textTokens(got).length));
  const big = (c: Column) => (how === 'typed' ? c.want : c.got);
  const small = (c: Column) => (how === 'typed' ? c.got : c.want);
  const nth = $derived.by(() => {
    let n = 0;
    return words.map((w) => w.map((c) => (c.got === UNKNOWN ? n++ : -1)));
  });
  const spoken = (s: string) => textTokens(s).map(displayToken).join(' ') || 'nothing';
</script>

{#snippet char(t: string)}{#if t === ' '}<span class="gap">gap</span>{:else if t}<span class:prosign={isProsign(t)}>{displayToken(t)}</span>{:else}<span class="none"></span>{/if}{/snippet}

<div class="compare mono" class:long>
  <span class="visually-hidden">{how === 'typed' ? `It was ${spoken(want)}. You typed ${spoken(got)}.` : `Received ${spoken(got)}. The text was ${spoken(want)}.`}</span>
  <span class="words" aria-hidden={onunknown ? undefined : 'true'}>
    {#each words as w, i (i)}
      <span class="word">
        {#each w as c, k (k)}
          <span class="col" class:ok={c.ok}>
            {#if nth[i][k] >= 0 && how === 'sent' && onunknown}
              <button type="button" class="big" onclick={() => onunknown(nth[i][k])} aria-label="A character that could not be read; play it again">&#9675;</button>
            {:else}<span class="big">{@render char(big(c) === UNKNOWN ? '\u25cb' : big(c))}</span>{/if}
            {#if both}<span class="small">{@render char(small(c) === UNKNOWN ? '\u25cb' : small(c))}</span>{/if}
          </span>
        {/each}
      </span>
    {/each}
  </span>
</div>
{#if !right}
  <p class="under">{firstMistake(want, got, how)}</p>
  {#if both}<p class="under muted key">{how === 'typed' ? 'Large: what was sent. Small: what you typed.' : 'Large: what BeepBeep read. Small: the text.'}</p>{/if}
{/if}

<style>
  .words {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--s-1) 0.6em;
    font-size: var(--size-display);
  }

  .long .words {
    font-size: var(--size-xl);
  }

  .word {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: center;
  }

  .col {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    min-width: 0.66em;
    color: var(--fault);
  }

  .col.ok {
    color: var(--ok);
  }

  .big {
    display: inline-flex;
    align-items: center;
    height: 1.15em;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: var(--weight-strong);
    line-height: 1.15;
  }

  /* A mistake is underlined, so its colour is not all there is. */
  .col:not(.ok) .big > span:not(.none) {
    text-decoration: underline;
    text-decoration-thickness: 3px;
    text-underline-offset: 0.14em;
  }

  .small {
    display: inline-flex;
    align-items: center;
    height: 1.6em;
    color: var(--muted);
    font-size: var(--size-l);
  }

  .col:not(.ok) .small {
    color: var(--ink);
    font-weight: var(--weight-strong);
  }

  /* Nothing where a letter should be. */
  .none {
    display: inline-block;
    width: 0.52em;
    height: 0.72em;
    border: 2px dashed currentcolor;
    border-radius: 2px;
  }

  .gap {
    font-family: var(--font-ui);
    font-size: var(--size-s);
  }

  .prosign {
    text-decoration: overline;
  }

  .under {
    font-size: var(--size-m);
    text-align: center;
  }

  .key {
    font-size: var(--size-s);
  }
</style>
