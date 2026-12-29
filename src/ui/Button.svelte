<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    kind = 'secondary',
    type = 'button',
    disabled = false,
    wide = false,
    hint = '',
    href = '',
    label = '',
    expanded,
    onclick,
    children,
  }: {
    kind?: 'primary' | 'secondary' | 'quiet';
    type?: 'button' | 'submit';
    disabled?: boolean;
    wide?: boolean;
    /** Keyboard shortcut shown beside the label on wide screens. */
    hint?: string;
    href?: string;
    label?: string;
    /** It shows and hides something: whether that is out now. */
    expanded?: boolean;
    onclick?: (e: MouseEvent) => void;
    children: Snippet;
  } = $props();
</script>

<!-- The hint is shown, but kept out of the name: the button is "Start", not "Start Enter". -->
{#if href}
  <a class="btn {kind}" class:wide {href} {onclick} aria-label={label || undefined}>
    {@render children()}
    {#if hint}<span class="hint" aria-hidden="true">{hint}</span>{/if}
  </a>
{:else}
  <button class="btn {kind}" class:wide {type} {disabled} aria-expanded={expanded} {onclick} aria-label={label || undefined}>
    {@render children()}
    {#if hint}<span class="hint" aria-hidden="true">{hint}</span>{/if}
  </button>
{/if}

<style>
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--s-1);
    min-height: var(--target);
    min-width: var(--target);
    padding: 0 var(--s-2);
    border-radius: var(--radius);
    border: var(--hairline) solid var(--muted);
    background: transparent;
    color: var(--ink);
    font-size: var(--size-m);
    font-weight: var(--weight-regular);
    text-decoration: none;
    white-space: nowrap;
    user-select: none;
  }

  /* Only under the pointer: a change of theme has to change the text and its background together. */
  .btn:hover:not(:disabled) {
    transition: background-color var(--transition);
    background: var(--surface-2);
  }

  /* As the answer keys: a deeper lower edge, which goes flat when pressed. */
  .secondary {
    border-bottom-width: 2px;
    background: var(--surface);
  }

  .secondary:active:not(:disabled) {
    border-bottom-width: 1px;
    border-color: var(--ink);
  }

  .btn:active:not(:disabled) {
    transform: translateY(1px);
    transition: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .btn:active:not(:disabled) {
      transform: none;
    }
  }

  .btn:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .primary {
    border-color: var(--signal);
    background: var(--signal-fill);
    color: var(--signal-ink);
    font-weight: var(--weight-strong);
  }

  .primary:hover:not(:disabled) {
    background: var(--signal-fill);
    border-color: var(--ink);
  }

  .primary .hint {
    border-color: currentcolor;
    color: inherit;
  }

  .quiet {
    border-color: transparent;
    color: var(--muted);
    padding: 0 var(--s-1);
  }

  .quiet:hover:not(:disabled) {
    color: var(--ink);
    background: transparent;
  }

  .wide {
    width: 100%;
  }

  /* The shortcut, drawn as the key to press. */
  .hint {
    padding: 0 5px;
    border: var(--hairline) solid var(--line-strong);
    border-bottom-width: 2px;
    border-radius: 3px;
    font-size: var(--size-xs);
    line-height: 1.5;
    color: var(--muted);
    font-weight: var(--weight-regular);
  }

  @media (pointer: coarse), (max-width: 600px) {
    .hint {
      display: none;
    }
  }
</style>
