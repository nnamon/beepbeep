<script lang="ts">
  // A strip of figures with their names, divided by thin rules: a drill's
  // settings before it starts, its results after, the week on Progress.
  let {
    items,
    big = false,
  }: {
    items: { label: string; value: string | number; unit?: string; note?: string; tone?: '' | 'ok' | 'miss' | 'rx' | 'tx' }[];
    /** Results: larger figures. */
    big?: boolean;
  } = $props();
</script>

<dl class="readout" class:big class:four={items.length === 4}>
  {#each items as x (x.label)}
    <div>
      <dt>{x.label}</dt>
      <dd class="figure {x.tone ?? ''}"><span class="num">{x.value}</span>{#if x.unit}<span class="unit">{' '}{x.unit}</span>{/if}</dd>
      {#if x.note}<dd class="note">{x.note}</dd>{/if}
    </div>
  {/each}
</dl>

<style>
  .readout {
    display: flex;
    flex-wrap: wrap;
    gap: 1px;
    margin: 0;
    overflow: hidden;
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--line);
  }

  .readout > div {
    display: flex;
    flex: 1 1 104px;
    flex-direction: column;
    min-width: 0;
    padding: var(--s-1) var(--s-2);
    background: var(--surface);
  }

  dt,
  .note {
    color: var(--muted);
    font-size: var(--size-s);
  }

  dd {
    margin: 0;
  }

  /* A name on two lines pushes its own figure down, so the figures share the bottom line instead. */
  .readout > div:not(:has(.note)) .figure {
    margin-top: auto;
  }

  .figure {
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
    line-height: 1.3;
  }

  .big .figure {
    font-size: var(--size-big);
  }

  .unit {
    margin-left: 0.25em;
    color: var(--muted);
    font-size: var(--size-s);
    font-weight: var(--weight-regular);
  }

  .ok {
    color: var(--ok);
  }

  .miss {
    color: var(--fault);
  }

  .rx {
    color: var(--rx);
  }

  .tx {
    color: var(--signal);
  }

  @media (max-width: 600px) {
    .big .figure {
      font-size: var(--size-l);
    }

    .readout > div {
      flex-basis: 92px;
      padding: var(--s-1);
    }

    /* Four sit two by two, not three and one. */
    .four > div {
      flex-basis: 40%;
    }
  }
</style>
