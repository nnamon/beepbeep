<script lang="ts">
  // For someone who has just opened BeepBeep: the two choices that matter on
  // the first day, where to begin and how to send. Everything else can wait.
  import Segmented from './Segmented.svelte';
  import Button from './Button.svelte';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
  import type { InputSource } from '../lib/audio/live';

  const how: Record<string, string> = {
    mic: 'BeepBeep listens to your key through the microphone. The browser asks before it turns the microphone on.',
    touch: 'A pad shows at the bottom of the screen in the sending drills. Hold it down to send.',
    straight: 'Hold the space bar to send. A VBand USB adapter, which plugs a real key into a computer, works too.',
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
    <p>If you know no Morse yet, stay on the first lesson. If you know some characters already, choose the lesson that matches.</p>
    <Button href={href('practice', 'lessons')}>Choose a lesson</Button>
  </div>
  <div class="q">
    <p>Choose how you will send:</p>
    <Segmented label="How you will send" bind:value={settings.input} options={inputs} />
    <p class="muted small">{how[settings.input] ?? how.straight}</p>
  </div>
  <p class="first">
    <span class="first-text">The <a href={href('guide')}>guide</a> shows where to start, with or without a key.</span>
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
