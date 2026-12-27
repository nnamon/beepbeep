<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { route, href, screenTitle } from './lib/state/router.svelte';
  import SignalBar from './ui/SignalBar.svelte';
  import Icon from './ui/Icon.svelte';
  import VisualCue from './ui/VisualCue.svelte';
  import TouchKey from './ui/TouchKey.svelte';
  import Logo from './ui/Logo.svelte';
  import SoundGate from './ui/SoundGate.svelte';
  import TodayBar from './ui/TodayBar.svelte';
  import Shortcuts, { shortcuts } from './ui/Shortcuts.svelte';
  import Guide from './views/Guide.svelte';
  import Practice from './views/Practice.svelte';
  import Pocket from './views/Pocket.svelte';
  import Qso from './views/Qso.svelte';
  import QsoLearn from './views/QsoLearn.svelte';
  import Radio from './views/Radio.svelte';
  import Progress from './views/Progress.svelte';
  import Settings from './views/Settings.svelte';
  import Setup from './views/Setup.svelte';
  import Reference from './views/Reference.svelte';
  import Changes from './views/Changes.svelte';
  import Specimen from './views/Specimen.svelte';
  import { effectiveMix, settings } from './lib/state/settings.svelte';
  import { setMix } from './lib/train/world';
  import { notify, signal, stopMic } from './lib/state/signal.svelte';
  import { engine } from './lib/audio/engine';
  import { courseSpeedsInUse, currentLevel, laterStage, sendInput } from './lib/train/session';
  import { refreshToday, setRunning } from './lib/state/today.svelte';
  import { inField } from './lib/util/keys';

  // The audio engine follows the saved volume and headphone setting.
  $effect(() => {
    engine.setVolume(settings.volume);
    engine.muteWhilePlaying = !settings.headphones;
  });
  // Practice callsigns come from the areas you hear most.
  $effect(() => setMix(effectiveMix()));

  // Alt+Up / Alt+Down: receive speed. On touch screens the same is in Settings.
  function onKey(e: KeyboardEvent) {
    // While a drill runs, ? is an answer.
    if (e.key === '?' && !e.repeat && !inField(e) && document.documentElement.dataset.focus !== 'drill') {
      e.preventDefault();
      shortcuts.open = true;
      return;
    }
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || inField(e)) return;
    e.preventDefault();
    // The LICW lesson's own speed is in use, so the setting would change nothing.
    if (courseSpeedsInUse()) return notify(laterStage() ? 'This stage sets the speed.' : 'This lesson sets the speed.');
    settings.charWpm = Math.max(5, Math.min(45, settings.charWpm + (e.key === 'ArrowUp' ? 1 : -1)));
    if (settings.effectiveWpm > settings.charWpm) settings.effectiveWpm = settings.charWpm;
    notify(`Character speed ${settings.charWpm} wpm`);
  }

  // The microphone stays on only while a screen that listens is open: sending
  // drills, QSOs, Radio and Setup. Leave them and it is released after a short
  // while, so a quick visit elsewhere doesn't ask for it again. A microphone
  // that comes on after you left (the browser asked, and the answer came
  // late) is released too, once the same time since leaving has passed.
  const listens = (p: string[]) =>
    p[0] === 'setup' || (p[0] === 'qso' && !(p[1] === 'learn' && settings.qsoInput === 'type')) || p[0] === 'radio' || (p[0] === 'practice' && ['live', 'send', 'hear-send'].includes(p[1] ?? ''));
  const MIC_RELEASE_MS = 10_000;
  let micTimer: ReturnType<typeof setTimeout> | null = null;
  let awaySince: number | null = null;
  $effect(() => {
    const away = !listens(route.path);
    const on = signal.micOn;
    if (micTimer) clearTimeout(micTimer);
    micTimer = null;
    if (!away) {
      awaySince = null;
      return;
    }
    awaySince ??= performance.now();
    void on;
    // The engine's own state too: a start that failed part way may have left the microphone on.
    micTimer = setTimeout(
      () => (signal.micOn || engine.micActive) && !listens(route.path) && stopMic(),
      Math.max(0, MIC_RELEASE_MS - (performance.now() - awaySince)),
    );
  });

  // Today's list is read again on each change of screen or lesson, and when the
  // app comes back into view (a new day may have started). The line above the
  // drills goes once you are back on Practice, or on Progress or Radio. Setup, Settings and the
  // guide keep it: you may look something up there in the middle of a step.
  let shown = $state(0);
  $effect(() => {
    const onShow = () => {
      if (document.visibilityState === 'visible') shown++;
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  });
  $effect(() => {
    void shown;
    void currentLevel().id;
    if (route.path.join('/') === 'practice' || route.path[0] === 'progress' || route.path[0] === 'radio') setRunning(false);
    void refreshToday();
  });

  const tabs = [
    { id: 'practice', label: 'Practice' },
    { id: 'pocket', label: 'Pocket' },
    { id: 'qso', label: 'QSO' },
    { id: 'progress', label: 'Progress' },
    { id: 'radio', label: 'Radio' },
  ];
  const top = $derived(route.path[0] ?? 'practice');

  /** Focuses the screen's main heading (or main, if it has none) without showing a focus ring. */
  function focusContent(scroll: boolean) {
    const main = document.querySelector('main');
    const target = main?.querySelector('h1') ?? main;
    if (!target) return;
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: !scroll });
  }

  // Each screen gets its own window title, from its main heading. After a move to another
  // screen, focus goes to that heading, so screen readers start there. Not on first load,
  // and not when the new screen has already put focus in it (a field that focuses itself).
  let focusBefore: Element | null = null;
  let firstScreen = true;
  onMount(() => {
    const note = () => (focusBefore = document.activeElement);
    window.addEventListener('hashchange', note);
    return () => window.removeEventListener('hashchange', note);
  });
  $effect(() => {
    void route.path.join('/');
    const initial = firstScreen;
    firstScreen = false;
    void tick().then(() => {
      const main = document.querySelector('main');
      const h1 = main?.querySelector('h1');
      document.title = `${h1?.textContent?.replace(/\s+/g, ' ').trim() || screenTitle(route.path)} · BeepBeep`;
      if (initial || !main) return;
      const now = document.activeElement;
      if (now && now !== document.body && now !== focusBefore && main.contains(now)) return;
      focusContent(false);
    });
  });
  // The pad stays put on every sending screen; it fades while nothing listens.
  const showPad = $derived(settings.input === 'touch' && (signal.touchArea > 0 || signal.touchKey));
</script>

<a
  class="skip"
  href="#main-content"
  onclick={(e) => {
    e.preventDefault();
    focusContent(true);
  }}>Skip to content</a
>
<div class="shell" class:keying={showPad} class:hears={listens(route.path) && sendInput() === 'mic'}>
  <header class="head">
    <a class="mark" href={href('practice')}><Logo /><span class="word">BeepBeep</span></a>
    <!-- The version opens its history: what changed in each version. -->
    <a class="ver num" href={href('changes')} title="Version history (build {__APP_BUILD__})"
      ><span>v{__APP_VERSION__}</span><span class="visually-hidden">, version history</span></a
    >
    <nav class="nav" aria-label="Main">
      {#each tabs as t (t.id)}
        <a href={href(t.id)} class:on={top === t.id} aria-current={top === t.id ? 'page' : undefined}>{t.label}</a>
      {/each}
      <a href={href('settings')} class:on={top === 'settings'} aria-current={top === 'settings' ? 'page' : undefined}>Settings</a>
      <a href={href('guide')} class:on={top === 'guide'} aria-current={top === 'guide' ? 'page' : undefined}>Guide</a>
    </nav>
    <!-- The visual cue light sits in the header's free space, clear of every control. -->
    <span class="cue-slot">{#if settings.visualCue !== 'off'}<VisualCue />{/if}</span>
    <div class="signal" class:radio={top === 'radio'}><SignalBar /></div>
    <a class="guide-link" href={href('guide')} class:on={top === 'guide'}>Guide</a>
    <a class="gear" href={href('settings')} aria-label="Settings"><Icon name="settings" /></a>
  </header>
  <!-- Radio plays nothing, and its Start tap starts the audio, so it needs no sound banner. -->
  {#if top !== 'radio'}<SoundGate />{/if}
  <!-- On a phone the signal bar shows only where something listens; the other screens keep the room.
       Radio has its own picture of the sound while it listens. -->
  {#if listens(route.path) && !(top === 'radio' && signal.micOn)}<div class="signal-strip" class:radio={top === 'radio'}><SignalBar compact /></div>{/if}
  <TodayBar />

  <main class="main" id="main-content">
    {#if top === 'practice'}
      <Practice />
    {:else if top === 'pocket'}
      <Pocket />
    {:else if top === 'qso'}
      {#if route.path[1] === 'learn'}<QsoLearn />{:else}<Qso />{/if}
    {:else if top === 'progress'}
      <Progress />
    {:else if top === 'radio'}
      <Radio />
    {:else if top === 'settings'}
      <Settings />
    {:else if top === 'setup'}
      <Setup />
    {:else if top === 'reference'}
      <Reference />
    {:else if top === 'changes'}
      <Changes />
    {:else if top === 'specimen'}
      <Specimen />
    {:else if top === 'guide'}
      <Guide />
    {:else}
      <Practice />
    {/if}
  </main>

  <nav class="tabbar" aria-label="Main">
    {#each tabs as t (t.id)}
      <a href={href(t.id)} class:on={top === t.id} aria-current={top === t.id ? 'page' : undefined}>{t.label}</a>
    {/each}
  </nav>

  <!-- Short notices (a speed change, a session that could not be saved) are read out. -->
  <div class="visually-hidden" role="status">{signal.notice}</div>
</div>

<svelte:window onkeydown={onKey} />

{#if showPad}<TouchKey />{/if}
<Shortcuts />

<style>
  /* The first stop for the keyboard on every screen. Off screen until it has focus. */
  .skip {
    position: fixed;
    top: calc(var(--safe-top) + var(--s-1));
    left: calc(var(--safe-left) + var(--s-1));
    z-index: 30;
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    padding: 0 var(--s-2);
    border: var(--hairline) solid var(--signal);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--ink);
    font-weight: var(--weight-strong);
    text-decoration: none;
    transform: translateY(calc(-100% - var(--s-4) - var(--safe-top)));
  }

  .skip:focus-visible {
    transform: none;
  }

  .shell {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    padding: var(--s-1) calc(var(--s-3) + var(--safe-right)) var(--s-1) calc(var(--s-3) + var(--safe-left));
    padding-top: max(var(--s-1), var(--safe-top));
    border-bottom: var(--hairline) solid var(--line);
  }

  .mark {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    min-height: var(--target-min);
    min-width: var(--target-min);
    font-size: var(--size-m);
    font-weight: var(--weight-strong);
    text-decoration: none;
    letter-spacing: 0.01em;
  }

  .ver {
    font-size: var(--size-s);
    color: var(--muted);
    margin-left: calc(-1 * var(--s-3));
    white-space: nowrap;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    min-height: var(--target-min);
  }

  /* Only with a real pointer: on a touch screen a hover state sticks after the tap. */
  @media (hover: hover) {
    .ver:hover {
      color: var(--ink);
      text-decoration: underline;
      text-decoration-color: var(--signal);
      text-underline-offset: 3px;
    }
  }

  .nav {
    display: flex;
    gap: var(--s-3);
  }

  .nav a,
  .tabbar a {
    color: var(--muted);
    text-decoration: none;
    font-size: var(--size-m);
    border-bottom: 2px solid transparent;
  }

  .nav a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--target-min);
    min-width: var(--target-min);
    border-top: 2px solid transparent;
  }

  .nav a:hover {
    color: var(--ink);
  }

  .nav a.on {
    color: var(--ink);
    font-weight: var(--weight-strong);
    border-bottom-color: var(--signal);
  }

  /* Takes the free space in the header, so the light never sits on a control. */
  .cue-slot {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
  }

  /* Header items keep their size; only the signal bar gives way (a long notice wraps). */
  .mark,
  .ver,
  .nav,
  .cue-slot,
  .guide-link,
  .gear {
    flex: none;
  }

  .signal {
    min-width: 0;
  }

  /* On Radio the sound is what you receive, not your sending. */
  :is(.signal, .signal-strip).radio {
    --signal: var(--rx);
  }

  .gear {
    display: none;
    color: var(--muted);
    min-width: var(--target);
    min-height: var(--target);
    align-items: center;
    justify-content: center;
  }

  .signal-strip {
    display: none;
  }

  .main {
    flex: 1;
    width: 100%;
    max-width: calc(1120px + var(--safe-left) + var(--safe-right));
    margin: 0 auto;
    padding: var(--s-4) calc(var(--s-3) + var(--safe-right)) var(--s-8) calc(var(--s-3) + var(--safe-left));
  }

  .tabbar {
    display: none;
  }

  /* The phone header's short links: shown where the full row of links does not fit. */
  .guide-link {
    display: none;
    align-items: center;
    min-height: var(--target);
    padding: 0 var(--s-1);
    color: var(--muted);
    text-decoration: none;
    font-size: var(--size-s);
  }

  .guide-link.on {
    color: var(--ink);
  }

  /* While keying on the touch key, quick taps must not select text anywhere. Fields stay editable. */
  .shell.keying {
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  .shell.keying :global(:is(input, textarea)) {
    user-select: text;
    -webkit-user-select: text;
  }

  /* Room for the touch key pad (up to 120 px plus its padding) under the content. */
  .shell.keying .main {
    padding-bottom: calc(120px + var(--s-6) + var(--safe-bottom));
  }

  /* Narrower windows and phones on their side: tighter header, version over build. */
  @media (max-width: 1000px) {
    .head,
    .nav {
      gap: var(--s-2);
    }

    .ver {
      margin-left: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      line-height: 1.25;
    }

  }

  /* Where the links and the signal bar need the room, the logo stands alone; the link keeps its name. */
  @media (min-width: 761px) and (max-width: 860px), (orientation: landscape) and (max-height: 500px) {
    .word {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }

  /* Phones held upright. A phone on its side keeps the header with the links, below. */
  @media (max-width: 760px) and (min-height: 501px) {
    .nav,
    .signal {
      display: none;
    }

    .guide-link,
    .gear {
      display: inline-flex;
    }

    /* While the touch key is out, it takes the tab bar's place. */
    .shell.keying .tabbar {
      display: none;
    }

    .head {
      gap: var(--s-1);
      padding: var(--s-1) calc(var(--s-2) + var(--safe-right)) var(--s-1) calc(var(--s-2) + var(--safe-left));
      padding-top: max(var(--s-1), var(--safe-top));
    }

    /* Version over build, so both fit beside the name on the narrowest phones. */
    .ver {
      margin-left: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      line-height: 1.25;
    }

    .signal-strip {
      display: block;
      padding: var(--s-1) calc(var(--s-2) + var(--safe-right)) 0 calc(var(--s-2) + var(--safe-left));
    }

    .main {
      padding: var(--s-2) calc(var(--s-2) + var(--safe-right)) calc(var(--s-8) + var(--s-6) + var(--safe-bottom))
        calc(var(--s-2) + var(--safe-left));
    }

    .tabbar {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      display: flex;
      justify-content: space-around;
      background: var(--bg);
      border-top: var(--hairline) solid var(--line);
      padding: 0 var(--safe-right) var(--safe-bottom) var(--safe-left);
      z-index: 10;
    }

    .tabbar a {
      flex: 1;
      text-align: center;
      min-height: var(--target);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: var(--size-s);
      border-bottom: 0;
      border-top: 2px solid transparent;
    }

    .tabbar a.on {
      color: var(--ink);
      font-weight: var(--weight-strong);
      border-top-color: var(--signal);
    }

    /* A round, an exercise or a QSO is running: it gets the whole screen. Its own Back and Stop lead out. */
    :global(:root[data-focus]) .shell {
      padding-top: var(--safe-top);
    }

    :global(:root[data-focus]) :is(.tabbar, .head > :not(.cue-slot)),
    :global(:root[data-focus]) .head:not(:has(:global(.cue))) {
      display: none;
    }

    /* The visual cue light stays, on a row of its own. */
    :global(:root[data-focus]) .head {
      padding-top: 0;
      padding-bottom: 0;
      border-bottom: 0;
    }

    :global(:root[data-focus]) .main {
      display: flex;
      flex-direction: column;
      padding-top: var(--s-1);
    }

    /* The signal bar stays for the microphone's level. For a key, the drill's own lamp and tape show the same. */
    :global(:root[data-focus]) .shell:not(.hears) .signal-strip {
      display: none;
    }

    :global(:root[data-focus]) .shell:not(.keying) .main {
      padding-bottom: calc(var(--s-1) + var(--safe-bottom));
    }
  }

  /*
   * A phone on its side: little height, a notch at one side. The header stays one slim row
   * with the links, and drills put their answer keys beside the content (see DrillFrame).
   */
  @media (orientation: landscape) and (max-height: 500px) {
    .head {
      padding-top: max(var(--s-half), var(--safe-top));
      padding-bottom: var(--s-half);
    }

    .main {
      padding-top: var(--s-2);
      padding-bottom: calc(var(--s-5) + var(--safe-bottom));
    }

    /* While something runs, the header makes way here too, unless it shows the microphone's level or the visual cue light. */
    :global(:root[data-focus]) .shell:not(.hears) .head:not(:has(:global(.cue))) {
      display: none;
    }

    :global(:root[data-focus]) .shell:not(.hears, :has(:global(.head .cue))) {
      padding-top: var(--safe-top);
    }

    /* Room for the lower pad (64 px plus its padding). */
    .shell.keying .main {
      padding-bottom: calc(64px + var(--s-3) + var(--safe-bottom));
    }
  }

  /* Phones on their side up to 760 px wide: the version is left to Settings, so all the links fit. */
  @media (orientation: landscape) and (max-height: 500px) and (max-width: 760px) {
    .ver {
      display: none;
    }
  }

  /* Small phones on their side (an iPhone SE, 640 px Androids): the gear and Guide replace two links. */
  @media (orientation: landscape) and (max-height: 500px) and (max-width: 720px) {
    .nav a:nth-child(n + 6) {
      display: none;
    }

    .guide-link,
    .gear {
      display: inline-flex;
    }
  }
</style>
