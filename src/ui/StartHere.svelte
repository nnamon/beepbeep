<script lang="ts">
  // For someone who has just opened BeepBeep: the two choices that matter on
  // the first day, where to begin and how to send. Everything else can wait.
  import Segmented from './Segmented.svelte';
  import Button from './Button.svelte';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
  import type { InputSource } from '../lib/audio/live';

  const how: Record<string, string> = {
    mic: 'Your microphone listens to your key. The browser asks for permission first.',
    touch: 'A touch pad appears at the bottom of the screen in sending drills. Hold it down to send.',
    straight: 'Hold Space to send, or plug a real key into a VBand USB adapter (which connects a key to your computer as keyboard keys).',
  };
  const inputs: { value: InputSource; label: string }[] = [
    { value: 'mic', label: 'A key near this device' },
    { value: 'touch', label: 'On the screen' },
    { value: 'straight', label: 'On a keyboard' },
  ];
</script>

<section class="start" aria-labelledby="start-h">
  <h2 id="start-h">Start here</h2>
  <div class="q">
    <p>Stay on the first lesson if you are starting from scratch, or pick the lesson that matches what you already know.</p>
    <Button href={href('practice', 'lessons')}>Choose a lesson</Button>
  </div>
  <div class="q">
    <p>Pick how you want to send:</p>
    <Segmented label="How you will send" bind:value={settings.input} options={inputs} />
    <p class="muted small">{how[settings.input] ?? how.straight}</p>
  </div>
  <p class="first">
    <span class="first-text">Read the <a href={href('guide')}>guide</a> to see how everything fits together, with or without a key.</span>
    <button type="button" class="dismiss" onclick={() => (settings.guideSeen = true)}>Dismiss</button>
  </p>
</section>

<style>
  .start {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-2);
    border: var(--hairline) solid var(--line);
    border-left: 2px solid var(--signal);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .q {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-1);
    max-width: var(--reading);
  }

  .small {
    font-size: var(--size-s);
  }

  /* The sentence stays one piece of text; Dismiss is its own item beside it, or below it on a narrow screen. */
  .first {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--s-2);
  }

  /* Its own full-height tap target, so it can never cover the guide link. */
  .dismiss {
    min-height: var(--target);
    border: 0;
    background: none;
    padding: 0 var(--s-1);
    margin-left: calc(-1 * var(--s-1));
    color: var(--muted);
    text-decoration: underline;
    font-size: var(--size-s);
  }
</style>
