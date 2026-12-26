<script lang="ts">
  // Before a drill, where there is room: the characters it can play, each one
  // a key that sounds it. It says which are new without drawing their rhythm.
  import { onDestroy } from 'svelte';
  import { engine } from '../lib/audio/engine';
  import { displayToken, isProsign } from '../lib/morse/code';
  import { nameOf } from '../lib/train/compare';
  import { currentLevel, playCw } from '../lib/train/session';

  let { chars }: { chars: readonly string[] } = $props();
  const fresh = $derived(currentLevel().added);
  let on = $state('');
  let turn = 0;

  async function hear(t: string) {
    const me = ++turn;
    engine.stopAll();
    on = t;
    await (await playCw(t, { plain: true })).done;
    if (me === turn) on = '';
  }
  onDestroy(() => {
    turn++;
  });
</script>

<div class="heard">
  <p>Characters in this drill <span class="muted">Press one to hear it.</span></p>
  <ul>
    {#each chars as t (t)}
      <li><button type="button" class="mono" class:fresh={fresh.includes(t)} class:on={on === t} onclick={() => hear(t)} aria-label="Hear {nameOf(t)}{fresh.includes(t) ? ', new in this lesson' : ''}"><span class:prosign={isProsign(t)}>{displayToken(t)}</span></button></li>
    {/each}
  </ul>
</div>

<style>
  .heard {
    padding-top: var(--s-2);
    border-top: var(--hairline) solid var(--line);
  }

  p {
    font-size: var(--size-s);
    font-weight: var(--weight-strong);
  }

  p .muted {
    margin-left: var(--s-1);
    font-weight: var(--weight-regular);
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-half);
    margin: var(--s-1) 0 0;
    padding: 0;
    list-style: none;
  }

  button {
    min-width: var(--target);
    height: var(--target);
    padding: 0 var(--s-half);
    border: var(--hairline) solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--bg);
    font-size: var(--size-l);
    transition: border-color var(--transition), background-color var(--transition);
  }

  button:hover {
    border-color: var(--ink);
  }

  /* New in this lesson: heavier, with a line under it. */
  .fresh {
    border-bottom-width: 3px;
    font-weight: var(--weight-strong);
  }

  .on {
    border-color: var(--rx);
    background: var(--rx-soft);
    color: var(--rx);
  }

  .prosign {
    text-decoration: overline;
  }
</style>
