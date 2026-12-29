<script lang="ts">
  // One LICW exercise: the player runs its pattern of CW, voice and silence
  // over cards from your lesson or your own text, with notes on how to do it.
  import RoundEnd from '../../ui/RoundEnd.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import DrillFrame from '../../ui/DrillFrame.svelte';
  import Display from '../../ui/Display.svelte';
  import Button from '../../ui/Button.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import TextPicker from '../../ui/TextPicker.svelte';
  import Toggle from '../../ui/Toggle.svelte';
  import TokenText from '../../ui/TokenText.svelte';
  import { sayCard, stopSpeech } from '../../lib/audio/speech';
  import { href } from '../../lib/state/router.svelte';
  import { settings, strict, type ExercisePrefs } from '../../lib/state/settings.svelte';
  import { signal } from '../../lib/state/signal.svelte';
  import { listTexts, type SavedText } from '../../lib/state/texts';
  import { atSpeed, classById, speedShort } from '../../lib/train/classes';
  import { nameOfExercise, notesOf, textNote } from '../../lib/train/notes';
  import { cardsFromText, material, type Card } from '../../lib/train/cards';
  import { Player, type PlayerState } from '../../lib/train/player';
  import { playCw, saveSession, trackLevels, wait } from '../../lib/train/session';
  import { textTokens } from '../../lib/util/text';
  import { mulberry32, randomSeed, shuffle } from '../../lib/util/random';
  import { keepAwake } from '../../lib/util/wakelock';
  import { forControl, inField } from '../../lib/util/keys';
  import { practiceClock } from '../../lib/util/clock';

  let { classId, exerciseId }: { classId: string; exerciseId: string } = $props();

  // Practice remounts this screen for each route, so the ids are read once.
  const [cid, eid] = untrack(() => [classId, exerciseId]);
  const cls = classById(cid);
  const ex = cls?.exercises.find((e) => e.id === eid);
  const key = `${cid}/${eid}`;
  const prefs = $derived<ExercisePrefs>(settings.exercisePrefs[key] ?? {});
  function setPref<K extends keyof ExercisePrefs>(k: K, v: ExercisePrefs[K]) {
    settings.exercisePrefs[key] = { ...prefs, [k]: v };
  }
  function setPrefs(p: Partial<ExercisePrefs>) {
    settings.exercisePrefs[key] = { ...prefs, ...p };
  }

  // BC1 and BC2 follow your carousel group; later stages know every character.
  const licw = trackLevels('licw');
  const mine = licw.find((l) => l.id === settings.level.licw);
  const level = cls?.carousel
    ? mine?.id.startsWith(`licw-${cls.carousel}`)
      ? mine
      : licw.find((l) => l.id.startsWith(`licw-${cls.carousel}`))!
    : licw.at(-1)!;
  const rng = mulberry32(randomSeed());
  signal.receiving = true;

  let texts = $state<SavedText[]>([]);
  onMount(async () => (texts = await listTexts().catch(() => [])));

  const onlyText = ex?.source === 'text';
  // "Your text" stays chosen with no texts saved yet, so the paste and file controls show.
  const useText = $derived(onlyText || (prefs.source ? prefs.source === 'text' : !!prefs.text));
  // A text deleted from another exercise falls back to the first one left, as the list shows.
  const chosen = $derived(useText ? (texts.find((t) => t.id === prefs.text) ?? texts[0]) : undefined);
  const speed = $derived(prefs.speed ?? ex?.speeds?.[0] ?? ex?.recipe.wpm ?? 12);
  const recipe = $derived.by(() => {
    if (!ex) return null;
    const r = atSpeed(ex.recipe, speed, ex.keepSpacing);
    // With no voice to name it, the written answer needs time to be read.
    return r.voice?.when === 'after' && settings.voice === 'off' && !strict() ? { ...r, voice: { ...r.voice, after: Math.max(1, r.voice.after ?? 0) } } : r;
  });
  const notes = $derived(ex ? notesOf(ex, settings.voice !== 'off') : null);

  function build(): Card[] {
    if (!ex) return [];
    if (useText) {
      if (!chosen) return [];
      const c = cardsFromText(chosen.text, ex.perLine ?? false);
      return prefs.shuffle ? shuffle(rng, c) : c;
    }
    if (ex.source === 'text') return [];
    return material(ex.source, { rng, known: level.known, added: level.added, words: level.words, addedWords: level.addedWords, count: ex.count ?? 20, min: ex.min, max: ex.max });
  }

  // Lesson material can run out early in the carousel (phrases from three letters).
  const playable = $derived.by(() => {
    if (!ex) return false;
    if (useText) return !!chosen && cardsFromText(chosen.text, ex.perLine ?? false).length > 0;
    if (ex.source === 'text') return false;
    return material(ex.source, { rng: mulberry32(1), known: level.known, added: level.added, words: level.words, addedWords: level.addedWords, count: ex.count ?? 20, min: ex.min, max: ex.max }).length > 0;
  });

  let player = $state.raw<Player | null>(null);
  let st = $state<PlayerState | null>(null);
  const practice = practiceClock(Date.now, Infinity);
  let saved = false;
  /** This run plays your text, on an exercise that has lesson material too. */
  let own = false;

  // A run left part-way (another tab, another screen) can be picked up again
  // for half an hour in this browser tab. Timed runs (VET, VST) start afresh.
  const LEFT = 'beepbeep.exercise.left';
  type Left = { key: string; own?: boolean; cards: Card[]; index: number; at: number; elapsedMs?: number; length?: number | null };
  let left = $state<Left | null>(null);
  try {
    const l = JSON.parse(sessionStorage.getItem(LEFT) ?? 'null') as Left | null;
    if (l && l.key === key && Date.now() - l.at < 30 * 60_000 && l.cards?.length) left = l;
  } catch {
    /* storage unavailable */
  }
  function keepPlace() {
    try {
      if (player && st && !['ready', 'done', 'recap'].includes(st.phase) && (st.index > 0 || st.elapsed > 5)) {
        const left: Left = { key, own, cards: player.cards, index: st.index, at: Date.now(), elapsedMs: st.elapsed * 1000, length: player.length };
        sessionStorage.setItem(LEFT, JSON.stringify(left));
      } else if (left === null) sessionStorage.removeItem(LEFT);
    } catch {
      /* storage unavailable */
    }
  }
  function carryOn() {
    if (!left || !recipe) return;
    const l = left;
    left = null;
    try {
      sessionStorage.removeItem(LEFT);
    } catch {
      /* storage unavailable */
    }
    begin(l.cards, l.index, l.length ? l.elapsedMs : undefined, l.own);
  }

  const deps = {
    cw: async (text: string, wpm: number, fwpm: number) => {
      const pb = await playCw(text, { charWpm: wpm, effectiveWpm: fwpm, plain: true, asks: recipe?.voice?.when !== 'before' });
      return { done: pb.done, stop: () => pb.stop() };
    },
    say: (text: string, spell: boolean) => sayCard(text, spell),
    hush: () => stopSpeech(),
    sleep: (ms: number) => wait(ms),
    now: () => performance.now(),
  };

  function begin(given?: Card[], at?: number, elapsedMs?: number, wasOwn = useText && !onlyText) {
    if (!recipe) return;
    const cards = given ?? build();
    if (!cards.length) return;
    if (!given) left = null;
    player?.stop();
    saved = false;
    own = wasOwn;
    practice.start();
    player = new Player(cards, recipe, deps, (s) => {
      const was = st?.phase;
      st = s;
      if (s.phase === 'paused' && was !== 'paused') practice.pause();
      else if (was === 'paused' && s.phase !== 'paused') practice.touch();
      if (s.phase === 'done' && was !== 'done') finished();
    });
    st = { ...player.state };
    void keepAwake(true);
    player.start(at, elapsedMs);
  }

  let loopTimer: ReturnType<typeof setTimeout> | null = null;

  function finished() {
    void keepAwake(false);
    record(true);
    if (loopTimer) clearTimeout(loopTimer);
    if (prefs.loop) loopTimer = setTimeout(begin, 2000);
  }

  /** `whole`: it played to the end. Skipping most of a timed one with Next is not that. */
  function record(whole = false) {
    if (saved || !player || !st || !st.done) return;
    saved = true;
    void saveSession({
      mode: `class:${key}`,
      seconds: practice.seconds(),
      partial: !whole || (player.length !== null && st.elapsed < player.length * 0.8),
      sending: false,
      items: st.done,
      own: own || undefined,
      accuracy: null,
      wpm: player.recipe.wpm,
      effectiveWpm: player.recipe.fwpm,
    });
  }

  function stop() {
    if (loopTimer) clearTimeout(loopTimer);
    record();
    player?.stop();
    void keepAwake(false);
  }

  onDestroy(() => {
    keepPlace();
    if (loopTimer) clearTimeout(loopTimer);
    record();
    player?.stop();
    signal.receiving = false;
    void keepAwake(false);
  });

  const running = $derived(!!st && !['ready', 'done', 'paused'].includes(st.phase));
  const finishedRun = $derived(st?.phase === 'done' || st?.phase === 'recap');

  // What may be shown: strict mode keeps everything for the end. Otherwise a
  // card shows once its voice has spoken (before or after the CW), at the end
  // of a read-back run, or as soon as it has played with Show text on.
  function visible(i: number): boolean {
    if (!st || !ex) return false;
    if (finishedRun) return i < Math.max(st.done, 1);
    if (strict()) return false;
    const when = ex.recipe.voice?.when;
    if (when === 'before' && i === st.index && st.phase !== 'gap') return true;
    if (when === 'after' && i === st.index && st.phase === 'voice') return true;
    if (i < st.done) return prefs.show || when === 'before' || when === 'after';
    return false;
  }

  /** Which of the timed speeds is playing. */
  const stepNow = $derived.by(() => {
    const steps = player?.recipe.steps;
    if (!steps || !st) return null;
    let end = 0;
    const n = steps.findIndex((s) => st!.elapsed < (end += s.seconds));
    return { n: (n < 0 ? steps.length - 1 : n) + 1, of: steps.length };
  });
  const cards = $derived(player?.cards ?? []);
  const shown = $derived(st ? cards.map((c, i) => ({ c, i })).filter(({ i }) => visible(i)) : []);
  const current = $derived(st && cards[st.index] && visible(st.index) ? cards[st.index] : null);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const count = $derived.by(() => {
    if (!st || !player) return '';
    const len = player.length;
    if (len !== null) return `${fmt(Math.max(0, len - st.elapsed))} left`;
    return `${Math.min(st.index + 1, st.total)} / ${st.total}`;
  });

  const phaseText = $derived(
    !st ? '' : st.phase === 'voice' ? (settings.voice === 'off' ? 'It was' : 'Voice') : st.phase === 'cw' ? 'Listen' : st.phase === 'gap' ? '' : st.phase === 'paused' ? 'Paused' : st.phase === 'recap' ? 'Reading back' : '',
  );

  function onkey(e: KeyboardEvent) {
    if (inField(e)) return;
    // Esc presses Stop while the exercise runs or is paused; otherwise it leaves (DrillFrame).
    if (e.key === 'Escape' && st && st.phase !== 'ready' && !finishedRun) {
      e.preventDefault();
      stop();
      st = null;
      return;
    }
    // Arrows move between radio buttons and sliders when one has focus.
    const role = (e.target as HTMLElement | null)?.getAttribute?.('role');
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (role === 'radio' || role === 'slider')) return;
    if ((e.key === 'Enter' || e.key === ' ') && forControl(e)) return;
    if (e.key === 'Enter' && !running && !finishedRun && st?.phase !== 'paused' && playable) {
      e.preventDefault();
      begin();
    } else if (e.key === ' ' && player && st && st.phase !== 'ready' && !finishedRun) {
      e.preventDefault();
      if (st.phase === 'paused') player.resume();
      else player.pause();
    } else if (e.key === 'ArrowLeft' && player) player.back();
    else if (e.key === 'ArrowRight' && player) player.next();
  }
</script>

<svelte:window onkeydown={onkey} />

{#if !cls || !ex || !recipe}
  <DrillFrame title="Exercise">
    <p>That exercise wasn't found. <a href={href('practice')}>Back to Practice</a></p>
  </DrillFrame>
{:else}
  <DrillFrame title={nameOfExercise(ex, settings.voice !== 'off')} eyebrow="{cls.name}{cls.carousel ? ` · ${level.name.split(' · ')[1]}` : ''} · {st ? speedShort(st.wpm, st.fwpm) : speedShort(recipe.wpm, recipe.fwpm)}" {count} progress={st && player && st.phase !== 'ready' && !finishedRun ? (player.length ? st.elapsed / player.length : st.index / Math.max(1, st.total)) : null} running={!!st && st.phase !== 'ready' && !finishedRun} setup={!st || st.phase === 'ready'}>
    {#if !st || st.phase === 'ready'}
      <p class="summary">{notes?.summary}</p>
      {#if left}
        <div class="left">
          <p>
            {#if left.length && left.elapsedMs !== undefined}
              You left this exercise with {fmt(Math.max(0, left.length - left.elapsedMs / 1000))} to go.
            {:else}
              You left this exercise at {left.index + 1} of {left.cards.length}.
            {/if}
          </p>
          <Button kind="primary" onclick={carryOn}>Resume</Button>
        </div>
      {/if}
      {#if !onlyText}
        <Segmented
          label="Material"
          options={[
            { value: 'lesson', label: cls.carousel ? 'This lesson' : 'Generated' },
            { value: 'text', label: 'Your text' },
          ]}
          value={useText ? 'text' : 'lesson'}
          onchange={(v) => setPrefs({ source: v, text: v === 'text' ? (chosen?.id ?? texts[0]?.id ?? null) : prefs.text })}
        />
      {/if}
      {#if ex.speeds && ex.speeds.length > 1}
        <Segmented label="Speed" options={ex.speeds.map((w) => ({ value: w, label: `${w} wpm` }))} value={speed} onchange={(v) => setPref('speed', v)} />
      {/if}
      {#if useText}
        <TextPicker bind:texts value={prefs.text ?? null} perLine={ex.perLine ?? false} onchange={(id) => setPrefs({ source: 'text', text: id })} />
        {#if texts.length}<Toggle label="Shuffle" checked={!!prefs.shuffle} onchange={(v) => setPref('shuffle', v)} />{/if}
      {/if}
      {#if !strict()}
        <Toggle label="Keep a list of what played" detail={textNote(ex, !!prefs.show, settings.voice !== 'off')} checked={!!prefs.show} onchange={(v) => setPref('show', v)} />
      {/if}
      <Toggle label="Repeat" detail="The exercise starts again automatically when it finishes." checked={!!prefs.loop} onchange={(v) => setPref('loop', v)} />
      {#if !useText && !playable}
        <p class="warn">
          Your lesson doesn't have enough characters for this exercise yet ({ex.source === 'prosigns' ? 'it needs the lesson with AR, SK and BT' : 'try it from a later lesson'}).
          You can still run it with Your text above.
        </p>
      {/if}
      {#if ex.recipe.voice && settings.voice === 'off'}
        <p class="warn">Spoken answers are off. <button type="button" class="link" onclick={() => (settings.voice = 'builtin')}>Turn them on</button></p>
      {/if}
    {:else}
      <div class="stage" aria-live="polite">
        <Display tone={finishedRun ? '' : 'rx'} live={st.phase !== 'paused'} label={phaseText}>
        {#if current}
          <TokenText tokens={textTokens(current.cw || current.speech).map((t) => ({ t }))} size={(current.cw || current.speech).length > 7 ? 'xl' : 'display'} />
          {#if current.speech && current.speech.toUpperCase() !== current.cw}<p class="muted">{current.speech}</p>{/if}
        {:else if !finishedRun}
          {#if ex.recipe.steps}
            <!-- The speed steps while you listen, so it says how fast this one is. -->
            <p class="now num">{st.wpm} wpm characters</p>
            {#if st.fwpm < st.wpm}<p class="now num">{st.fwpm} wpm overall</p>{/if}
            {#if stepNow}<p class="muted">Speed {stepNow.n} of {stepNow.of}</p>{/if}
          {:else}<p class="now">{st.phase === 'paused' ? 'Paused' : 'Listen'}</p>{/if}
        {/if}
        </Display>
      </div>
      {#if shown.length && (finishedRun || prefs.show)}
        <div class="played">
          <span class="label">{finishedRun ? 'What played' : 'Played'}</span>
          <ol class="mono">
            {#each shown as { c, i } (i)}<li>{c.cw || c.speech}</li>{/each}
          </ol>
        </div>
      {/if}
      {#if finishedRun}
        <RoundEnd
          again={{ label: 'Another round', onclick: () => void begin() }}
          more={[
            ...(ex.recipe.voice && settings.voice !== 'off' && st.phase === 'done' ? [{ label: 'Read back', onclick: () => player?.recap() }] : []),
            { label: 'Change options', onclick: () => { stop(); st = null; } },
          ]}
        />
      {/if}
    {/if}

    {#snippet side()}
      <div class="guide">
        <h2 class="label">How</h2>
        <p>{notes?.how}</p>
        <h2 class="label">Aim</h2>
        <p>{notes?.aim}</p>
        {#if notes?.mind}
          <h2 class="label">Watch for</h2>
          <p>{notes.mind}</p>
        {/if}
      </div>
    {/snippet}

    {#snippet footer()}
      {#if !st || st.phase === 'ready'}
        <Button kind={left ? 'secondary' : 'primary'} onclick={() => begin()} hint="Enter" disabled={!playable}>{left ? 'Start again' : 'Start'}</Button>
      {:else if !finishedRun}
        {#if st.phase === 'paused'}
          <Button kind="primary" onclick={() => player?.resume()} hint="Space">Resume</Button>
          {#if player?.cards[st.index]?.cw}<Button onclick={() => void player?.again()}>Repeat this line</Button>{/if}
        {:else}
          <Button onclick={() => player?.pause()} hint="Space">Pause</Button>
        {/if}
        <Button onclick={() => player?.back()} hint="←">Previous</Button>
        <Button onclick={() => player?.next()} hint="→">Next</Button>
        <Button kind="quiet" onclick={() => { stop(); st = null; }} hint="Esc">Stop</Button>
      {/if}
    {/snippet}
  </DrillFrame>
{/if}

<style>
  .summary {
    font-size: var(--size-m);
  }

  .left {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
    border-left: 2px solid var(--signal);
    padding-left: var(--s-2);
  }

  .warn {
    border-left: 2px solid var(--signal);
    padding-left: var(--s-1);
  }

  .link {
    border: 0;
    background: none;
    color: inherit;
    text-decoration: underline;
    padding: 0;
    font: inherit;
  }

  .now {
    color: var(--rx);
    font-size: var(--size-xl);
    font-weight: var(--weight-strong);
    line-height: 1.2;
  }

  .played ol {
    list-style: none;
    padding: 0;
    margin: var(--s-1) 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1) var(--s-3);
    font-size: var(--size-m);
  }

  .guide {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .guide h2 {
    margin: var(--s-1) 0 0;
  }

  .guide h2:first-child {
    margin-top: 0;
  }
</style>
