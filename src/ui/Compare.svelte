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
    small: list = false,
    onunknown,
  }: {
    want: string;
    got: string;
    /** Typed by the learner: what was sent shows large. Sent by the learner: what was received does. */
    how?: 'typed' | 'sent';
    /** One of several in a list. */
    small?: boolean;
    /** Pressing the nth character that could not be read. */
    onunknown?: (n: number) => void;
  } = $props();

  const words = $derived(compareWords(want, got));
  const long = $derived(textTokens(want).length > 7);
  /** The longest word, in characters: on a narrow screen the text is only as large as lets it stay on one line. */
  const longest = $derived(Math.max(1, ...words.map((w) => w.length)));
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

{#snippet char(t: string)}{#if t === ' '}<span class="gap">gap</span>{:else if t === UNKNOWN}<span class="unread"></span>{:else if t}<span class:prosign={isProsign(t)}>{displayToken(t)}</span>{:else}<span class="none"></span>{/if}{/snippet}

<div class="compare mono" class:long class:list class:many={words.length > 1} style:--n={longest}>
  <span class="visually-hidden">{how === 'typed' ? `It was ${spoken(want)}. You typed ${spoken(got)}.` : `Your sending was read as ${spoken(got)}. The text was ${spoken(want)}.`}</span>
  {#if both}<span class="sides" aria-hidden="true"><span>{how === 'typed' ? 'Sent' : 'Decoded'}</span><span>{how === 'typed' ? 'You typed' : 'Text to send'}</span></span>
    {#if words.length > 1}<span class="legend" aria-hidden="true">{how === 'typed' ? 'Large: what was sent. Small: what you typed.' : 'Large: what was decoded. Small: the text to send.'}</span>{/if}
  {/if}
  <span class="words" aria-hidden={onunknown ? undefined : 'true'}>
    {#each words as w, i (i)}
      <span class="word">
        {#each w as c, k (k)}
          <span class="col" class:ok={c.ok}>
            {#if nth[i][k] >= 0 && how === 'sent' && onunknown}
              <button type="button" class="big" onclick={() => onunknown(nth[i][k])} aria-label="Replay the unreadable character"><span class="unread"></span></button>
            {:else}<span class="big">{@render char(big(c))}</span>{/if}
            {#if both}<span class="small">{@render char(small(c))}</span>{/if}
          </span>
        {/each}
      </span>
    {/each}
  </span>
</div>
{#if !right}
  <p class="under">{firstMistake(want, got, how)}</p>
{/if}

<style>
  .compare {
    --full: var(--size-display);
    --big: clamp(var(--size-l), calc((100vw - 156px) / var(--n) / 0.68), var(--full));

    display: flex;
    align-items: flex-start;
    justify-content: center;
    gap: var(--s-2);
    max-width: 100%;
  }

  /* Which row is which, beside the first line of each. */
  .sides {
    display: grid;
    flex: none;
    max-width: 9ch;
    grid-template-rows: calc(var(--big) * 1.15) calc(var(--size-l) * 1.6);
    align-items: center;
    color: var(--muted);
    font-family: var(--font-ui);
    font-size: var(--size-s);
    line-height: 1.1;
    text-align: right;
  }

  .long {
    --full: var(--size-xl);
  }

  .list {
    --full: var(--size-big);
  }

  .words {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--s-1) 0.6em;
    font-size: var(--big);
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
    position: relative;
    font-weight: var(--weight-strong);
    line-height: 1.15;
  }

  /* A full-size tap target round a character to play again. */
  button.big::after {
    content: '';
    position: absolute;
    inset: 50% auto auto 50%;
    width: var(--target-min);
    height: var(--target-min);
    transform: translate(-50%, -50%);
  }

  /* A mistake is underlined, so its colour is not all there is. */
  .col:not(.ok) .big > span:not(.none, .unread) {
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

  /* Something was sent there, but it could not be read: dotted, as on Radio. */
  .unread {
    display: inline-block;
    width: 0.6em;
    height: 0.72em;
    border: 1.5px dotted currentcolor;
    border-radius: 2px;
  }

  .legend {
    display: none;
    color: var(--muted);
    font-family: var(--font-ui);
    font-size: var(--size-s);
    text-align: center;
  }

  /* Several words can wrap on a phone, where names beside the first line would not explain the next: one line above does. */
  @media (max-width: 600px) {
    .many {
      flex-direction: column;
      align-items: center;
    }

    .many .sides {
      display: none;
    }

    .many .legend {
      display: block;
    }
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
</style>
