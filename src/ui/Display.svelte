<script lang="ts">
  // A drill's display: the sunken surface where the thing you hear, type or
  // send shows large. What it is goes in the top corners, buttons stay outside.
  import type { Snippet } from 'svelte';

  let {
    label = '',
    meta = '',
    tone = '',
    live = false,
    align = 'center',
    tall = true,
    children,
    foot,
  }: {
    /** What the display shows now: "Listen", "Your copy", "Received". */
    label?: string;
    /** A measurement in the other corner: speed, pitch. */
    meta?: string;
    /** Colours the label and the edge: receiving, sending, right, missed. */
    tone?: '' | 'rx' | 'tx' | 'ok' | 'miss';
    /** Lights the lamp by the label while something is being sent or received. */
    live?: boolean;
    align?: 'center' | 'start';
    tall?: boolean;
    children?: Snippet;
    /** Along the bottom edge: the tape, or a rhythm. */
    foot?: Snippet;
  } = $props();
</script>

<div class="display {tone}" class:tall>
  {#if label || meta}
    <div class="edge">
      <span class="what label">{#if tone === 'rx' || tone === 'tx'}<span class="lamp" class:live aria-hidden="true"></span>{/if}{label}</span>
      {#if meta}<span class="num">{meta}</span>{/if}
    </div>
  {/if}
  <div class="face" class:start={align === 'start'}>{@render children?.()}</div>
  {#if foot}<div class="foot">{@render foot()}</div>{/if}
</div>

<style>
  .display {
    --tone: var(--line);
    --tone-soft: transparent;

    display: flex;
    flex-direction: column;
    min-width: 0;
    border: var(--hairline) solid var(--line);
    border-top: 2px solid var(--tone);
    border-radius: var(--radius);
    background: var(--well);
    transition: border-color var(--transition);
  }

  .rx {
    --tone: var(--rx);
    --tone-soft: var(--rx-soft);
  }

  .tx {
    --tone: var(--signal);
    --tone-soft: var(--signal-soft);
  }

  .ok {
    --tone: var(--ok);
  }

  .miss {
    --tone: var(--fault);
  }

  .edge {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
    min-height: var(--s-4);
    padding: 0 var(--s-2);
    border-bottom: var(--hairline) solid var(--line);
    background: var(--surface);
    color: var(--muted);
    font-size: var(--size-s);
  }

  .what {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-weight: var(--weight-strong);
    transition: color var(--transition);
  }

  .rx .what,
  .tx .what,
  .ok .what,
  .miss .what {
    color: var(--tone);
  }

  .lamp {
    flex: none;
    width: 9px;
    height: 9px;
    border: 1.5px solid var(--tone);
    border-radius: 50%;
  }

  /* Steady while it plays: a lamp that kept time with the sound would give the rhythm away. */
  .lamp.live {
    background: var(--tone);
    outline: 3px solid var(--tone-soft);
  }

  .face {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--s-1);
    min-width: 0;
    padding: var(--s-2);
    text-align: center;
  }

  .face.start {
    align-items: stretch;
    justify-content: flex-start;
    text-align: left;
  }

  .tall .face {
    min-height: 200px;
  }

  /* On a computer the drill is the screen: the display takes a good part of its height. */
  @media (min-width: 861px) and (min-height: 700px) {
    .tall .face {
      min-height: clamp(240px, 38dvh, 440px);
    }

    .edge {
      min-height: var(--s-5);
      padding: 0 var(--s-3);
    }

    .foot {
      padding: var(--s-3);
    }
  }

  .foot {
    padding: var(--s-2);
    border-top: var(--hairline) solid var(--line);
  }

  @media (max-width: 600px) {
    .tall .face {
      min-height: 96px;
      padding-bottom: var(--s-2);
    }
  }

  @media (orientation: landscape) and (max-height: 500px) {
    .tall .face {
      min-height: 72px;
      padding-bottom: var(--s-1);
    }
  }
</style>
