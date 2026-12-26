<script lang="ts">
  let {
    value = $bindable(0),
    min,
    max,
    step = 1,
    label,
    unit = '',
    format,
    least,
    limit,
    onchange,
    onrelease,
  }: {
    value?: number;
    min: number;
    max: number;
    step?: number;
    label: string;
    unit?: string;
    format?: (v: number) => string;
    /** The lowest value allowed, if higher than `min`, for the same reason as `limit`. */
    least?: number;
    /** The highest value allowed now, if lower than `max`: the scale stays the same, so 2 sliders line up. */
    limit?: number;
    onchange?: (v: number) => void;
    /** Let go, or a key press done: the value is the one chosen. */
    onrelease?: (v: number) => void;
  } = $props();
  const now = $derived(Math.max(least ?? min, Math.min(value, limit ?? max)));
  const id = `s-${Math.random().toString(36).slice(2, 8)}`;
</script>

<div class="slider">
  <div class="top">
    <label for={id}>{label}</label>
    <span class="val"><span class:num={!format}>{format ? format(now) : now}</span>{#if unit}<span class="unit">{unit}</span>{/if}</span>
  </div>
  <div class="rail" style:--at={(now - min) / (max - min)}>
  <input {id} type="range" {min} {max} {step} bind:value={() => now, (v) => (value = Math.max(least ?? min, Math.min(v, limit ?? max)))}
    oninput={(e) => {
      // Dragged past the limit, the handle goes back to it.
      e.currentTarget.value = String(now);
      onchange?.(now);
    }}
    onchange={() => onrelease?.(now)}
  />
  </div>
</div>

<style>
  .slider {
    display: flex;
    flex-direction: column;
  }

  .top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }

  .val {
    white-space: nowrap;
  }

  .unit {
    color: var(--muted);
    font-size: var(--size-s);
    margin-left: 0.3em;
  }

  /* The track stays thin; the whole row height can be dragged. */
  .rail {
    --thumb: 22px;

    position: relative;
    display: flex;
  }

  .rail::before,
  .rail::after {
    content: '';
    position: absolute;
    top: 50%;
    left: 0;
    width: 100%;
    height: 4px;
    margin-top: -2px;
    border-radius: 2px;
    background: var(--line-strong);
    pointer-events: none;
  }

  /* From the left to the middle of the handle. */
  .rail::after {
    width: calc(var(--thumb) / 2 + (100% - var(--thumb)) * var(--at));
    background: var(--ink);
  }

  input {
    position: relative;
    z-index: 1;
    width: 100%;
    min-height: var(--target-min);
    margin: 0;
    appearance: none;
    background: transparent;
    cursor: pointer;
  }

  input::-webkit-slider-thumb {
    width: var(--thumb);
    height: var(--thumb);
    border: 3px solid var(--bg);
    border-radius: 50%;
    background: var(--ink);
    appearance: none;
  }

  input::-moz-range-thumb {
    box-sizing: border-box;
    width: var(--thumb);
    height: var(--thumb);
    border: 3px solid var(--bg);
    border-radius: 50%;
    background: var(--ink);
  }
</style>
