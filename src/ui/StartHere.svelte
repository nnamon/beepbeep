<script lang="ts">
  // For someone who has just opened BeepBeep: the first step is only listening,
  // so Start needs nothing from them. A test tone checks the sound, and how
  // they will send can wait. Kept small, so Today and its Start stay in view.
  import { MediaQuery } from 'svelte/reactivity';
  import Segmented from './Segmented.svelte';
  import { soundGate } from './SoundGate.svelte';
  import Button from './Button.svelte';
  import { playCw } from '../lib/train/session';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
  import type { InputSource } from '../lib/audio/live';

  const how: Record<string, string> = {
    mic: 'Your microphone listens to a key near this device. The browser asks for permission first.',
    touch: 'A touch pad appears at the bottom of the screen in sending drills. Hold it down to send.',
    straight: 'Hold Space on the keyboard to send, or plug a real key into a VBand USB adapter, which connects it as keyboard keys.',
  };
  const inputs: { value: InputSource; label: string }[] = [
    { value: 'mic', label: 'Microphone' },
    { value: 'touch', label: 'Touch key' },
    { value: 'straight', label: 'Straight key' },
  ];
  const names: Partial<Record<InputSource, string>> = { mic: 'the microphone', touch: 'the touch key on screen' };
  const name = $derived(names[settings.input] ?? 'keys on the keyboard');
  const phone = new MediaQuery('max-width: 700px');
  const narrow = $derived(phone.current);
</script>

<section class="start" aria-labelledby="start-h">
  <h2 id="start-h">Start here</h2>
  <p class="first">
    <span class="first-text">Press Start to learn your first sounds by ear. You don't need a Morse key yet. The <a href={href('guide')}>guide</a> explains the rest.</span>
    <button type="button" class="dismiss" onclick={() => (settings.guideSeen = true)}>Dismiss</button>
  </p>
  <div class="send">
    {#if !soundGate.shut}<Button onclick={() => playCw('V', { plain: true })}>Play a test sound</Button>{/if}
    <!-- A phone has room for the sound and one line; the choice itself is in Setup. -->
    {#if narrow}
      <p class="muted how">Later, you'll send with {name}. <a href={href('setup')}>Change</a></p>
    {:else}
      <span class="label">Later, send with</span>
      <Segmented label="How you will send" bind:value={settings.input} options={inputs} />
      <p class="muted how">{how[settings.input] ?? how.straight}</p>
    {/if}
  </div>
</section>

<style>
  .start {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    column-gap: var(--s-3);
    padding: var(--s-half) var(--s-2) var(--s-1);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  /* Dismiss sits right after the sentence, a tap target of its own, so it never covers the guide link. */
  .first {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }

  .dismiss {
    flex: none;
    min-height: var(--target);
    padding: 0 var(--s-1);
    border: 0;
    background: none;
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
  }

  .send {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-half) var(--s-2);
  }

  .send :global(.seg) {
    flex: none;
  }

  .how {
    flex: 1 1 280px;
    font-size: var(--size-s);
  }

  @media (max-width: 700px) {
    .start {
      grid-template-columns: minmax(0, 1fr);
      padding: var(--s-1) var(--s-2);
      row-gap: var(--s-1);
    }

    /* The sentence says it; the heading stays for screen readers. */
    h2 {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .first {
      align-items: flex-start;
      justify-content: space-between;
    }

    .dismiss {
      margin: calc(-1 * var(--s-1)) calc(-1 * var(--s-1)) 0 0;
    }

    .how {
      flex: 1 1 140px;
    }
  }
</style>
