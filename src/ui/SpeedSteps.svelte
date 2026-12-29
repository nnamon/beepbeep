<script lang="ts">
  // The receiving speeds, changed where a drill starts, and a word when band
  // conditions are on, so a noisy round is never a surprise.
  import Stepper from './Stepper.svelte';
  import Steppers from './Steppers.svelte';
  import { engine } from '../lib/audio/engine';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
  import { courseSpeedsInUse, playCw, receiveSpeeds } from '../lib/train/session';
  import { listed } from '../lib/util/list';

  let { overall = true }: { overall?: boolean } = $props();

  const now = $derived(receiveSpeeds());
  const locked = $derived(courseSpeedsInUse());
  const band = $derived([settings.noise && 'noise', settings.qsb && 'fading', settings.qrm && 'interference', settings.qrn && 'static crashes'].filter((x): x is string => !!x));

  function chars(d: number) {
    settings.charWpm = Math.max(5, Math.min(45, settings.charWpm + d));
    settings.effectiveWpm = Math.min(settings.effectiveWpm, settings.charWpm);
  }
  function hear() {
    engine.stopAll();
    void playCw('PARIS', { charWpm: now.charWpm, effectiveWpm: overall ? now.effectiveWpm : now.charWpm, plain: true });
  }
  function whole(d: number) {
    settings.effectiveWpm = Math.max(3, Math.min(settings.charWpm, settings.effectiveWpm + d));
  }
</script>

<Steppers onhear={hear}>
  <Stepper label="Character speed" name="characters" value={now.charWpm} min={5} max={45} {locked} onstep={chars} />
  {#if overall}<Stepper label="Overall speed" name="overall" value={now.effectiveWpm} min={3} max={settings.charWpm} {locked} onstep={whole} />{/if}
</Steppers>
{#if overall && !locked}<p class="muted small">A lower overall speed leaves more time between characters.</p>{/if}
{#if locked}<p class="muted small">Your lesson sets these speeds. You can choose your own in <a href={href('settings')}>Settings</a>.</p>{/if}
{#if band.length}<p class="muted small">Band conditions are on: {listed(band)}. You can change them in <a href={href('settings')}>Settings</a>.</p>{/if}

<style>
  .small {
    font-size: var(--size-s);
  }
</style>
