<script lang="ts">
  // For someone who has just opened BeepBeep: one line on what Start does, and
  // a test sound. How they will send can wait until a drill needs a key.
  import Button from './Button.svelte';
  import { playCw } from '../lib/train/session';
  import { nameOf } from '../lib/train/compare';
  import { soundGate } from './SoundGate.svelte';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';

  /** The first step is Spot the new character, which has its own Play. */
  let { spot = false, first = 'V' }: { spot?: boolean; /** The lesson's first new character: the sound to check with. */ first?: string } = $props();
</script>

<section class="start" aria-labelledby="start-h">
  <h2 id="start-h">Start here</h2>
  <p>You can start without a Morse key. {spot ? "Press Start to open today's first step, then Play to hear the first sound." : "Press Start to open today's first step."}</p>
  <div class="acts">
    {#if !soundGate.opened}<Button onclick={() => playCw(first, { plain: true })}>Hear {nameOf(first)}</Button>{/if}
    <Button kind="quiet" href={href('guide')}>Open Guide</Button>
    <Button kind="quiet" onclick={() => (settings.guideSeen = true)}>Dismiss</Button>
  </div>
</section>

<style>
  .start {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-half) var(--s-3);
    padding: var(--s-1) var(--s-1) var(--s-1) var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  p {
    flex: 1 1 280px;
  }

  .acts {
    display: flex;
    gap: var(--s-1);
  }

  /* On a phone the sentence is enough; the heading stays for screen readers. */
  @media (max-width: 700px) {
    h2 {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
</style>
