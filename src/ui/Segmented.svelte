<script lang="ts" generics="T extends string | number">
  // A row of choices that works like a set of radio buttons: one tab stop (the
  // chosen option), arrow keys move the choice, Home and End jump to the ends.
  let {
    options,
    value = $bindable(),
    label,
    onchange,
  }: {
    options: { value: T; label: string }[];
    value: T;
    label: string;
    onchange?: (v: T) => void;
  } = $props();

  let group: HTMLDivElement;

  // The option in the tab order: the chosen one, or the first if none is chosen.
  const stop = $derived(options.some((o) => o.value === value) ? value : options[0]?.value);

  function choose(v: T) {
    value = v;
    onchange?.(v);
  }

  function onkeydown(e: KeyboardEvent) {
    const i = options.findIndex((o) => o.value === stop);
    const n = options.length;
    let to: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + n) % n;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = n - 1;
    else return;
    // Alt+arrows change the receive speed everywhere; leave them alone.
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (options[to].value !== value) choose(options[to].value);
    group.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus();
  }
</script>

<div class="seg" class:many={options.length > 3} class:five={options.length === 5} role="radiogroup" aria-label={label} bind:this={group}>
  {#each options as o (o.value)}
    <button
      type="button"
      role="radio"
      aria-checked={value === o.value}
      tabindex={o.value === stop ? 0 : -1}
      class:on={value === o.value}
      onclick={() => choose(o.value)}
      {onkeydown}
    >
      {o.label}
    </button>
  {/each}
</div>

<style>
  .seg {
    display: inline-flex;
    align-self: flex-start;
    max-width: 100%;
    flex-wrap: wrap;
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    padding: 2px;
    gap: 2px;
  }

  button {
    min-height: var(--target-min);
    padding: 0 var(--s-2);
    border: 0;
    border-radius: 2px;
    background: transparent;
    color: var(--muted);
    font-size: var(--size-s);
  }

  button:hover {
    color: var(--ink);
  }

  .on {
    background: var(--surface-2);
    color: var(--ink);
    font-weight: var(--weight-strong);
    box-shadow: inset 0 -2px 0 var(--ink);
  }

  /* Many choices on a phone: each row is filled, so no row looks cut short. */
  @media (max-width: 600px) {
    .seg {
      width: 100%;
    }

    button {
      flex: 1 1 auto;
    }

    .many {
      padding: 0;
      gap: 1px;
      overflow: hidden;
      background: var(--line);
    }

    .many button {
      flex: 1 1 auto;
      padding: 0 var(--s-1);
      border-radius: 0;
      background: var(--bg);
    }

    .many button:focus-visible {
      outline-offset: -2px;
    }

    /* Five choices: three above two, never one alone on a row. */
    .five {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
    }

    .five button {
      grid-column: span 2;
    }

    .five button:nth-child(n + 4) {
      grid-column: span 3;
    }

    .many .on {
      background: var(--surface-2);
    }
  }
</style>
