<script lang="ts">
  // The whole course in teaching order: the characters you know, the ones this
  // lesson adds, and what is still to come.
  import { currentLevel, trackLevels } from '../lib/train/session';
  import { displayToken, isProsign } from '../lib/morse/code';

  const level = $derived(currentLevel());
  const all = $derived(trackLevels().flatMap((l) => l.added));
</script>

<div class="course-strip">
  <span class="row"><span class="label">Characters known</span><span><span class="num strong">{level.known.length}</span> of <span class="num">{all.length}</span></span></span>
  <span class="cells mono" aria-hidden="true">
    {#each all as t (t)}<span class:known={level.known.includes(t)} class:now={level.added.includes(t)}><span class:prosign={isProsign(t)}>{displayToken(t)}</span></span>{/each}
  </span>
</div>

<style>
  .course-strip {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .row {
    display: flex;
    justify-content: space-between;
    color: var(--muted);
    font-size: var(--size-s);
  }

  .strong {
    color: var(--ink);
    font-weight: var(--weight-strong);
  }

  .cells {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(26px, 1fr));
    gap: 2px;
    font-size: var(--size-xs);
    line-height: 1;
  }

  .cells > span {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 26px;
    border: var(--hairline) solid var(--line);
    border-radius: 2px;
    color: var(--muted);
  }

  .cells .known {
    border-color: transparent;
    background: var(--ok-soft);
    color: var(--ink);
  }

  .cells .now {
    border-color: var(--ink);
    background: none;
    color: var(--ink);
    font-weight: var(--weight-strong);
  }

  @media (max-width: 860px) {
    .cells {
      display: none;
    }
  }
</style>
