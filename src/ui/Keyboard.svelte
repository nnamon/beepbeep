<script module lang="ts">
  import { settings } from '../lib/state/settings.svelte';

  /** On a computer with a mouse the drawn keys stay away until asked for: its own keyboard types the answers. */
  const desk = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
  export const keysDrawn = () => !desk || settings.screenKeys;
</script>

<script lang="ts">
  // The in-app keyboard: every key always shown, ABC and 123 layers, keys as
  // tall as the phone's own. Physical keyboards work too.
  import { onMount, type Snippet } from 'svelte';
  import { displayToken, PROSIGN_ALIASES, tokenize } from '../lib/morse/code';
  import { forControl, inField } from '../lib/util/keys';

  let {
    onkey,
    showDone = true,
    done = 'Done',
    go = false,
    showSpace = true,
    showDel = true,
    disabled = false,
    keys,
    also = [],
    actions,
  }: {
    onkey: (k: string) => void;
    showDone?: boolean;
    /** The name of the big key, and whether pressing it is the thing to do next. */
    done?: string;
    go?: boolean;
    showSpace?: boolean;
    /** Off where the first key is the answer: there is nothing to delete. */
    showDel?: boolean;
    disabled?: boolean;
    /** The characters that can come up, in the order they were learned. A touch screen shows only these, as large keys. */
    keys?: string[];
    /** What else can come up. Any character in it that has no key of its own gets one in the 123 layer. */
    also?: readonly string[];
    /** Without the drawn keys: buttons in one row with Done. */
    actions?: Snippet;
  } = $props();

  const drawn = $derived(keysDrawn());

  const few = $derived(!desk && !!keys && keys.length > 1);
  const short = $derived(few && settings.lessonKeys);

  let layer: 'abc' | '123' = $state('abc');
  /** Letters, then digits, then the rest. Up to 6 keys stay in the order they were learned; more are quicker to find in alphabetical order. */
  const kind = (k: string) => (LETTER.test(k) ? 0 : /^\d$/.test(k) ? 1 : k.startsWith('<') ? 3 : 2);
  /** More than 24 don't fit at once: letters on one layer, in order, and everything else on the other. */
  const split = $derived(!!keys && keys.length > 24);
  const LETTER = /^[A-Z]$/;
  /** With only letters, or none, there is one layer: the other would be empty. */
  const layers = $derived(split && keys!.some((k) => LETTER.test(k)) && keys!.some((k) => !LETTER.test(k)));
  const large = $derived(!keys ? [] : layers ? [...keys].filter((k) => LETTER.test(k) === (layer === 'abc')).sort() : keys.length > 6 ? [...keys].sort((a, b) => kind(a) - kind(b) || a.localeCompare(b)) : keys);
  /** Four to a row, then five, six and seven: at least 44 px wide on the narrowest phone. */
  const across = $derived(split ? 7 : Math.min(large.length > 20 ? 6 : large.length > 12 ? 5 : 4, large.length));

  const ABC = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
  ];
  const NUM = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['.', ',', '?', '/', "'", '-', '(', ')', ':', '@'],
    ['<AR>', '<SK>', '<BT>', '<KN>', '<BK>'],
  ];
  const ALIAS: Record<string, string> = { '<AR>': '+', '<BT>': '=', '<SK>': '*', '<BK>': '%', '<KN>': '(' };
  /** With no keys drawn: which key on the computer types each prosign that can come up. */
  const signs = $derived(Object.entries({ ...ALIAS, '<AS>': '&' }).filter(([t]) => keys?.includes(t) || also.some((x) => tokenize(x).includes(t))));
  const HAVE = new Set([...ABC, ...NUM].flat());
  /** Shown by its own key: ( is KN, and & is AS. */
  const more = $derived([...new Set(also.flatMap((t) => tokenize(t)))].filter((t) => t !== ' ' && !HAVE.has(t)));
  const rows = $derived(layer === 'abc' ? ABC : [...NUM, ...(more.length ? [more] : [])]);

  /** Ten keys of 44 px side by side need this much. With less, the full keyboard has 7 to a row. */
  const TEN = 467;
  let width = $state(typeof innerWidth === 'number' ? innerWidth : TEN);
  /** On a touch screen always, upright or on its side: a key stays where you learned to find it. */
  const narrow = $derived(width < TEN || !desk);
  /** Seven to a row, letters in order, so each one is where you would look for it. */
  const all = $derived(layer === 'abc' ? ABC.flat().sort() : rows.flat());
  /** Only the switch between the two keyboards is left at the bottom: a link, well apart from the answers. */
  const alone = $derived(few && !showDel && !showSpace && !showDone);

  /** A key that is the same sound as a prosign answers with the prosign: ( is KN. */
  function press(k: string) {
    if (disabled) return;
    onkey(PROSIGN_ALIASES[k] ?? k);
  }

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      // A key the screen already acted on (Enter for Next after a miss) is not also an answer.
      if (disabled || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (inField(e)) return;
      // Enter or Space on another focused control (a link, the Next button) is for that control.
      const t = e.target as HTMLElement | null;
      if (forControl(e) && !t?.closest?.('.kb')) return;
      const k = e.key.toUpperCase();
      // A key held down is one answer, not one for each prompt that follows. Backspace may repeat.
      if (e.repeat && k !== 'BACKSPACE') return e.preventDefault();
      if (k === 'BACKSPACE') {
        e.preventDefault();
        press('DEL');
      } else if (k === 'ENTER') {
        if (showDone) {
          e.preventDefault();
          press('DONE');
        }
      } else if (k === ' ') {
        if (showSpace) {
          e.preventDefault();
          press(' ');
        }
      } else if (/^[A-Z0-9.,?/'\-():@!;"_]$/.test(k)) {
        e.preventDefault();
        press(k);
      } else if (k === '+') press('<AR>');
      else if (k === '=') press('<BT>');
      else if (k === '&') press('<AS>');
      else if (k === '*') press('<SK>');
      else if (k === '%') press('<BK>');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
</script>

<div class="kb" class:disabled class:bare={!drawn} bind:clientWidth={width} role="group" aria-label="Answer keyboard">
  {#if drawn && ((short && keys) || narrow)}
    {@const list = short && keys ? large : all}
    <div class="lesson" class:full={!short} class:pads={short && keys && keys.length <= 4} style:grid-template-columns="repeat({short ? across : 7}, minmax(0, 1fr))">
      {#each list as k (k)}
        <button type="button" class="key" aria-disabled={disabled || undefined} onclick={() => press(k)} aria-label={k.startsWith('<') ? `prosign ${displayToken(k)}` : k}>
          <span class="mono" class:prosign={k.startsWith('<')}>{displayToken(k)}</span>
          {#if !short && ALIAS[k]}<span class="alias">{ALIAS[k]}</span>{/if}
        </button>
      {/each}
    </div>
  {:else if drawn}{#each rows as row, ri (ri)}
    <div class="row" class:offset={layer === 'abc' && ri === 1}>
      {#if ri === 2}
        <button type="button" class="key fn" aria-disabled={disabled || undefined} onclick={() => (layer = layer === 'abc' ? '123' : 'abc')}>
          {layer === 'abc' ? '123' : 'ABC'}
        </button>
      {/if}
      {#each row as k (k)}
        <button type="button" class="key" aria-disabled={disabled || undefined} onclick={() => press(k)} aria-label={k.startsWith('<') ? `prosign ${displayToken(k)}` : k}>
          <span class="mono" class:prosign={k.startsWith('<')}>{displayToken(k)}</span>
          {#if ALIAS[k]}<span class="alias">{ALIAS[k]}</span>{/if}
        </button>
      {/each}
      {#if ri === 2 && showDel}
        <button type="button" class="key fn" aria-disabled={disabled || undefined} onclick={() => press('DEL')} aria-label="Delete">Del</button>
      {/if}
    </div>
  {/each}{/if}
  {#if (drawn && (showSpace || few || narrow)) || showDone}
    <div class="row">
      {#if few}<button type="button" class={alone ? 'swap' : 'key fn'} onclick={() => (settings.lessonKeys = !settings.lessonKeys)}>{short ? 'All keys' : 'Large keys'}</button>{/if}
      {#if drawn && (short ? layers : narrow)}<button type="button" class="key fn" onclick={() => (layer = layer === 'abc' ? '123' : 'abc')}>{layer === 'abc' ? '123' : 'ABC'}</button>{/if}
      {#if drawn && (short || narrow) && showDel}<button type="button" class="key fn" aria-disabled={disabled || undefined} onclick={() => press('DEL')} aria-label="Delete">Del</button>{/if}
      {#if drawn && showSpace}<button type="button" class="key space" aria-disabled={disabled || undefined} onclick={() => press(' ')}>Space</button>{/if}
      {#if showDone}<button type="button" class="key done" class:go aria-disabled={disabled || undefined} onclick={() => press('DONE')}>{done}{#if !drawn}<span class="cap" aria-hidden="true">Enter</span>{/if}</button>{/if}
    </div>
  {/if}
  {#if !drawn}{@render actions?.()}{/if}
  {#if desk}
    <p class="desk">
      {#if !drawn && signs.length}<span>Prosigns: {#each signs as [t, k], i (t)}{i ? ', ' : ''}<span class="mono">{k}</span> types <span class="prosign">{displayToken(t)}</span>{/each}</span>{/if}
      <button type="button" onclick={() => (settings.screenKeys = !settings.screenKeys)}>{drawn ? 'Hide' : 'Show'} on-screen keyboard</button>
    </p>
  {/if}
</div>

<style>
  .kb {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
    max-width: 560px;
    margin: 0 auto;
    user-select: none;
    touch-action: manipulation;
  }

  .disabled .row {
    opacity: 0.5;
  }

  .desk {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0 var(--s-2);
    color: var(--muted);
    font-size: var(--size-s);
  }

  .desk button {
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font-size: inherit;
    text-decoration: underline;
  }

  .row {
    display: flex;
    gap: 5px;
    justify-content: center;
  }

  .lesson {
    display: grid;
    gap: 6px;
  }

  .full {
    gap: 4px;
  }

  .full .key {
    height: var(--target);
  }

  .swap {
    min-height: var(--target);
    padding: 0 var(--s-2);
    border: 0;
    background: none;
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
  }

  /* Two to four: pads a thumb can't miss. */
  .pads .key {
    height: 72px;
    font-size: var(--size-xl);
  }

  .disabled .lesson {
    opacity: 0.5;
  }

  .offset {
    padding: 0 4.5%;
  }

  .key {
    flex: 1 1 0;
    min-width: 0;
    height: clamp(var(--target), 6.6dvh, 56px);
    border: var(--hairline) solid var(--line-strong);
    border-bottom-width: 2px;
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--size-m);
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    transition: background-color var(--transition), border-color var(--transition);
  }

  /* Down at once, and back a moment after it is let go. */
  .key:active:not([aria-disabled='true']) {
    border-bottom-width: 1px;
    border-color: var(--ink);
    background: var(--surface-2);
    transform: translateY(1px);
    transition: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .key:active:not([aria-disabled='true']) {
      transform: none;
    }
  }

  .fn {
    flex: 1.5 1 0;
    font-size: var(--size-s);
  }

  .alias {
    font-size: var(--size-s);
    color: var(--muted);
  }

  .space {
    flex: 3 1 0;
    color: var(--muted);
    font-size: var(--size-s);
  }

  .done {
    flex: 1.5 1 0;
    border-color: var(--muted);
    font-weight: var(--weight-strong);
    font-size: var(--size-m);
    transition: none;
  }

  /* The key to press, drawn as on every other button. */
  .cap {
    margin-left: var(--s-half);
    padding: 0 5px;
    border: var(--hairline) solid currentcolor;
    border-bottom-width: 2px;
    border-radius: 3px;
    font-size: var(--size-xs);
    font-weight: var(--weight-regular);
    line-height: 1.5;
  }

  /* Without the drawn keys: the button, and beside it how to answer, in line with the buttons below. */
  .bare {
    flex-flow: row wrap;
    align-items: center;
    gap: var(--s-1);
    max-width: none;
  }

  .bare .done {
    flex: none;
    height: var(--target);
    min-width: 160px;
    padding: 0 var(--s-2);
    border-bottom-width: var(--hairline);
  }

  .bare .desk {
    margin-left: auto;
  }

  .done.go,
  .done.go:active {
    border-color: var(--signal);
    background: var(--signal-fill);
    color: var(--signal-ink);
  }

  .prosign {
    text-decoration: overline;
  }

  /* A narrow phone: the keys use the page's side margins too. */
  @media (max-width: 430px) {
    .kb:not(.bare) {
      width: auto;
      max-width: none;
      margin-inline: calc(var(--s-half) - var(--s-2));
    }

    .row {
      gap: 3px;
    }
  }
</style>
