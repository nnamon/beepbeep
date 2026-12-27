<script lang="ts">
  // For someone who has just opened BeepBeep: one line on what Start does, and
  // a test sound. How they will send can wait until a drill needs a key.
  import Button from './Button.svelte';
  import { playCw } from '../lib/train/session';
  import { nameOf } from '../lib/train/compare';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';

  let { first = 'V' }: { /** The lesson's first new character: the sound to check with. */ first?: string } = $props();
</script>

<section class="start" aria-labelledby="start-h">
  <div class="say">
    <h3 id="start-h">Start here</h3>
    <p>You can start without a Morse key. Press Start to open the first {settings.track === 'licw' ? 'exercise' : 'drill'}.</p>
  </div>
  <div class="acts">
    <Button onclick={() => playCw(first, { plain: true })}>Hear {nameOf(first)}</Button>
    <Button kind="quiet" href={href('guide')}>Open Guide</Button>
    <Button kind="quiet" onclick={() => (settings.guideSeen = true)}>Dismiss</Button>
  </div>
</section>

<style>
  .start {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-1);
    padding-left: var(--s-2);
    border-left: 3px solid var(--signal);
  }

  .say {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--s-2);
  }

  .acts {
    display: flex;
    gap: var(--s-1);
  }

  /* On a phone the sentence is enough; the heading stays for screen readers. */
  @media (max-width: 700px) {
    h3 {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
</style>
