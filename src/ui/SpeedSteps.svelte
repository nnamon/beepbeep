<script lang="ts">
  // The receiving speeds, changed where a drill starts, and a word when band
  // conditions are on, so a noisy round is never a surprise.
  import Icon from './Icon.svelte';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
  import { courseSpeedsInUse, receiveSpeeds } from '../lib/train/session';
  import { listed } from '../lib/util/list';

  let { overall = true }: { overall?: boolean } = $props();

  const now = $derived(receiveSpeeds());
  const locked = $derived(courseSpeedsInUse());
  const band = $derived([settings.noise && 'noise', settings.qsb && 'fading', settings.qrm && 'interference', settings.qrn && 'static crashes'].filter((x): x is string => !!x));

  function chars(d: number) {
    settings.charWpm = Math.max(5, Math.min(45, settings.charWpm + d));
    settings.effectiveWpm = Math.min(settings.effectiveWpm, settings.charWpm);
  }
  function whole(d: number) {
    settings.effectiveWpm = Math.max(3, Math.min(settings.charWpm, settings.effectiveWpm + d));
  }
</script>

{#snippet stepper(label: string, name: string, v: number, min: number, max: number, by: (d: number) => void)}
  <div class="one">
    <span class="label">{label}</span>
    <div class="set" role="group" aria-label={label}>
      {#if !locked}<button type="button" aria-label="Slower {name}" disabled={v <= min} onclick={() => by(-1)}><Icon name="minus" size={18} /></button>{/if}
      <span class="v" role="status"><span class="num">{v}</span> wpm</span>
      {#if !locked}<button type="button" aria-label="Faster {name}" disabled={v >= max} onclick={() => by(1)}><Icon name="plus" size={18} /></button>{/if}
    </div>
  </div>
{/snippet}

<div class="speeds">
  {@render stepper('Character speed', 'characters', now.charWpm, 5, 45, chars)}
  {#if overall}{@render stepper('Overall speed', 'overall', now.effectiveWpm, 3, settings.charWpm, whole)}{/if}
</div>
{#if locked}<p class="muted small">Your lesson sets these speeds. You can choose your own in <a href={href('settings')}>Settings</a>.</p>{/if}
{#if band.length}<p class="muted small">Band conditions are on: {listed(band)}. You can change them in <a href={href('settings')}>Settings</a>.</p>{/if}

<style>
  .speeds {
    display: flex;
    flex-wrap: wrap;
    gap: 1px;
    align-self: flex-start;
    width: 100%;
    max-width: 480px;
    overflow: hidden;
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--line);
  }

  .one {
    flex: 1 1 148px;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: var(--s-1) 0 0;
    background: var(--surface);
  }

  .set {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: var(--target);
  }

  .v {
    flex: 1;
    text-align: center;
    color: var(--muted);
    font-size: var(--size-s);
    white-space: nowrap;
  }

  .v .num {
    color: var(--ink);
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--target);
    height: var(--target);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
  }

  button:hover:not(:disabled) {
    background: var(--surface-2);
  }

  button:disabled {
    opacity: 0.35;
  }

  .small {
    font-size: var(--size-s);
  }

  p.small {
    font-size: var(--size-m);
  }
</style>
