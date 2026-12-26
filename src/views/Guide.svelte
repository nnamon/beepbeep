<script lang="ts">
  // How the app is laid out and where to start, by situation.
  import { onMount } from 'svelte';
  import { href } from '../lib/state/router.svelte';
  import { settings } from '../lib/state/settings.svelte';

  onMount(() => {
    settings.guideSeen = true;
  });

  const PARTS = [
    { id: 'start', name: 'Where to start' },
    { id: 'places', name: 'Where things are' },
    { id: 'lessons', name: 'Lessons' },
    { id: 'inputs', name: 'Inputs' },
    { id: 'keys', name: 'Keys' },
  ];

  /** The address holds the screen's name after the #, so these move the page themselves. */
  function jump(id: string) {
    const h = document.getElementById(`guide-${id}`);
    h?.scrollIntoView({ block: 'start' });
    h?.focus({ preventScroll: true });
  }

  const START = [
    { when: 'No key with you', go: 'Pocket', to: ['pocket'], what: 'Practise by ear using the on-screen keyboard.' },
    { when: 'No key, but you want to send', go: 'Touch key', to: ['setup'], what: 'Pick Touch key as your input. A keying pad appears at the bottom of the screen during sending drills.' },
    { when: 'Key, rig or CW toy nearby', go: 'Setup', to: ['setup'], what: 'Start the microphone and send V V V to calibrate, then open Send drill under Practice.' },
    { when: 'At a computer, no key', go: 'Setup', to: ['setup'], what: 'Key on the keyboard: hold Space as a straight key, or use [ and ] (or Z and X) as paddles.' },
    { when: 'A key and a VBand USB adapter', go: 'Setup', to: ['setup'], what: 'A VBand USB adapter plugs a real straight key or paddles into a computer as keyboard keys. Plug it in, then pick Straight key or Paddles A or B in Setup. Left Ctrl works the straight key or dit paddle; right Ctrl works the dah paddle.' },
    { when: 'New to QSOs (contacts between stations)', go: 'Learn QSOs', to: ['qso', 'learn'], what: 'Walk through answering a CQ, swapping reports and signing off, with each step checked.' },
    { when: 'Ready for whole QSOs', go: 'QSO', to: ['qso'], what: 'Pick a contact format and key with a simulated operator that answers what you send.' },
    { when: 'Listening to a radio', go: 'Radio', to: ['radio'], what: "Run your radio's audio into the microphone, or put your device near its speaker, and press Start to decode live." },
  ];

  const AREAS = [
    { name: 'Practice', to: ['practice'], what: 'Open your course (Koch or LICW), your lesson, today\'s checklist and every practice drill.' },
    { name: 'Pocket', to: ['pocket'], what: 'Take short audio quizzes on characters, chunks, words, callsigns, phrases or your own custom set.' },
    { name: 'QSO', to: ['qso'], what: 'Learn each part of a contact step by step, then make whole contacts with a simulated operator.' },
    { name: 'Progress', to: ['progress'], what: 'See your speeds, your accuracy for each character, your spacing slips, your recent sends and your QSO log.' },
    {
      name: 'Radio',
      to: ['radio'],
      what: 'Radio decodes Morse off a real radio. It reads up to 8 signals at the same time. The active signal shows in large text and the rest are listed by pitch. Copy any signal or save a timestamped .txt transcript.',
    },
    { name: 'Settings', to: ['settings'], what: 'Change your speeds, the pitch, spoken answers, band conditions and how you key, and back up your progress.' },
    { name: 'Signal bar', to: ['setup'], what: 'The signal bar sits at the top right on larger screens, or under the header on phones whenever a screen is listening. It shows your input, locked pitch and key light (or audio level and activity on Radio). Select it to open Setup.' },
  ];

  const INPUTS = [
    { name: 'Microphone', key: 'Put your rig, oscillator or practice buzzer near the microphone.', when: 'Use it when you have a key that makes a tone.' },
    { name: 'Touch key', key: 'Hold the pad at the bottom of the screen.', when: 'Use it on a phone or tablet without a key.' },
    { name: 'Straight key (keyboard)', key: 'Hold Space. A VBand USB adapter uses left Ctrl.', when: 'Use it at a computer without a key, or with a straight key on a VBand USB adapter.' },
    { name: 'Paddles A or B (keyboard)', key: 'Press [ or Z for dit and ] or X for dah. A VBand USB adapter uses left and right Ctrl.', when: 'Use it to practise paddles on a keyboard, or with real paddles on a VBand USB adapter. A and B are the 2 standard ways paddles work when you squeeze both.' },
  ];
</script>

<section class="guide">
  <h1>Guide</h1>
  <nav class="jump" aria-label="On this page">
    {#each PARTS as p (p.id)}<button type="button" onclick={() => jump(p.id)}>{p.name}</button>{/each}
  </nav>

  <div class="block">
    <h2 id="guide-start" tabindex="-1">Where to start</h2>
    <table>
      <thead><tr><th>If</th><th>Go to</th><th>Then</th></tr></thead>
      <tbody>
        {#each START as s (s.when)}
          <tr><td>{s.when}</td><td><a href={href(...s.to)}>{s.go}</a></td><td>{s.what}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  <div class="block">
    <h2 id="guide-places" tabindex="-1">Where things are</h2>
    <dl class="areas">
      {#each AREAS as a (a.name)}
        <div><dt><a href={href(...a.to)}>{a.name}</a></dt><dd>{a.what}</dd></div>
      {/each}
    </dl>
  </div>

  <div class="block">
    <h2 id="guide-lessons" tabindex="-1">Lessons</h2>
    <ul>
      <li>Pressing Start on Practice opens the first step of today's checklist. As you finish each step, a button above the drill takes you to the next one.</li>
      <li>Your current lesson controls which characters appear in drills and Pocket. Move between lessons with the arrows on Practice or Pocket, or open All lessons to pick one directly.</li>
      <li>Scoring 90% on Koch (or 80% on LICW) in a Copy drill or a Pocket Characters round offers the next lesson. You can also move on anytime with the arrows.</li>
      <li>Koch lessons add one character at a time (starting with two). LICW lessons add up to three characters across BC1 and BC2. If you are in an LICW class, turn on In an LICW class in Settings to start the carousel where you joined.</li>
      <li>On the LICW track, Practice lists the syllabus exercises for BC1 through ADV 3, TTR+ and OverLearn, each with short instructions. Any exercise can also play your own pasted text or a .txt file.</li>
      <li>LICW strict mode (in Settings) follows the LICW method: hides rhythm bars and the character reference, holds your decoded sending and receive answers until the end, and keeps BC lessons on the straight key.</li>
    </ul>
  </div>

  <div class="block">
    <h2 id="guide-inputs" tabindex="-1">Inputs</h2>
    <table>
      <thead><tr><th>Input</th><th>How to key</th><th>Use when</th></tr></thead>
      <tbody>
        {#each INPUTS as i (i.name)}
          <tr><td>{i.name}</td><td>{i.key}</td><td>{i.when}</td></tr>
        {/each}
      </tbody>
    </table>
    <p class="muted small">Switch inputs anytime in <a href={href('setup')}>Setup</a> or Settings. The active input always shows in the signal bar.</p>
  </div>

  <div class="block">
    <h2 id="guide-keys" tabindex="-1">Keys</h2>
    <ul>
      <li><span class="mono">Enter</span> starts a drill. <span class="mono">Esc</span> stops a running drill (or finishes early in Copy drill), and leaves it otherwise.</li>
      <li>On Radio, <span class="mono">Enter</span> starts listening, <span class="mono">Esc</span> stops it, and the arrow keys move through the signal list.</li>
      <li><span class="mono">Alt + ↑</span> and <span class="mono">Alt + ↓</span> adjust receive speed, unless LICW lesson speeds are active.</li>
      <li>Every keyboard shortcut also has an on-screen button for phones and tablets.</li>
      <li>On iPhone and iPad, tap Turn sound on (or any Start button) once to enable audio. After that it plays even with the silent switch on.</li>
    </ul>
  </div>
</section>

<style>
  /* Links in the tables and the list are tap targets of their own, not words in a sentence. */
  td a,
  dt a {
    display: inline-flex;
    align-items: center;
    min-height: var(--target-min);
  }

  .guide {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    max-width: 840px;
  }

  .jump {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s-3);
  }

  .jump button {
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--muted);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  h2:focus {
    outline: none;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  table {
    border-collapse: collapse;
    width: 100%;
  }

  th,
  td {
    text-align: left;
    vertical-align: top;
    padding: var(--s-1) var(--s-2) var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  th {
    color: var(--muted);
    font-size: var(--size-s);
    font-weight: var(--weight-strong);
  }

  td:first-child {
    font-weight: var(--weight-strong);
    min-width: 12ch;
  }

  td:nth-child(2) {
    white-space: nowrap;
  }

  .areas {
    margin: 0;
    display: flex;
    flex-direction: column;
    border-top: var(--hairline) solid var(--line);
  }

  .areas div {
    display: grid;
    grid-template-columns: 12ch minmax(0, 1fr);
    gap: var(--s-2);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .areas dt {
    font-weight: var(--weight-strong);
  }

  .areas dd {
    margin: 0;
  }

  ul {
    margin: 0;
    padding-left: var(--s-3);
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
    max-width: var(--reading);
  }

  .small {
    font-size: var(--size-s);
  }

  @media (max-width: 600px) {
    .areas div {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }

    /* Each row of a table reads downwards: the case, then where to go, then what to do. */
    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    tr,
    td {
      display: block;
    }

    tr {
      padding: var(--s-1) 0;
      border-bottom: var(--hairline) solid var(--line);
    }

    td,
    td:nth-child(2) {
      padding: 0;
      border: 0;
      white-space: normal;
    }

    td:first-child {
      font-weight: var(--weight-strong);
    }
  }
</style>
