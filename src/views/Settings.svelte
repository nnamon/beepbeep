<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Button from '../ui/Button.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Select from '../ui/Select.svelte';
  import Slider from '../ui/Slider.svelte';
  import Toggle from '../ui/Toggle.svelte';
  import VoiceRecorder from '../ui/VoiceRecorder.svelte';
  import { applySettings, effectiveMix, settings, resetSettings } from '../lib/state/settings.svelte';
  import { areaOf } from '../lib/train/world';
  import { href } from '../lib/state/router.svelte';
  import { engine } from '../lib/audio/engine';
  import { voices } from '../lib/audio/speech';
  import { clearAll, exportAll, importAll, readExport, stored } from '../lib/state/db';
  import type { TrackId } from '../lib/train/courses';
  import { speedText } from '../lib/train/classes';
  import { courseSpeedsInUse, playCw, receiveSpeeds, sendInput, straightOnly } from '../lib/train/session';
  import type { InputSource } from '../lib/audio/live';
  import { textsOf } from '../lib/state/records';
  import { reloadFresh } from '../lib/state/update';

  let voiceList = $state<SpeechSynthesisVoice[]>([]);
  let showRecorder = $state(false);
  let dataNote = $state('');

  onMount(() => {
    voiceList = voices();
    if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => (voiceList = voices());
  });

  async function exportData() {
    let data;
    try {
      data = await exportAll();
    } catch {
      dataNote = 'Export failed because browser storage is unavailable.';
      return;
    }
    const blob = new Blob([JSON.stringify({ ...data, settings: $state.snapshot(settings) }, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const name = `beepbeep-${new Date().toISOString().slice(0, 10)}.json`;
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    dataNote = `BeepBeep has prepared ${name}. Check your downloads.`;
  }

  async function importData(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    dataNote = '';
    pending = null;
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      dataNote = 'That file is not a BeepBeep export. Nothing was changed.';
      return;
    }
    try {
      const v = readExport(data);
      const has = !!(data as { settings?: unknown }).settings;
      pending = {
        data,
        name: file.name,
        file: counts({ sessions: v.sessions.length, qsos: v.qsos.length, texts: textsOf(v.kv.find((r) => r.key === 'texts')?.value).length }),
        settings: has,
        here: counts(await stored()),
      };
      await tick();
      importBox?.focus();
      importBox?.scrollIntoView({ block: 'nearest' });
    } catch (err) {
      importFailed(err);
    }
  }

  /** A file that has been read and is waiting for a yes: what is in it, and what is here now. */
  let pending = $state.raw<{ data: unknown; name: string; file: string; settings: boolean; here: string } | null>(null);
  let importBox = $state<HTMLElement>();
  const some = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
  const counts = (c: { sessions: number; qsos: number; texts: number }) => `${some(c.sessions, 'session')}, ${some(c.qsos, 'QSO')} and ${some(c.texts, 'saved text')}`;

  function importFailed(err: unknown) {
    // The file's own problems come with a plain message; anything else is the browser's storage.
    const msg = (err as Error).message ?? '';
    dataNote = msg.endsWith('Nothing was changed.') ? msg : 'Import failed because browser storage is unavailable. Nothing was changed.';
  }

  function cancelImport() {
    pending = null;
    dataNote = 'Nothing was changed.';
  }

  async function replaceData() {
    const p = pending;
    if (!p) return;
    pending = null;
    try {
      await importAll(p.data);
      const s = (p.data as { settings?: unknown }).settings;
      if (s) applySettings(s);
      dataNote = `Imported ${p.file}.`;
    } catch (err) {
      importFailed(err);
    }
  }

  async function clearProgress() {
    if (
      !confirm(
        'Delete all progress on this device? This removes your scores, sessions, QSO log, Learn QSOs history, recent sends and recorded voice clips. Your saved texts and Pocket custom set are kept.',
      )
    )
      return;
    try {
      await clearAll();
      dataNote = 'Your progress was deleted.';
    } catch {
      dataNote = 'Progress could not be deleted because browser storage is unavailable.';
    }
  }

  let versionNote = $state('');
  async function freshReload() {
    versionNote = 'Loading the latest version.';
    if ((await reloadFresh()) === 'offline') versionNote = "You're offline. Connect to the internet before reloading so the app can fetch a fresh copy.";
  }

  function resetAll() {
    if (!confirm('Reset every setting to its default? Your progress, QSO log and saved texts are kept.')) return;
    resetSettings();
    dataNote = 'All settings have been reset to defaults.';
  }

  // Desktop Chrome has navigator.vibrate but no motor; offer it on touch devices only.
  const MIX_NAME = { asia: 'Asia-Pacific', europe: 'Europe', americas: 'the Americas', world: 'all over the world' } as const;
  const mixNote = $derived(
    settings.stationMix === 'auto'
      ? areaOf(settings.you)
        ? `Auto favours ${MIX_NAME[effectiveMix()]}, based on your callsign or region.`
        : 'Auto uses a worldwide mix. Add your callsign to hear more stations from your area.'
      : settings.stationMix === 'world'
        ? 'Stations come from all over the world.'
        : `Mostly ${MIX_NAME[settings.stationMix]}, with some stations from elsewhere.`,
  );
  const canVibrate =
    typeof navigator !== 'undefined' && 'vibrate' in navigator && window.matchMedia('(pointer: coarse)').matches;
  const tone = () => void engine.playText('VVV', { charWpm: 20, pitch: settings.pitch });

  const SECTIONS = ['Appearance', 'Your station', 'Course', 'Speed', 'Sound', 'Band conditions', 'Input', 'Data', 'Version'];
  const headingOf = (name: string) => document.getElementById(`set-${name.toLowerCase().replaceAll(' ', '-')}`);
  /** The section at the top of the screen, marked in the list of sections. */
  let here = $state(SECTIONS[0]);
  function onScroll() {
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    const passed = SECTIONS.filter((n) => (headingOf(n)?.getBoundingClientRect().top ?? Infinity) < 120);
    const now = atEnd && window.scrollY > 0 ? SECTIONS[SECTIONS.length - 1] : (passed[passed.length - 1] ?? SECTIONS[0]);
    if (now === here) return;
    here = now;
  }
  function jump(name: string) {
    const h = headingOf(name);
    h?.focus({ preventScroll: true });
    h?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
</script>

<svelte:window onscroll={onScroll} />

<section class="settings">
  <h1>Settings</h1>

  <div class="pick">
    <Select label="Section" options={SECTIONS.map((n) => ({ value: n, label: n }))} value={here} onchange={jump} />
  </div>
  <nav class="jump" aria-label="Settings sections">
    {#each SECTIONS as n (n)}<button type="button" class:on={n === here} aria-current={n === here ? 'true' : undefined} data-section={n} onclick={() => jump(n)}>{n}</button>{/each}
  </nav>

  <div class="groups">

  <div class="group">
    <h2 id="set-appearance" tabindex="-1">Appearance</h2>
    <Segmented
      label="Theme"
      bind:value={settings.theme}
      options={[
        { value: 'system', label: 'System' },
        { value: 'dark', label: 'Shack (dark)' },
        { value: 'light', label: 'Light' },
        { value: 'paper', label: 'Paper' },
      ]}
    />
    <p class="muted small">System switches between Shack and Light to match your device. Paper uses a cream background for daylight.</p>
  </div>

  <div class="group">
    <h2 id="set-your-station" tabindex="-1">Your station</h2>
    <div class="station">
      <label><span class="label">Callsign</span><input id="you-call" class="mono" bind:value={settings.you.call} autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="G4ABC" /></label>
      <label><span class="label">Name</span><input id="you-name" class="mono" bind:value={settings.you.name} autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ANN" /></label>
      <label><span class="label">Location (QTH)</span><input id="you-qth" class="mono" bind:value={settings.you.qth} autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="LEEDS" /></label>
      <label><span class="label">Region (optional)</span><input id="you-region" class="mono" bind:value={settings.you.state} autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="NSW, ON, JAPAN" /></label>
      <label><span class="label">SKCC (Straight Key Century Club) member number (optional)</span><input id="you-skcc" class="mono" bind:value={settings.you.skcc} autocapitalize="characters" autocomplete="off" spellcheck="false" /></label>
    </div>
    <p class="muted small">
      These details appear in QSOs (contacts between stations) and the My station option in Send drill. QTH means your
      location; Region (state, province or country) is sent after QTH and in SKCC, SST (the K1USN slow speed contest), POTA (Parks on the Air) and SOTA (Summits on the Air) exchanges. Leave Region blank for a city-state like Singapore.
    </p>
    <div class="field">
      <span class="label">Stations you hear</span>
      <Segmented
        label="Stations you hear"
        bind:value={settings.stationMix}
        options={[
          { value: 'auto', label: 'Auto' },
          { value: 'asia', label: 'Asia-Pacific' },
          { value: 'europe', label: 'Europe' },
          { value: 'americas', label: 'Americas' },
          { value: 'world', label: 'Worldwide' },
        ]}
      />
    </div>
    <p class="muted small">Choose where QSO stations and practice callsigns come from. {mixNote}</p>
  </div>

  <div class="group">
    <h2 id="set-course" tabindex="-1">Course</h2>
    <Segmented
      label="Course"
      bind:value={settings.track}
      onchange={(v: TrackId) => (settings.track = v)}
      options={[
        { value: 'koch', label: 'Classic Koch order' },
        { value: 'licw', label: 'LICW Beginners Carousel' },
      ]}
    />
    <Toggle
      bind:checked={settings.licwStrict}
      onchange={() => (settings.licwAsked = true)}
      label="LICW strict mode"
      detail="On the LICW track, strict mode hides rhythm drawings and the character reference. In scored copying rounds the written answers appear at the end. Live decoder shows the text after you pause. In BC1 and BC2, strict mode hides the paddle options."
    />
    <Toggle
      bind:checked={settings.licwEnrolled}
      label="In an LICW class"
      detail="Start the LICW carousel at the lesson where you joined your class."
    />
    <Toggle
      bind:checked={settings.autoNext}
      label="Go on after a right answer"
      detail="In Copy drill and Callsign and word sprint, the next one plays about 1 second after a right answer, and after a miss the drill waits for Next. In LICW strict mode the next one always follows, right or wrong."
    />
    <Toggle
      bind:checked={settings.useCourseSpeeds}
      label="Use lesson speeds"
      detail="On the LICW track, use the speeds set for your current lesson or stage. TTR+ and OverLearn use your own speeds."
    />
    <p class="muted small">
      Classic Koch order: K M R S U A P T L O W I . N J E F 0 Y , V G 5 / Q 9 Z H 3 8 B ? 4 2 7 C 1 D 6 X, followed by
      the prosigns BT AR SK KN BK. Most Koch trainers use this order (traced by LICW to Otto Lipmann, 1919).
    </p>
  </div>

  <div class="group">
    <h2 id="set-speed" tabindex="-1">Speed</h2>
    <div class="two">
      <Slider label="Receive: character speed" bind:value={settings.charWpm} min={3} least={5} max={45} unit="wpm" onchange={() => (settings.effectiveWpm = Math.min(settings.effectiveWpm, settings.charWpm))} />
      <Slider label="Receive: overall speed" bind:value={settings.effectiveWpm} min={3} max={45} limit={settings.charWpm} unit="wpm" />
    </div>
    <div class="hear-line">
      <p>You will hear {speedText(receiveSpeeds().charWpm, receiveSpeeds().effectiveWpm)}.</p>
      <Button onclick={() => { engine.stopAll(); void playCw('PARIS', { plain: true }); }}>Hear this speed</Button>
    </div>
    <div class="two">
      <Slider label="Your sending" bind:value={settings.sendWpm} min={5} max={45} unit="wpm" />
      <Slider label="Session length" bind:value={settings.sessionMinutes} min={5} max={45} step={5} unit="min" />
      <Slider label="Comfort speed" bind:value={settings.comfortWpm} min={5} max={45} unit="wpm" />
      <Slider label="Stretch speed" bind:value={settings.stretchWpm} min={5} max={50} unit="wpm" />
    </div>
    <p class="muted small">
      A longer session can add rounds to the steps in Today.
      Character speed sets how fast each character sounds; overall speed adds extra space between characters. Comfort speed
      and Stretch speed set how fast the Comfort and Stretch sessions play.
    </p>
    {#if courseSpeedsInUse()}
      <p class="muted small">Your lesson sets the receive speeds. Turn off Use lesson speeds to change them.</p>
    {/if}
    <Toggle
      bind:checked={settings.autoTaper}
      label="Raise the overall speed automatically"
      detail="A score of at least 85% in a full lesson round of Copy drill, Sound surfing or Head copy raises overall speed by 1 wpm, up to character speed. LICW strict mode does this even when this is off. It doesn't happen while your lesson sets the speeds."
    />
  </div>

  <div class="group">
    <h2 id="set-sound" tabindex="-1">Sound</h2>
    <div class="two">
      <Slider label="Pitch" bind:value={settings.pitch} min={400} max={1000} step={10} unit="Hz" onrelease={(hz) => { engine.stopAll(); void engine.playText('T', { charWpm: 14, pitch: hz }); }} />
      <Slider label="Volume" bind:value={settings.volume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onchange={(v) => engine.setVolume(v)} />
    </div>
    <div><Button onclick={tone}>Play a test tone</Button></div>
    <div class="field">
      <span class="label">Spoken answers</span>
      <Segmented
        label="Spoken answers"
        bind:value={settings.voice}
        options={[
          { value: 'builtin', label: 'Built-in' },
          { value: 'system', label: 'Device voice' },
          { value: 'recorded', label: 'My recordings' },
          { value: 'off', label: 'Off' },
        ]}
      />
    </div>
    {#if settings.voice === 'builtin'}
      <p class="muted small">BeepBeep plays recordings of characters and prosigns. Your device reads words aloud.</p>
    {:else if settings.voice === 'recorded'}
      <p class="muted small">If you haven't recorded a character, BeepBeep uses its own recording.</p>
    {/if}
    {#if settings.voice === 'system' && voiceList.length}
      <label class="select">
        <span class="label">Voice</span>
        <select bind:value={settings.voiceURI}>
          <option value="">Default</option>
          {#each voiceList as v (v.voiceURI)}<option value={v.voiceURI}>{v.name}</option>{/each}
        </select>
      </label>
    {/if}
    {#if settings.voice === 'recorded'}
      <Button onclick={() => (showRecorder = !showRecorder)}>{showRecorder ? 'Hide recorder' : 'Record clips'}</Button>
      {#if showRecorder}<VoiceRecorder />{/if}
    {/if}
    {#if canVibrate}
      <Toggle bind:checked={settings.vibrate} label="Vibrate" detail="On supported phones, you can feel each dit and dah during playback. This can give an answer away, so it doesn't vibrate in LICW strict mode." />
    {/if}
    <div class="field">
      <span class="label">Light while Morse plays</span>
      <Segmented
        label="Light while Morse plays"
        bind:value={settings.visualCue}
        options={[
          { value: 'off', label: 'Off' },
          { value: 'steady', label: 'Steady' },
          { value: 'flash', label: 'Flashing' },
        ]}
      />
    </div>
    <p class="muted small">
      A light at the top of the screen shows when the app is playing Morse. Steady stays on until the sound ends.
      Flashing follows each dit and dah, which can give an answer away. If the light is on, it stays steady in LICW strict mode.
    </p>
  </div>

  <div class="group">
    <h2 id="set-band-conditions" tabindex="-1">Band conditions</h2>
    <p class="muted small">
      These conditions apply to the copying drills, Pocket and the QSO simulator. LICW exercises, Spot the new character,
      Hear it, send it and Learn QSOs always play without them.
    </p>
    <Segmented label="Noise" bind:value={settings.noise} options={[{ value: 0, label: 'No noise' }, { value: 1, label: 'Light' }, { value: 2, label: 'Moderate' }, { value: 3, label: 'Heavy' }]} />
    <div class="three">
      <Slider label="Fading (QSB)" bind:value={settings.qsb} min={0} max={3} format={(v) => ['Off', 'Light', 'Moderate', 'Deep'][v]} />
      <Slider label="Interference (QRM)" bind:value={settings.qrm} min={0} max={2} format={(v) => ['Off', 'Weak', 'Strong'][v]} />
      <Slider label="Static (QRN)" bind:value={settings.qrn} min={0} max={3} format={(v) => ['Off', 'Light', 'Moderate', 'Heavy'][v]} />
    </div>
    <Toggle bind:checked={settings.humanFist} label="Hand-sent timing" detail="Morse from the app varies a little in its timing, as it does when a person sends it." />
    <Toggle bind:checked={settings.chirp} label="Chirp and drift" detail="The pitch changes slightly as each sound starts and drifts while the message plays." />
    <div><Button onclick={() => { engine.stopAll(); void playCw('CQ CQ DE 9V1NE K'); }}>Hear these conditions</Button></div>
  </div>

  <div class="group">
    <h2 id="set-input" tabindex="-1">Input</h2>
    <div class="field">
      <span class="label">Key with</span>
      <Segmented
        label="Key with"
        value={sendInput()}
        onchange={(v) => (settings.input = v)}
        options={[
          { value: 'mic' as InputSource, label: 'Microphone' },
          { value: 'touch' as InputSource, label: 'Touch key' },
          { value: 'straight' as InputSource, label: 'Straight key' },
          ...(straightOnly()
            ? []
            : [
                { value: 'iambicA' as InputSource, label: 'Paddles A' },
                { value: 'iambicB' as InputSource, label: 'Paddles B' },
              ]),
        ]}
      />
    </div>
    {#if straightOnly()}<p class="muted small">In BC1 and BC2, strict mode hides the paddle options. You can use the microphone, Touch key or Straight key on the keyboard.</p>{/if}
    <p class="muted small">
      Touch key puts a keying pad at the bottom of the screen during sending drills and QSOs. Straight key uses Space (or
      [ and ]); paddles use [ and ] (or Z and X). A real key on a VBand USB adapter works too: left Ctrl keys a straight
      key or dit paddle, and right Ctrl keys the dah paddle.
    </p>
    <div><Button href={href('setup')}>Test and calibrate your input</Button></div>
    <Toggle
      bind:checked={settings.headphones}
      label="Headphones"
      detail="With headphones, you can keep the microphone on while the other station sends during a QSO (a contact between two stations). Turn this off when using speakers."
    />
    <Slider label="Your turn ends after" bind:value={settings.overTimeout} min={1.5} max={6} step={0.5} unit="seconds of silence" />
    <div class="field">
      <span class="label">Timing notes</span>
      <Segmented
        label="Timing notes"
        bind:value={settings.sendTolerance}
        options={[
          { value: 'tight', label: 'Tight' },
          { value: 'normal', label: 'Normal' },
          { value: 'loose', label: 'Loose' },
        ]}
      />
    </div>
    <p class="muted small">Choose how much your timing can vary before BeepBeep points it out.</p>
    <Toggle
      bind:checked={settings.keepSends}
      label="Keep recent sends"
      detail="Live decoder and Send drill save the text and timing of your last 8 sends. You can replay them in Progress. No audio is saved."
    />
  </div>

  <div class="group">
    <h2 id="set-data" tabindex="-1">Data</h2>
    <p class="muted small">All progress stays in this browser. Export a backup file to move it to another device. The export includes your settings and saved texts. It leaves out recorded voice clips.</p>
    <div class="row">
      <Button onclick={exportData}>Export</Button>
      <label class="file">
        <span>Import</span>
        <input type="file" accept="application/json,.json" onchange={importData} />
      </label>
      <Button kind="quiet" onclick={resetAll}>Reset settings</Button>
      <Button kind="quiet" onclick={clearProgress}>Delete progress</Button>
    </div>
    {#if pending}
      <div class="import" role="group" aria-labelledby="import-heading" tabindex="-1" bind:this={importBox}>
        <h3 id="import-heading">Replace the data on this device?</h3>
        <p><span class="mono">{pending.name}</span> has {pending.file}. This device has {pending.here}.</p>
        <p>
          Importing the file replaces your progress, saved texts and Pocket custom set{pending.settings ? ', and your settings' : '. The file has no settings, so yours stay as they are'}.
          Your recorded voice clips stay on this device.
        </p>
        <div class="row">
          <Button onclick={exportData}>Export current data</Button>
          <Button onclick={cancelImport}>Cancel</Button>
          <Button kind="primary" onclick={replaceData}>Replace data</Button>
        </div>
      </div>
    {/if}
    {#if dataNote}<p class="small" role="status">{dataNote}</p>{/if}
  </div>

  <div class="group">
    <h2 id="set-version" tabindex="-1">Version</h2>
    <p class="small">
      BeepBeep {__APP_VERSION__} ({__APP_BUILD__}). See <a href={href('changes')}>Version history</a> for what changed (tapping the version number at the top opens it too).
    </p>
    <div><Button onclick={freshReload}>Reload the latest version</Button></div>
    <p class="muted small">
      Reload BeepBeep from the web if it still shows an older version. Your progress and settings stay on this device.
    </p>
    {#if versionNote}<p class="small" role="status">{versionNote}</p>{/if}
  </div>
  <p class="muted small">LICW is a trademark of the Long Island CW Club; BeepBeep is not affiliated with it.</p>
  </div>
</section>

<style>
  .settings {
    display: grid;
    grid-template-columns: 176px minmax(0, 760px);
    align-items: start;
    gap: var(--s-3) var(--s-6);
  }

  .settings > h1 {
    grid-column: 1 / -1;
  }

  .groups {
    display: flex;
    flex-direction: column;
    gap: var(--s-5);
    min-width: 0;
  }

  .jump {
    position: sticky;
    top: var(--s-2);
    display: flex;
    flex-direction: column;
    border-left: var(--hairline) solid var(--line);
  }

  .jump button {
    flex: none;
    min-width: var(--target-min);
    min-height: var(--target-min);
    padding: 0 var(--s-2);
    border: 0;
    border-left: 3px solid transparent;
    background: none;
    color: var(--muted);
    text-align: left;
    white-space: nowrap;
  }

  .jump button:hover {
    color: var(--ink);
  }

  .jump .on {
    border-left-color: var(--ink);
    color: var(--ink);
    font-weight: var(--weight-strong);
  }

  .pick {
    display: none;
  }

  /* On a phone the sections are a list at the top that stays in view and opens to show every name. */
  @media (max-width: 860px) {
    .settings {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--s-2);
    }

    .pick {
      position: sticky;
      top: 0;
      z-index: 4;
      display: block;
      margin: 0 calc(-1 * var(--s-2));
      padding: var(--s-1) var(--s-2);
      border-bottom: var(--hairline) solid var(--line);
      background: var(--bg);
    }

    .pick :global(.select) {
      flex-direction: row;
      align-items: center;
      gap: var(--s-2);
    }

    .pick :global(select) {
      flex: 1;
      max-width: none;
    }

    .jump {
      display: none;
    }
  }

  h2[tabindex='-1'] {
    scroll-margin-top: calc(var(--target) + var(--s-4));
    font-size: var(--size-l);
  }

  h2[tabindex='-1']:focus {
    outline: none;
  }

  .station {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    align-items: end;
    gap: var(--s-2);
  }

  .station label {
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
    min-width: 0;
  }

  .station input {
    min-height: var(--target);
    padding: 0 var(--s-1);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--size-field);
    text-transform: uppercase;
    width: 100%;
  }

  .station input::placeholder {
    text-transform: none;
    color: var(--muted);
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding-top: var(--s-2);
    border-top: var(--hairline) solid var(--line);
  }

  .two {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: var(--s-2) var(--s-4);
  }

  .three {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: var(--s-2) var(--s-4);
  }

  .import {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-2);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    overflow-wrap: anywhere;
  }

  .row {
    display: flex;
    gap: var(--s-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .small {
    font-size: var(--size-s);
  }

  .select {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-width: 320px;
  }

  select {
    min-height: var(--target);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    padding: 0 var(--s-1);
  }

  .file {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    padding: 0 var(--s-2);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    cursor: pointer;
    position: relative;
  }

  .file input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .file:focus-within {
    outline: 2px solid var(--signal);
    outline-offset: 2px;
  }

  .hear-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
  }
</style>
