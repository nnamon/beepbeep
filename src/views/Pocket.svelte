<script lang="ts">
  import { onMount } from 'svelte';
  import { go, route, href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';
  import { speedShort } from '../lib/train/classes';
  import { currentLevel, laterStage, receiveSpeeds, trackLevels } from '../lib/train/session';
  import { nameOf } from '../lib/train/compare';
  import { listed } from '../lib/util/list';
  import { CHUNKS, COMMON_WORDS, QSO_WORDS, usesOnly, wordsFromKnown } from '../lib/train/words';
  import { getKv, setKv } from '../lib/state/db';
  import { customSetOf } from '../lib/state/records';
  import { ALL_TOKENS, DIGIT_TOKENS, LETTER_TOKENS, displayToken, isProsign } from '../lib/morse/code';
  import { items } from '../lib/train/generate';
  import { mulberry32 } from '../lib/util/random';
  import { engine } from '../lib/audio/engine';
  import Button from '../ui/Button.svelte';
  import SpeedSteps from '../ui/SpeedSteps.svelte';
  import Icon from '../ui/Icon.svelte';
  import PocketRound from './PocketRound.svelte';
  import PocketListen from './PocketListen.svelte';

  const sub = $derived(route.path[1] ?? '');
  /** Start was pressed here, so the round begins at once. A link to a round, or a reload, waits for its own Start. */
  let now = $state(false);
  $effect(() => {
    if (sub !== 'round') now = false;
  });
  const stageId = $derived(route.path[2] ?? 'characters');
  const level = $derived(currentLevel());
  const known = $derived(new Set(level.known));
  const levels = $derived(trackLevels());
  /** A stage past the lessons (BC3 and later): every character, and no lesson to move between. */
  const later = $derived(laterStage());
  const idx = $derived(levels.findIndex((l) => l.id === level.id));

  function step(d: number) {
    settings.level[settings.track] = levels[Math.max(0, Math.min(levels.length - 1, idx + d))].id;
  }

  let custom = $state<{ chars: string[]; words: string[] }>({ chars: [], words: [] });
  let wordsText = $state('');

  const size = $derived(new Set([...custom.chars, ...wordsText.toUpperCase().split(/[\s,]+/).filter(Boolean)]).size);
  /** "3 characters and 2 words", leaving out what there is none of. */
  const chose = $derived.by(() => {
    const c = new Set(custom.chars).size;
    const w = size - c;
    return [c && `${c} ${c === 1 ? 'character' : 'characters'}`, w && `${w} ${w === 1 ? 'word' : 'words'}`].filter(Boolean).join(' and ');
  });
  let speedsOpen = $state(false);
  onMount(async () => {
    // A stored set of the wrong shape reads as empty lists.
    custom = customSetOf(await getKv('pocket.custom', null).catch(() => null));
    wordsText = custom.words.join(' ');
  });

  /** Whether enough of these can be made from these characters for a round (PocketRound asks for 2 different ones). */
  function enough(kind: 'callsigns' | 'phrases', chars: Set<string>): boolean {
    return new Set(items(mulberry32(7), kind, chars, 80).filter((x) => usesOnly(x, chars))).size >= 2;
  }

  // A round needs at least two different things to ask.
  const ROUNDS = $derived([
    { id: 'characters', name: 'Characters', count: level.known.length, unit: 'characters', note: level.name },
    { id: 'chunks', name: 'Short combinations', count: wordsFromKnown(CHUNKS, known).length, unit: 'combinations', note: 'Copy short combinations of characters, such as CQ, DE, 5NN and ING.' },
    { id: 'words', name: 'Words', count: wordsFromKnown([...QSO_WORDS, ...COMMON_WORDS], known).length, unit: 'words', note: 'Copy everyday words and common radio words.' },
    { id: 'callsigns', name: 'Callsigns', count: enough('callsigns', known) ? null : 0, unit: '', note: 'Copy practice callsigns made with real prefixes.' },
    { id: 'phrases', name: 'Phrases', count: enough('phrases', known) ? null : 0, unit: '', note: 'Copy full lines from a QSO (a contact between two stations).' },
    { id: 'custom', name: 'Custom', count: size, unit: 'chosen', note: 'Practise the characters and words you choose.' },
  ]);

  /** The first lesson with enough characters for a round of these. */
  function opensAt(id: string): string {
    const list = id === 'chunks' ? CHUNKS : [...QSO_WORDS, ...COMMON_WORDS];
    const l = levels.find((x) => (id === 'callsigns' || id === 'phrases' ? enough(id, new Set(x.known)) : wordsFromKnown(list, new Set(x.known)).length >= 2));
    return l ? `Opens at ${l.name}` : 'Needs a later lesson';
  }

  function toggle(t: string) {
    custom.chars = custom.chars.includes(t) ? custom.chars.filter((c) => c !== t) : [...custom.chars, t];
    void save();
  }

  /** The browser could not keep the last change. */
  let unsaved = $state(false);

  function preset(chars: readonly string[]) {
    custom.chars = [...chars];
    void save();
  }

  async function save() {
    custom.words = wordsText.toUpperCase().split(/[\s,]+/).filter(Boolean).slice(0, 200);
    unsaved = !(await setKv('pocket.custom', $state.snapshot(custom)).then(() => true).catch(() => false));
  }
</script>

{#if sub === 'round'}
  {#key stageId}<PocketRound stage={stageId} customSet={custom} {now} />{/key}
{:else if sub === 'listen'}
  <PocketListen />
{:else if sub === 'custom'}
  <section class="custom">
    <div class="head">
      <a class="back" href={href('pocket')} aria-label="Back to Pocket"><Icon name="back" size={18} /></a>
      <h1>Custom set</h1>
      <Button kind="primary" disabled={size < 2} onclick={() => ((now = true), go('pocket', 'round', 'custom'))}>Start a round</Button>
    </div>
    <p class="muted" role="status">{size < 2 ? 'Choose at least 2 different characters or words to start a round.' : `You chose ${chose}.`}{unsaved ? " Your changes couldn't be saved. You can still use them until you close BeepBeep." : ''}</p>
    <h3>Characters</h3>
    <div class="presets">
      <Button onclick={() => preset(level.known)}>Your lesson's characters</Button>
      <Button onclick={() => preset(LETTER_TOKENS)}>Letters</Button>
      <Button onclick={() => preset(DIGIT_TOKENS)}>Numbers</Button>
      <Button kind="quiet" disabled={!custom.chars.length} onclick={() => preset([])}>Clear characters</Button>
    </div>
    <div class="grid" role="group" aria-label="Characters in the set">
      {#each ALL_TOKENS.filter((t) => t !== '<HH>' && t !== '_' && t !== '!' && t !== '"' && t !== ';') as t (t)}
        <button
          type="button"
          class="chip mono"
          class:on={custom.chars.includes(t)}
          aria-pressed={custom.chars.includes(t)}
          onclick={() => toggle(t)}><span class:prosign={isProsign(t)}>{displayToken(t)}</span></button
        >
      {/each}
    </div>
    <label class="words">
      <h3>Words</h3>
      <textarea
        class="mono"
        rows="4"
        bind:value={wordsText}
        oninput={save}
        autocapitalize="characters"
        spellcheck="false"
        placeholder="CQ HELLO RADIO"
      ></textarea>
    </label>
  </section>
{:else}
  <section class="home">
    <div class="head">
      <h1>Pocket</h1>
      <div class="lesson">
        <span class="muted">{settings.track === 'licw' ? 'LICW' : 'Koch'}</span>
        {#if later}<strong>{level.name}</strong>
        {:else}
          <Button kind="secondary" label="Previous lesson" disabled={idx <= 0} onclick={() => step(-1)}><Icon name="back" size={18} /></Button>
          <strong>{level.name}</strong>
          <Button kind="secondary" label="Next lesson" disabled={idx >= levels.length - 1} onclick={() => step(1)}><Icon name="forward" size={18} /></Button>
        {/if}
      </div>
    </div>
    <p class="muted lead">
      Listen and type what you hear; you don't need a Morse key. A full round has 20 questions{!later && idx < levels.length - 1 ? `, and scoring at least ${settings.track === 'licw' ? '80' : '90'}% on Characters suggests the next lesson.` : '.'}
    </p>
    {#if speedsOpen}<div id="pocket-speeds"><SpeedSteps /></div>{/if}
    <div class="speeds-toggle">
      <span class="muted">{speedShort(receiveSpeeds().charWpm, receiveSpeeds().effectiveWpm)}</span>
      <button type="button" aria-expanded={speedsOpen} onclick={() => (speedsOpen = !speedsOpen)}>{speedsOpen ? 'Close speeds' : 'Change speeds'}</button>
    </div>
    <div class="first">
      <div>
        <span class="label">{level.name}</span>
        <p class="big">Characters</p>
        <p class="muted">You'll hear {level.known.length <= 5 ? listed(level.known.map(nameOf)) : `the ${level.known.length} characters in your lessons so far`}. The ones you miss come up more often.</p>
      </div>
      <Button kind="primary" href={href('pocket', 'round', 'characters')} onclick={() => ((now = true), void engine.ensure().catch(() => undefined))}>Start</Button>
    </div>
    <h2>Other rounds</h2>
    <ul class="stages">
      <li>
        <a href={href('pocket', 'listen')}>
          <span class="name">Listen only</span>
          <span class="muted">Listen to each character, then hear its name or see it on screen.</span>
          <span class="chev"><Icon name="forward" size={16} /></span>
        </a>
      </li>
      {#each ROUNDS.slice(1) as s (s.id)}
        <li>
          {#if s.count !== null && s.count < 2 && s.id !== 'custom'}
            <!-- Not enough characters yet: it says when, and is no link. -->
            <div class="closed">
              <span class="name">{s.name}</span>
              <span class="muted">{s.note}</span>
              <span class="muted count">{opensAt(s.id)}</span>
            </div>
          {:else}
            <a href={s.id === 'custom' && size < 2 ? href('pocket', 'custom') : href('pocket', 'round', s.id)}>
              <span class="name">{s.name}</span>
              <span class="muted">{s.note}</span>
              {#if s.count !== null}<span class="muted count">{s.count} {s.unit}</span>{/if}
              <span class="chev"><Icon name="forward" size={16} /></span>
            </a>
            {#if s.id === 'custom' && size >= 2}<a class="edit" href={href('pocket', 'custom')}>Edit<span class="visually-hidden"> custom set</span></a>{/if}
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .speeds-toggle {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }

  .speeds-toggle button {
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-decoration: underline;
  }

  .home,
  .custom {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    width: 100%;
    max-width: 760px;
    margin: 0 auto;
  }

  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--s-2);
    flex-wrap: wrap;
  }

  .back {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    align-self: center;
    min-width: var(--target);
    min-height: var(--target);
    margin-left: calc(-1 * var(--s-2));
    color: var(--muted);
  }

  .back + h1 {
    flex: 1;
  }

  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }

  .first {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
    padding: var(--s-3);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .first > div {
    flex: 1 1 260px;
  }

  .first :global(.btn) {
    min-width: 144px;
    font-size: var(--size-l);
  }

  .big {
    font-size: var(--size-big);
    font-weight: var(--weight-strong);
    line-height: 1.25;
  }

  .lead {
    max-width: var(--reading);
  }

  .lesson {
    display: flex;
    align-items: center;
    gap: var(--s-1);
  }

  .lesson :global(.btn) {
    padding: 0 var(--s-1);
  }

  .lesson strong {
    min-width: 9ch;
    text-align: center;
  }

  .stages {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .stages a,
  .closed {
    display: grid;
    grid-template-columns: 9rem minmax(0, 1fr) auto 16px;
    gap: var(--s-2);
    align-items: baseline;
    min-height: var(--target);
    padding: var(--s-2) 0;
    border-bottom: var(--hairline) solid var(--line);
    text-decoration: none;
  }

  .chev {
    grid-column: 4;
    align-self: center;
    display: flex;
    color: var(--muted);
  }

  .closed .name {
    color: var(--muted);
    font-weight: var(--weight-regular);
  }

  .stages a:hover .name {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .name {
    font-weight: var(--weight-strong);
  }

  .edit {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    color: var(--muted);
    font-size: var(--size-s);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(48px, 1fr));
    gap: var(--s-half);
  }

  .chip {
    min-height: var(--target);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    font-size: var(--size-m);
  }

  .chip.on {
    border-color: var(--ink);
    background: var(--surface-2);
    font-weight: var(--weight-strong);
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  textarea {
    width: 100%;
    padding: var(--s-1);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    font-size: var(--size-field);
    text-transform: uppercase;
  }

  @media (max-width: 600px) {
    .first {
      padding: var(--s-2);
    }

    .first :global(.btn) {
      flex: 1 1 100%;
    }

    .stages a,
    .closed {
      row-gap: 0;
      padding: var(--s-1) 0;
      grid-template-columns: minmax(0, 1fr) auto 16px;
    }

    .chev {
      grid-column: 3;
      grid-row: 1 / 3;
    }

    .stages :is(a, .closed) .muted:not(.count, .name) {
      grid-column: 1;
      grid-row: 2;
      font-size: var(--size-s);
    }
  }
</style>
