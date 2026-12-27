<script module lang="ts">
  /** The list of keys, opened with ? or from the Guide. */
  export const shortcuts = $state({ open: false });
</script>

<script lang="ts">
  import Button from './Button.svelte';

  const KEYS: { name: string; keys: [string, string][] }[] = [
    { name: 'Drills', keys: [
      ['Enter', 'Start a drill or a round, check your answer, or go to the next question.'],
      ['Esc', 'Stop what is running, keeping your score so far where the drill is scored. Leaves the drill when nothing is running.'],
      ['Alt + R', 'Replay the sound while you type an answer.'],
      ['R', 'Replay after an answer in Copy drill, Callsign and word sprint, Pocket or Hear it, send it. In Send drill it replays what you sent.'],
      ['A', 'Send it again in Send drill and Hear it, send it.'],
      ['+  =  *  %  (  &', 'Type a prosign (letters sent as one character) in an answer: AR, BT, SK, BK, KN and AS, in that order.'],
      ['B', 'Play your sending, then the standard, in Send drill.'],
      ['S', 'Play the standard timing after you send in Send drill.'],
      ['← and →', 'Choose a character in Tell two apart, or go to the previous or next line in an LICW exercise.'],
      ['Space', 'Tap in Spot the new character. Pause or resume an LICW exercise or Listen only.'],
    ] },
    { name: 'Sending from the keyboard', keys: [
      ['Space, [ or ]', 'Hold one to send with Straight key.'],
      ['[ and ], or Z and X', 'Send dits and dahs with Paddles A or B.'],
      ['Left and right Ctrl', 'A VBand USB adapter plugs a real key or paddles into a computer as these keys: left Ctrl for a straight key or dit paddle, right Ctrl for the dah paddle.'],
    ] },
    { name: 'Everywhere', keys: [
      ['Alt + ↑ and Alt + ↓', 'Change your character speed, unless your lesson sets it.'],
      ['↑ and ↓', 'Move through the Other signals list on Radio once focus is in the list.'],
      ['?', 'Open this list while no drill is running.'],
    ] },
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
    {#each KEYS as g (g.name)}
      <h3>{g.name}</h3>
      <dl>
        {#each g.keys as [key, what] (key)}<div><dt>{key}</dt><dd>{what}</dd></div>{/each}
      </dl>
    {/each}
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

  dialog::backdrop {
    background: var(--scrim);
  }

  h3 {
    margin-top: var(--s-2);
    font-size: var(--size-s);
    color: var(--muted);
  }

  dl {
    margin: var(--s-half) 0 var(--s-2);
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
