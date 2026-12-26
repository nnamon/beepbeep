<script lang="ts">
  // Your station's details, the same boxes wherever a QSO asks for them.
  import { settings } from '../lib/state/settings.svelte';

  let { skcc = false }: { skcc?: boolean } = $props();
</script>

<div class="station">
  <label><span class="label">Callsign</span><input class="mono" bind:value={settings.you.call} autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="9V1NE" /></label>
  <label><span class="label">Name</span><input class="mono" bind:value={settings.you.name} autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="SAM" /></label>
  <label class="wide"><span class="label">Location (QTH)</span><input class="mono" bind:value={settings.you.qth} autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="SINGAPORE" /></label>
  <label class="wide"><span class="label">Region: state, province or country (optional)</span><input class="mono" bind:value={settings.you.state} autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="NSW, ON, JAPAN" /></label>
  {#if skcc}<label class="wide"><span class="label">SKCC (Straight Key Century Club) member number (optional)</span><input class="mono" bind:value={settings.you.skcc} autocapitalize="characters" autocomplete="off" spellcheck="false" /></label>{/if}
</div>

<style>
  .station {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: end;
    gap: var(--s-1) var(--s-2);
    width: 100%;
    max-width: 560px;
  }

  .wide {
    grid-column: 1 / -1;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  input {
    width: 100%;
    min-height: var(--target);
    padding: 0 var(--s-1);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--size-field);
    text-transform: uppercase;
  }
</style>
