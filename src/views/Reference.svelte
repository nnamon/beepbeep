<script lang="ts">
  // Character reference: each character's rhythm drawn to scale, with audio.
  // Hidden in LICW strict mode.
  import RhythmView from '../ui/RhythmView.svelte';
  import { buildSchedule } from '../lib/morse/schedule';
  import { LETTER_TOKENS, DIGIT_TOKENS, displayToken, isProsign, patternOf, signName } from '../lib/morse/code';
  import { strict } from '../lib/state/settings.svelte';
  import { href } from '../lib/state/router.svelte';
  import { onDestroy } from 'svelte';
  import Button from '../ui/Button.svelte';
  import Icon from '../ui/Icon.svelte';
  import { engine } from '../lib/audio/engine';
  import { encodePart } from '../lib/util/path';
  import Segmented from '../ui/Segmented.svelte';
  import { currentLevel, playCw, receiveSpeeds, wait } from '../lib/train/session';
  import { textTokens } from '../lib/util/text';

  const GROUPS = [
    { name: 'Letters', tokens: LETTER_TOKENS },
    { name: 'Numbers', tokens: DIGIT_TOKENS },
    { name: 'Punctuation', tokens: ['.', ',', '?', '/', "'", '-', '(', ')', ':', '@'] },
    { name: 'Prosigns', tokens: ['<AR>', '<SK>', '<BT>', '<KN>', '<BK>', '<AS>'] },
  ];
  // One shared scale: the longest character (a 5-dah number) sets the width.
  // Each row holds characters learners often take for each other.
  const ALIKE = [
    { name: 'One dit or dah more', tokens: ['E', 'I', 'S', 'H', '5', 'T', 'M', 'O'] },
    { name: 'The same pattern in reverse', tokens: ['A', 'N', 'D', 'U', 'B', 'V', 'G', 'W', 'F', 'L', 'Q', 'Y'] },
    { name: 'Alike at the start or the end', tokens: ['K', 'R', 'C', 'Y', 'P', 'X', 'J', '1', '6', 'B'] },
  ];
  let show = $state<'all' | 'lesson' | 'pairs'>('all');
  const groups = $derived.by(() => {
    if (show === 'pairs') return ALIKE;
    if (show === 'all') return GROUPS;
    const known = new Set(currentLevel().known);
    return GROUPS.map((g) => ({ ...g, tokens: g.tokens.filter((t) => known.has(t)) })).filter((g) => g.tokens.length);
  });
  /** The last two characters pressed, to hear one after the other. */
  let two = $state<string[]>([]);
  const both = $derived(two.length === 2 && two.every((t) => currentLevel().known.includes(t)));
  let run = 0;
  function press(t: string) {
    run++;
    engine.stopAll();
    if (two[two.length - 1] !== t) two = [...two.filter((x) => x !== t), t].slice(-2);
    void playCw(t, { charWpm: 20, plain: true });
  }
  function clear() {
    run++;
    engine.stopAll();
    two = [];
  }
  async function hearBoth() {
    const mine = ++run;
    engine.stopAll();
    for (const t of two) {
      await (await playCw(t, { charWpm: 20, plain: true })).done;
      if (mine !== run) return;
      await wait(400);
      if (mine !== run) return;
    }
  }
  onDestroy(() => {
    run++;
    engine.stopAll();
  });
  /** Any text of yours, a word to a row, drawn once it has been played. */
  let typed = $state('');
  let drawn = $state<string[]>([]);
  const wpm = $derived(receiveSpeeds().charWpm);
  /** What of it has a Morse pattern. */
  const playable = $derived(textTokens(typed.toUpperCase()).filter((t) => t === ' ' || patternOf(t)).join('').trim());
  function hearText(e: SubmitEvent) {
    e.preventDefault();
    if (!playable) return;
    run++;
    engine.stopAll();
    drawn = playable.split(/\s+/);
    void playCw(playable, { plain: true });
  }
  const words = $derived(drawn.map((w) => buildSchedule(w, { charWpm: wpm, leadIn: 0, tail: 0 })));

  const marksOf = (t: string) => buildSchedule(t, { charWpm: 20, leadIn: 0, tail: 0 }).marks;
  const zero = buildSchedule('0', { charWpm: 20, leadIn: 0, tail: 0 }).marks;
  const span = zero[zero.length - 1].end - zero[0].start;
</script>

<section class="ref">
  <a class="back" href={href('practice')}><Icon name="back" size={18} /> Practice</a>
  <h1>Character reference</h1>
  {#if strict()}
    <p class="muted">The character reference is hidden in LICW strict mode. Turn strict mode off in <a href={href('settings')}>Settings</a> to view it.</p>
  {:else}
    <form class="any" onsubmit={hearText}>
      <label><span class="label">Hear any text</span><input class="mono" bind:value={typed} maxlength="60" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="CQ DE 9V1NE" /></label>
      <Button type="submit" disabled={!playable}>Play</Button>
    </form>
    {#if words.length}
      <div class="mine"><RhythmView rows={words.map((s) => ({ label: '', marks: s.marks, chars: s.chars, tone: 'rx' as const }))} labelWidth={0} unit={1.2 / wpm} /></div>
      <p class="muted small">It plays at your receiving speeds and is drawn without the extra space between characters.</p>
    {/if}
    <p class="muted small">Each rhythm is drawn to scale at 20 wpm. Press a character to hear it. Press two to compare them.</p>
    <Segmented label="Show" bind:value={show} options={[{ value: 'all', label: 'All' }, { value: 'lesson', label: 'Your lesson' }, { value: 'pairs', label: 'Easily confused' }]} />
    {#if show === 'pairs'}<p class="muted small">These sound alike or are the same pattern in reverse.</p>{/if}
    {#if two.length}
    <div class="two">
      {#if two.length === 2}
        <p><span class="mono">{displayToken(two[0])}</span> and <span class="mono">{displayToken(two[1])}</span></p>
        <Button onclick={hearBoth}>Hear both</Button>
        {#if both}<Button href={href('practice', 'pair', encodePart(two[0]), encodePart(two[1]))}>Tell them apart</Button>
        {:else}<p class="muted small">To practise telling these characters apart, choose 2 characters from your current lesson.</p>{/if}
      {:else}
        <p class="muted">You chose {displayToken(two[0])}. Press another character to compare them.</p>
      {/if}
      <Button kind="quiet" onclick={clear}>Clear</Button>
    </div>
    {/if}
    {#each groups as g (g.name)}
      <h2>{g.name}</h2>
      <ul class="grid">
        {#each g.tokens as t (t)}
          <li>
            <button type="button" class="char" class:on={two.includes(t)} onclick={() => press(t)} aria-label="Play {displayToken(t)}{signName(t) ? `, ${signName(t)}` : ''}">
              <span class="mono tok" class:prosign={isProsign(t)}>{displayToken(t)}</span>
              <span class="bars">
                <RhythmView rows={[{ label: '', marks: marksOf(t) }]} labelWidth={0} height={10} fixedSpan={span} />
              </span>
              {#if signName(t)}<span class="sign muted">{signName(t)}</span>{/if}
            </button>
          </li>
        {/each}
      </ul>
    {/each}
  {/if}
</section>

<style>
  .ref {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .small {
    font-size: var(--size-s);
  }

  .any {
    display: flex;
    align-items: flex-end;
    gap: var(--s-1);
    max-width: 480px;
  }

  .any label {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .any input {
    width: 100%;
    min-height: var(--target);
    padding: 0 var(--s-1);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    text-transform: uppercase;
  }

  .mine {
    padding: var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--well);
  }

  .grid {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 0 var(--s-3);
  }

  .back {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: 0.3em;
    min-height: var(--target-min);
    color: var(--muted);
    text-decoration: none;
  }

  /* Stays in view while you look for the second character. */
  .two {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
    min-height: calc(var(--target) + var(--s-2));
    border-bottom: var(--hairline) solid var(--line);
    background: var(--bg);
  }

  .char.on {
    border-bottom-color: var(--ink);
    background: var(--surface-2);
  }

  .char {
    width: 100%;
    display: grid;
    grid-template-columns: 3ch 1fr;
    align-items: center;
    gap: var(--s-2);
    min-height: var(--target);
    border: 0;
    border-bottom: var(--hairline) solid var(--line);
    background: transparent;
    text-align: left;
    padding: var(--s-half) 0;
  }

  .char:hover .tok {
    color: var(--signal);
  }

  .tok {
    font-size: var(--size-l);
  }

  .sign {
    grid-column: 2;
    font-size: var(--size-s);
    line-height: 1.2;
  }

  .bars {
    display: block;
    padding-right: var(--s-1);
  }
</style>
