<script lang="ts">
  // For someone who has just opened BeepBeep: where to read how it works, and
  // the one choice that matters on the first day, how to send. Kept small, so
  // Today and its Start button stay in view under it.
  import Segmented from './Segmented.svelte';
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
</script>

<section class="start" aria-labelledby="start-h">
  <h2 id="start-h">Start here</h2>
  <p class="first">
    <span class="first-text">Read the <a href={href('guide')}>guide</a>, choose how you will send, then press Start.</span>
    <button type="button" class="dismiss" onclick={() => (settings.guideSeen = true)}>Dismiss</button>
  </p>
  <div class="send">
    <Segmented label="How you will send" bind:value={settings.input} options={inputs} />
    <p class="muted how">{how[settings.input] ?? how.straight}</p>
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
    align-items: center;
    gap: var(--s-half) var(--s-2);
  }

  .send :global(.seg) {
    flex: none;
  }

  .how {
    font-size: var(--size-s);
  }

  @media (max-width: 700px) {
    .start {
      grid-template-columns: minmax(0, 1fr);
      padding: var(--s-half) var(--s-1) var(--s-1);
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
      justify-content: space-between;
    }

    .send {
      flex-wrap: wrap;
    }

    .send :global(.seg) {
      flex: 1 1 100%;
    }

    .send :global(.seg button) {
      flex: 1 1 auto;
      padding: 0 var(--s-1);
    }
  }
</style>
