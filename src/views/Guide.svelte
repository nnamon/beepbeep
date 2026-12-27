<script lang="ts">
  // How the app is laid out and where to start, by situation.
  import { onMount } from 'svelte';
  import { href } from '../lib/state/router.svelte';
  import Button from '../ui/Button.svelte';
  import { shortcuts } from '../ui/Shortcuts.svelte';
  import { settings } from '../lib/state/settings.svelte';

  onMount(() => {
    settings.guideSeen = true;
  });

  const PARTS = [
    { id: 'start', name: 'Where to start' },
    { id: 'words', name: 'Words' },
    { id: 'places', name: 'Where things are' },
    { id: 'lessons', name: 'Lessons' },
    { id: 'inputs', name: 'Inputs' },
    { id: 'keys', name: 'Keys' },
    { id: 'wrong', name: 'When something goes wrong' },
  ];

  /** The address holds the screen's name after the #, so these move the page themselves. */
  function jump(id: string) {
    const h = document.getElementById(`guide-${id}`);
    h?.scrollIntoView({ block: 'start' });
    h?.focus({ preventScroll: true });
  }

  const FIRST = [
    { name: 'Learn your first characters', what: 'Choose a lesson, hear its new characters and copy them.', to: ['practice'], go: 'Open Practice' },
    { name: 'Practise sending', what: 'Send short words with your key, the touch key or the space bar, and see what BeepBeep read.', to: ['practice', 'send'], go: 'Open Send drill' },
    { name: 'Learn how to make a contact', what: 'Work through a contact with another station, one reply at a time.', to: ['qso', 'learn'], go: 'Open Learn QSOs' },
  ];

  const WORDS = [
    { word: 'dit, dah', what: 'A dit is a short sound. A dah lasts as long as 3 dits.' },
    { word: 'wpm', what: 'Speed is measured in words per minute. One word lasts as long as PARIS and the gap after it.' },
    { word: 'callsign', what: 'A callsign identifies a station, for example 9V1NE.' },
    { word: 'QSO', what: 'A QSO is a contact between two stations.' },
    { word: 'CQ', what: 'CQ invites any station to answer.' },
    { word: 'DE', what: 'DE means "from". It goes before your callsign.' },
    { word: 'QTH', what: 'QTH means location.' },
    { word: 'RST', what: 'An RST report gives 3 figures for readability, strength and tone. 599 is the highest report.' },
    { word: 'prosign', what: 'A prosign joins letters into one character. BeepBeep draws a line over them.' },
  ];

  const START = [
    { when: 'A phone and a few minutes', go: 'Pocket', to: ['pocket'], what: 'Type what you hear on your keyboard or the on-screen keys.' },
    { when: 'A phone to send with', go: 'Touch key', to: ['setup'], what: 'Pick Touch key as your input. A keying pad appears at the bottom of the screen during sending drills.' },
    { when: 'A key with a radio or a practice buzzer', go: 'Setup', to: ['setup'], what: 'Start the microphone and send V V V to calibrate, then open Send drill under Practice.' },
    { when: 'A computer and no key', go: 'Setup', to: ['setup'], what: 'Hold Space to send with a straight key on the keyboard, or use [ and ] (or Z and X) as paddles.' },
    { when: 'A key and a VBand USB adapter', go: 'Setup', to: ['setup'], what: 'A VBand USB adapter plugs a real straight key or paddles into a computer as keyboard keys. Plug it in, then pick Straight key or Paddles A or B in Setup. Left Ctrl works the straight key or dit paddle; right Ctrl works the dah paddle.' },
    { when: 'Enough characters for a contact', go: 'QSO', to: ['qso'], what: 'Choose a kind of contact. A simulated station answers what you send.' },
    { when: 'A radio to listen to', go: 'Radio', to: ['radio'], what: "Run your radio's audio into the microphone, or put your device near its speaker, and press Start to decode live." },
  ];

  const AREAS = [
    { name: 'Practice', to: ['practice'], what: 'Choose a lesson and start today\'s practice, or open any drill.' },
    { name: 'Pocket', to: ['pocket'], what: 'Copy short rounds of characters, words, callsigns or your own set, with an on-screen keyboard.' },
    { name: 'QSO', to: ['qso'], what: 'Learn the parts of a contact or practise with a simulated station.' },
    { name: 'Progress', to: ['progress'], what: 'See your speeds, your accuracy for each character, your spacing slips, your recent sends and your QSO log.' },
    {
      name: 'Radio',
      to: ['radio'],
      what: 'Radio decodes Morse off a real radio. It reads up to 8 signals at the same time. The signal you follow shows in large text and the rest are listed by pitch. Copy any signal or save a timestamped .txt transcript.',
    },
    { name: 'Settings', to: ['settings'], what: 'Change your speeds, the pitch, spoken answers, band conditions and how you key, and back up your progress.' },
    { name: 'Signal bar', to: ['setup'], what: 'The signal bar shows your input. With the microphone on, it also shows the pitch. Press it to open Setup.' },
  ];

  const WRONG = [
    { name: 'I cannot hear the Morse', to: ['settings'], what: 'Under Sound in Settings, press Play a test tone, then raise the volume there and on your device.' },
    { name: 'The microphone cannot hear my key', to: ['setup'], what: 'In Setup, start the microphone and move it closer to the key. The input level rises when it hears the tone. Test your input shows what BeepBeep reads.' },
    { name: 'I cannot find a character', to: ['practice', 'lessons'], what: 'In All lessons, type it under Find a character to see which lesson adds it.' },
  ];

  const INPUTS = [
    { name: 'Microphone', key: 'Put your radio or practice buzzer near the microphone.', when: 'Use it when you have a key that makes a tone.' },
    { name: 'Touch key', key: 'Hold the pad at the bottom of the screen.', when: 'Use it on a phone or tablet without a key.' },
    { name: 'Straight key (keyboard)', key: 'Hold Space. A VBand USB adapter uses left Ctrl.', when: 'Use it at a computer without a key, or with a straight key on a VBand USB adapter.' },
    { name: 'Paddles A or B (keyboard)', key: 'Press [ or Z for dit and ] or X for dah. A VBand USB adapter uses left and right Ctrl.', when: 'Use it to practise paddles on a keyboard, or with real paddles on a VBand USB adapter. A and B are the 2 standard ways paddles work when you squeeze both.' },
  ];
</script>

{#snippet up()}<button type="button" class="up" onclick={() => jump('top')}>Back to the top of the Guide</button>{/snippet}

<section class="guide">
  <h1 id="guide-top">Guide</h1>
  <nav class="jump" aria-label="On this page">
    {#each PARTS as p (p.id)}<button type="button" onclick={() => jump(p.id)}>{p.name}</button>{/each}
  </nav>

  <ul class="first">
    {#each FIRST as f, i (f.name)}
      <li>
        <div><strong>{f.name}</strong><span>{f.what}</span></div>
        <Button kind={i ? 'secondary' : 'primary'} href={href(...f.to)}>{f.go}</Button>
      </li>
    {/each}
  </ul>

  <div class="block">
    <h2 id="guide-start" tabindex="-1">Where to start</h2>
    <table>
      <thead><tr><th>You have</th><th>Go to</th><th>What to do</th></tr></thead>
      <tbody>
        {#each START as s (s.when)}
          <tr><td>{s.when}</td><td><a href={href(...s.to)}>{s.go}</a></td><td>{s.what}</td></tr>
        {/each}
      </tbody>
    </table>
    {@render up()}
  </div>

  <div class="block">
    <h2 id="guide-words" tabindex="-1">Words</h2>
    <dl class="areas">
      {#each WORDS as w (w.word)}
        <div><dt>{w.word}</dt><dd>{w.what}</dd></div>
      {/each}
    </dl>
    {@render up()}
  </div>

  <div class="block">
    <h2 id="guide-places" tabindex="-1">Where things are</h2>
    <dl class="areas">
      {#each AREAS as a (a.name)}
        <div><dt><a href={href(...a.to)}>{a.name}</a></dt><dd>{a.what}</dd></div>
      {/each}
    </dl>
    {@render up()}
  </div>

  <div class="block">
    <h2 id="guide-lessons" tabindex="-1">Lessons</h2>
    <ul>
      <li>Pressing Start on Practice opens the first step of today's checklist. As you finish each step, a button above the drill takes you to the next one.</li>
      <li>Most drills use your lesson's characters. Some use full contacts or your own text. Move between lessons with the arrows on Practice or Pocket, or open All lessons to pick one directly.</li>
      <li>A full Copy drill round with your lesson's characters, or a full Pocket Characters round, can suggest the next lesson. You need at least 90% on the Koch course and 80% on the LICW track.</li>
      <li>Koch lessons add 1 character at a time, starting with 2. LICW lessons add up to 3 characters at a time across BC1 and BC2. If you are in an LICW class, turn on In an LICW class in Settings to start the carousel where you joined.</li>
      <li>On the LICW track, Practice lists the syllabus exercises for BC1 through ADV 3, TTR+ and OverLearn, each with short instructions. Any exercise can also play your own pasted text or a .txt file.</li>
      <li>LICW strict mode (in Settings) hides rhythm drawings and the character reference. In scored copying rounds the written answers appear at the end. Live decoder shows the text after you pause. In BC1 and BC2, strict mode hides the paddle options. You can use the microphone, Touch key or Straight key on the keyboard.</li>
    </ul>
    {@render up()}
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
    <p class="muted small">Switch inputs at any time in <a href={href('setup')}>Setup</a> or Settings. The signal bar shows your input on screens that use it.</p>
    {@render up()}
  </div>

  <div class="block">
    <h2 id="guide-keys" tabindex="-1">Keys</h2>
    <ul>
      <li><span class="mono">Enter</span> starts a drill. <span class="mono">Esc</span> stops a running drill (or finishes early in Copy drill, Callsign and word sprint and Pocket), and leaves it otherwise.</li>
      <li>On Radio, <span class="mono">Enter</span> starts listening, <span class="mono">Esc</span> stops it, and the arrow keys move through the signal list.</li>
      <li><span class="mono">Alt + ↑</span> and <span class="mono">Alt + ↓</span> change your character speed, unless your lesson sets it.</li>
      <li>On a computer, <span class="mono">?</span> opens the list of shortcuts while no drill is running. <button type="button" class="open" onclick={() => (shortcuts.open = true)}>Show keyboard shortcuts</button></li>
      <li><span class="mono">Alt + R</span> replays the sound while you type an answer in Copy drill, Callsign and word sprint or Pocket.</li>
      <li>On a phone or tablet, use the controls in each drill. You can change speeds in Practice or Settings.</li>
      <li>On iPhone and iPad, tap Turn sound on to check that you can hear a sound. You may hear Morse even when the silent switch is on.</li>
    </ul>
    {@render up()}
  </div>

  <div class="block">
    <h2 id="guide-wrong" tabindex="-1">When something goes wrong</h2>
    <dl class="areas">
      {#each WRONG as w (w.name)}
        <div><dt><a href={href(...w.to)}>{w.name}</a></dt><dd>{w.what}</dd></div>
      {/each}
    </dl>
    {@render up()}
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

  .up,
  .open {
    align-self: flex-start;
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--muted);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  h1:focus,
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

  .guide .first {
    max-width: none;
    padding: 0;
    gap: 0;
    list-style: none;
    border-top: var(--hairline) solid var(--line);
  }

  .first li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-1) var(--s-3);
    padding: var(--s-2) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .first div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .first :global(.btn) {
    flex: none;
    min-width: 168px;
  }

  @media (max-width: 600px) {
    .first li {
      flex-direction: column;
      align-items: stretch;
    }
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
