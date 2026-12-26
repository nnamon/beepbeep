<script lang="ts">
  // A one-line reminder of how to key, matching the chosen input.
  import { settings } from '../lib/state/settings.svelte';
  import { signal } from '../lib/state/signal.svelte';
  import { href } from '../lib/state/router.svelte';
  import { straightOnly } from '../lib/train/session';

  const finger = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
</script>

<p class="help muted">
  {#if settings.input === 'mic'}
    {#if signal.error}
      {signal.error} <a href={href('setup')}>Open setup</a>, or
      <button type="button" class="switch" onclick={() => (settings.input = 'touch')}>use the touch key</button> instead.
    {:else if signal.info?.bluetooth}
      Bluetooth mics drop to phone-call quality. Wired earphones or the built-in mic decode much better.
    {:else}
      Listening for your key on the microphone. Wear headphones so it doesn't pick up the app's own audio, or
      <button type="button" class="switch" onclick={() => (settings.input = 'touch')}>use the touch key</button>.
    {/if}
  {:else if settings.input === 'touch'}
    {finger ? 'Hold the pad at the bottom of the screen to send.' : 'Hold the pad at the bottom of the screen, or hold Space on the keyboard.'}
  {:else if settings.input === 'straight'}
    Hold Space to key. A real straight key on a VBand USB adapter works too.
  {:else if straightOnly()}
    BC lessons in LICW strict mode use the straight key: hold Space, or plug a straight key into a VBand USB adapter. Turn strict mode off in Settings to use paddles.
  {:else}
    Paddles {settings.input === 'iambicA' ? 'A' : 'B'}: press [ or Z for dit and ] or X for dah, or plug paddles into a VBand USB adapter.
  {/if}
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
