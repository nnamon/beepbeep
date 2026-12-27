<script module lang="ts">
  /** `shut`: the bar that turns sound on shows. */
  export const soundGate = $state({ shut: false });
</script>

<script lang="ts">
  // iPhone and iPad: audio starts only from a tap, and the ringer switch mutes
  // web audio unless the page asks for playback. One tap here does both and
  // plays a short dit. Shows again if iOS suspends audio (a call, another app).
  import { engine, IS_IOS } from '../lib/audio/engine';
  import { settings } from '../lib/state/settings.svelte';
  import { currentLevel, playCw, trackLevels } from '../lib/train/session';
  import { nameOf } from '../lib/train/compare';

  /** The first time, the test sound is the first character to learn. */
  const first = $derived(settings.guideSeen || currentLevel().id !== trackLevels()[0]?.id ? '' : (currentLevel().added[0] ?? ''));

  let running = $state(false);

  $effect(() => {
    if (!IS_IOS) return;
    const check = () => (running = engine.ctx?.state === 'running');
    check();
    const t = setInterval(check, 700);
    return () => clearInterval(t);
  });

  $effect(() => {
    soundGate.shut = IS_IOS && !running;
  });

  /** The tap didn't start the sound. */
  let failed = $state(false);

  async function enable() {
    try {
      await engine.ensure();
    } catch {
      failed = true;
      return;
    }
    running = engine.ctx?.state === 'running';
    failed = !running;
    if (first) void playCw(first, { plain: true });
    else void engine.playText('E', { charWpm: 20, pitch: settings.pitch });
  }
</script>

{#if IS_IOS && !running}
  <div class="gate" role="status">
    <span class="short">Sound is off.</span><span class="long">{#if failed}The sound didn't start. Tap Turn sound on to try again.{:else}{first ? `Tap Turn sound on to hear ${nameOf(first)}, your first character.` : 'Tap Turn sound on to hear a test tone.'} It may play even in silent mode.{/if}</span>
    <button type="button" onclick={enable}>Turn sound on</button>
  </div>
{/if}

<style>
  .gate {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-1) var(--s-2);
    padding: var(--s-1) calc(var(--s-2) + var(--safe-right)) var(--s-1) calc(var(--s-2) + var(--safe-left));
    border-bottom: var(--hairline) solid var(--line);
    font-size: var(--size-s);
    color: var(--muted);
  }

  .short {
    display: none;
  }

  /* During a drill it is one row, so the drill keeps the screen. */
  :global(:root[data-focus]) .short {
    display: inline;
  }

  :global(:root[data-focus]) .long {
    display: none;
  }

  button {
    flex: none;
    min-height: var(--target-min);
    padding: 0 var(--s-2);
    border: var(--hairline) solid var(--signal);
    border-radius: var(--radius);
    background: var(--signal-soft);
    color: var(--ink);
    font-size: var(--size-s);
    font-weight: var(--weight-strong);
  }
</style>
