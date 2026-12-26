<script module lang="ts">
  /** The list of keys, opened with ? or from the Guide. */
  export const shortcuts = $state({ open: false });
</script>

<script lang="ts">
  import Button from './Button.svelte';

  const KEYS: [string, string][] = [
    ['Enter', 'Start a drill or a round, or go to the next question.'],
    ['Esc', 'Stop what is running. Copy drill, Callsign and word sprint and Pocket finish early and keep your result.'],
    ['Space', 'Hold it to send with Straight key. In LICW exercises and Listen only it pauses and resumes.'],
    ['[ and ], or Z and X', 'Send dits and dahs with Paddles A or B.'],
    ['← and →', 'Go to the previous or next line in an LICW exercise.'],
    ['Alt + ↑ and Alt + ↓', 'Change your character speed, unless your lesson sets it.'],
    ['?', 'Open this list while no drill is running.'],
  ];
  let box = $state<HTMLDialogElement | null>(null);
  $effect(() => {
    if (shortcuts.open) box?.showModal();
  });
</script>

{#if shortcuts.open}
  <!-- Keys pressed here stay here: Enter and Esc must not reach the screen behind. -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <dialog bind:this={box} aria-labelledby="keys-h" onclose={() => (shortcuts.open = false)} onkeydown={(e) => e.stopPropagation()}>
    <h2 id="keys-h">Keyboard shortcuts</h2>
    <dl>
      {#each KEYS as [key, what] (key)}<div><dt>{key}</dt><dd>{what}</dd></div>{/each}
    </dl>
    <Button onclick={() => box?.close()}>Close</Button>
  </dialog>
{/if}

<style>
  dialog {
    width: min(560px, calc(100vw - 2 * var(--s-2)));
    max-height: calc(100dvh - 2 * var(--s-2));
    padding: var(--s-3);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
  }

  dl {
    margin: var(--s-2) 0;
    border-top: var(--hairline) solid var(--line);
  }

  dl div {
    display: grid;
    grid-template-columns: 11rem minmax(0, 1fr);
    gap: var(--s-half) var(--s-2);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  dt {
    font-weight: var(--weight-strong);
  }

  dd {
    margin: 0;
  }

  @media (max-width: 480px) {
    dl div {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
