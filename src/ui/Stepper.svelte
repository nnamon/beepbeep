<script lang="ts">
  // One speed with a minus and a plus: the same control wherever a speed is
  // chosen. Several sit side by side in a `Steppers` row.
  import Icon from './Icon.svelte';

  let {
    label,
    name,
    value,
    min,
    max,
    locked = false,
    onstep,
  }: {
    label: string;
    /** What gets faster or slower, for the buttons' names: "characters". */
    name: string;
    value: number;
    min: number;
    max: number;
    /** The lesson sets it: only the figure shows. */
    locked?: boolean;
    onstep: (d: number) => void;
  } = $props();
</script>

<div class="one">
  <span class="label">{label}</span>
  <div class="set" role="group" aria-label={label}>
    {#if !locked}<button type="button" aria-label="Slower {name}" disabled={value <= min} onclick={() => onstep(-1)}><Icon name="minus" size={18} /></button>{/if}
    <span class="v" role="status"><span class="num">{value}</span> wpm</span>
    {#if !locked}<button type="button" aria-label="Faster {name}" disabled={value >= max} onclick={() => onstep(1)}><Icon name="plus" size={18} /></button>{/if}
  </div>
</div>

<style>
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
</style>
