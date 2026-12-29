<script lang="ts">
  // Optional light while the app plays Morse. Steady, it is lit from the first
  // tone to the last and says nothing about the rhythm. Flashing, it follows
  // each dit and dah, for noisy rooms and hard-of-hearing operators, but only
  // where the answer is already known: Morse you are asked to copy, and
  // everything in LICW strict mode, gets the steady light.
  import { onMount } from 'svelte';
  import { engine } from '../lib/audio/engine';
  import { settings, strict } from '../lib/state/settings.svelte';

  let on = $state(false);

  onMount(() => {
    let raf = 0;
    let timer = 0;
    const loop = () => {
      const c = engine.cue;
      const now = engine.now;
      let lit = false;
      if (c && c.marks.length && (strict() || settings.visualCue === 'steady' || c.asks)) {
        lit = now >= c.start + c.marks[0].start && now <= c.start + c.marks[c.marks.length - 1].end;
      } else if (c) {
        for (const m of c.marks) {
          if (now >= c.start + m.start && now <= c.start + m.end) {
            lit = true;
            break;
          }
        }
      }
      on = lit;
      // Nothing playing: a look now and then is enough, and saves the battery.
      if (c && c.marks.length && now <= c.start + c.marks[c.marks.length - 1].end) raf = requestAnimationFrame(loop);
      else timer = window.setTimeout(loop, 40);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  });
</script>

<!-- Sits in the header (App.svelte places it in the free space), so it never covers a control. -->
<span class="cue" class:on aria-hidden="true" title="Visual cue: lit while the app plays Morse."></span>

<style>
  .cue {
    display: block;
    flex: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 1.5px solid var(--muted);
  }

  .on {
    background: var(--rx);
    border-color: var(--rx);
  }
</style>
