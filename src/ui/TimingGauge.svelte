<script lang="ts">
  // One measurement of your sending against its aim: a scale from half the aim
  // to one and a half times it, the range the timing note accepts shaded, and a
  // needle where you are. The numbers stay beside it.
  let {
    label,
    value,
    aim,
    low,
    high,
    unit = '',
    digits = 1,
    none = 'none sent',
  }: { label: string; value: number | null; aim: number; low: number; high: number; unit?: string; digits?: number; none?: string } = $props();

  const at = (v: number) => Math.max(0, Math.min(100, (v / aim - 0.5) * 100));
  const good = $derived(value !== null && value >= low && value <= high);
</script>

<div class="gauge">
  <span class="name">{label}</span>
  <span class="value">
    {#if value === null}<span class="muted">{none}</span>{:else}<strong class="num">{value.toFixed(digits)}</strong>{unit ? ` ${unit}` : ''}{/if}<span class="muted">, aim {aim.toFixed(aim === 1 ? 1 : 0)}</span>
  </span>
  <div class="scale" aria-hidden="true">
    <span class="zone" style:left="{at(low)}%" style:right="{100 - at(high)}%"></span>
    <span class="aim"></span>
    {#if value !== null}<span class="needle" class:good style:left="{at(value)}%"></span>{/if}
  </div>
</div>

<style>
  .gauge {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--s-half) var(--s-1);
    font-size: var(--size-s);
  }

  .name {
    color: var(--muted);
  }

  .value strong {
    font-size: var(--size-m);
  }

  .scale {
    grid-column: 1 / -1;
    position: relative;
    height: 12px;
    background: var(--well);
    border: var(--hairline) solid var(--line);
    border-radius: 2px;
  }

  .zone {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--ok-soft);
  }

  .aim {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: 1px;
    background: var(--ok);
  }

  .needle {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 4px;
    margin-left: -2px;
    border-radius: 1px;
    background: var(--fault);
    transition: left var(--transition);
  }

  .needle.good {
    background: var(--ok);
  }
</style>
