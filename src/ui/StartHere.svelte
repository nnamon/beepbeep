<script lang="ts">
  // For someone who has just opened BeepBeep: one line on what Start does, and
  // a test sound. How they will send can wait until a drill needs a key.
  import { soundGate } from './SoundGate.svelte';
  import Button from './Button.svelte';
  import { playCw } from '../lib/train/session';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
</script>

<section class="start" class:one={soundGate.shut} aria-labelledby="start-h">
  <h2 id="start-h">Start here</h2>
  <p>Press Start to open your first exercise. You can practise without a key. The <a href={href('guide')}>Guide</a> explains the rest.</p>
  <div class="acts">
    <!-- iOS has its own button for the sound until it has been pressed once. -->
    {#if !soundGate.shut}<Button onclick={() => playCw('V', { plain: true })}>Check sound</Button>{/if}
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

    /* One button only: it fits beside the sentence. */
    .one {
      flex-wrap: nowrap;
      gap: var(--s-1);
    }

    .one p {
      flex-basis: 0;
      font-size: var(--size-s);
    }
  }
</style>
