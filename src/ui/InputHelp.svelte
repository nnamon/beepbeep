<script lang="ts">
  // A one-line reminder of how to key, matching the chosen input.
  import { settings } from '../lib/state/settings.svelte';
  import { signal } from '../lib/state/signal.svelte';
  import { href } from '../lib/state/router.svelte';
  import { straightOnly } from '../lib/train/session';

  const finger = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  /** What works without a microphone: the pad on a touch screen, the space bar at a computer. */
  const other = finger ? { input: 'touch' as const, label: 'use the touch key' } : { input: 'straight' as const, label: 'use the space bar' };
</script>

<p class="help muted">
  {#if settings.input === 'mic'}
    {#if signal.error}
      {signal.error} <a href={href('setup')}>Open setup</a>, or
      <button type="button" class="switch" onclick={() => (settings.input = other.input)}>{other.label}</button> instead.
    {:else if signal.info?.bluetooth}
      Bluetooth can make the tone harder to read. Try the built-in microphone or wired earphones.
    {:else}
      {signal.micOn ? 'The microphone is listening for your key.' : 'The microphone turns on when you start.'} Wear headphones so it doesn't hear the app's own sound, or
      <button type="button" class="switch" onclick={() => (settings.input = other.input)}>{other.label}</button>.
    {/if}
  {:else if settings.input === 'touch'}
    {finger ? 'Hold the pad at the bottom of the screen to send.' : 'Hold the pad at the bottom of the screen, or hold Space on the keyboard.'}
  {:else if settings.input === 'straight'}
    Hold Space on the keyboard to send. A real straight key on a VBand USB adapter works too.
  {:else if straightOnly()}
    LICW strict mode hides the paddle options in BC1 and BC2. Hold Space on the keyboard, or plug a straight key into a VBand USB adapter.
  {:else}
    Paddles {settings.input === 'iambicA' ? 'A' : 'B'}: press [ or Z for dit and ] or X for dah, or plug paddles into a VBand USB adapter.
  {/if}
  {#if !(settings.input === 'mic' && signal.error)}<a href={href('setup')}>Change input</a>{/if}
</p>

<style>
  .help {
    font-size: var(--size-s);
    max-width: var(--reading);
  }

  .switch {
    position: relative;
    border: 0;
    background: none;
    padding: 0;
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: var(--signal);
    text-underline-offset: 3px;
    font-size: inherit;
  }

  /* A full-height tap target in a line of small text, without spacing the lines apart. */
  .switch::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: var(--target);
    transform: translateY(-50%);
  }
</style>
