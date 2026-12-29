<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import KeyTape from '../ui/KeyTape.svelte';
  import Button from '../ui/Button.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import TokenText from '../ui/TokenText.svelte';
  import KeyTest from '../ui/KeyTest.svelte';
  import SampleRecorder from '../ui/SampleRecorder.svelte';
  import Icon from '../ui/Icon.svelte';
  import { engine } from '../lib/audio/engine';
  import { LiveDecoder, type InputSource } from '../lib/audio/live';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { href, route } from '../lib/state/router.svelte';
  import { signal, touchKeyArea, startMic, stopMic } from '../lib/state/signal.svelte';
  import { textTokens } from '../lib/util/text';
  import { playCw, sendInput, straightOnly } from '../lib/train/session';
  import { outputsToText } from '../lib/decoder/pipeline';

  // The touch key pad stays in place while this screen is open.
  $effect(() => touchKeyArea());

  let devices = $state<MediaDeviceInfo[]>([]);
  let spec = $state<{ hz: number[]; db: number[] }>({ hz: [], db: [] });
  let cal = $state<'idle' | 'listening' | 'settling' | 'done'>('idle');
  let calText = $state('');
  let calNote = $state('');
  let poll: ReturnType<typeof setInterval> | null = null;
  let calLive: LiveDecoder | null = null;

  onMount(() => {
    void refreshDevices();
    poll = setInterval(async () => {
      if (signal.micOn) spec = await engine.spectrum();
    }, 250);
  });

  onDestroy(() => {
    // A calibration still waiting for the microphone gives up.
    calRun++;
    if (poll) clearInterval(poll);
    // Left in the middle of calibrating: put back the squelch it took off.
    if (cal === 'listening' || cal === 'settling') engine.command({ type: 'squelch', db: settings.squelchDb });
    calLive?.stop();
    calUnsub?.();
    stopCalTimer();
  });

  async function refreshDevices() {
    devices = await engine.inputDevices().catch(() => []);
  }

  async function micOn() {
    await startMic();
    await refreshDevices();
  }

  async function changeDevice(id: string) {
    settings.micDeviceId = id;
    if (signal.micOn) await startMic();
  }

  function pin(hz: number | null) {
    settings.pinnedHz = hz;
    engine.command({ type: 'pin', hz });
  }

  /** Levels heard while calibrating: the tone over the room (while keyed) and the room. */
  let calLevels: { rise: number[]; floor: number[] } = { rise: [], floor: [] };
  let calUnsub: (() => void) | null = null;
  let calPin = $state<number | null>(null);
  let calLevelNote = $state('');
  /** The last calibration read the Vs: the drills are next. */
  let calGood = $state(false);
  const CAL_SECONDS = 9;
  let calLeft = $state(CAL_SECONDS);
  let calTimer: ReturnType<typeof setInterval> | null = null;
  /** Each start, or start over, of a calibration; an older one still starting gives way. */
  let calRun = 0;

  function stopCalTimer() {
    if (calTimer) clearInterval(calTimer);
    calTimer = null;
  }

  /** Waiting for the microphone: Calibrate again does nothing until it is on. */
  let calWaiting = false;

  async function calibrate() {
    if (calWaiting) return;
    const run = ++calRun;
    engine.stopAll();
    stopCalTimer();
    if (settings.input === 'mic' && !signal.micOn) {
      calWaiting = true;
      try {
        await micOn();
      } finally {
        calWaiting = false;
      }
    }
    if (run !== calRun) return;
    if (settings.input === 'mic' && !signal.micOn) {
      cal = 'idle';
      calNote = `Turn the microphone on before calibrating. ${signal.error}`.trim();
      return;
    }
    calReq++;
    calText = '';
    calNote = '';
    calGood = false;
    calLevelNote = '';
    calPin = null;
    calLeft = CAL_SECONDS;
    cal = 'listening';
    if (settings.input === 'mic') {
      // Measure from scratch: an old squelch must not hide a quieter tone.
      engine.command({ type: 'squelch', db: null });
      calLevels = { rise: [], floor: [] };
      calUnsub?.();
      calUnsub = engine.onEvents((events) => {
        for (const e of events) {
          if (e.type !== 'status') continue;
          if (e.keyDown) calLevels.rise.push(e.snr);
          else calLevels.floor.push(e.floor);
        }
      });
    }
    calLive?.stop();
    const live = (calLive = new LiveDecoder({
      source: sendInput(),
      charWpm: settings.sendWpm,
      pitch: settings.pitch,
      onOutput: () => {
        const n = ++calReq;
        void calLive?.settled().then((o) => {
          if (n === calReq && cal === 'listening') calText = outputsToText(o);
        });
      },
    }));
    await live.start();
    if (run !== calRun) {
      // Started over while this one was starting: it was stopped before it attached.
      live.stop();
      return;
    }
    calTimer = setInterval(() => {
      if (--calLeft <= 0) void finishCal();
    }, 1000);
  }

  /** What to send, heard first. It stops before anything is measured. */
  function hearV() {
    engine.stopAll();
    void playCw('V V V', { charWpm: Math.max(12, settings.sendWpm), effectiveWpm: Math.max(12, settings.sendWpm), plain: true });
  }

  let calReq = 0;

  async function finishCal() {
    if (!calLive || cal !== 'listening') return;
    stopCalTimer();
    cal = 'settling';
    calLive.flush();
    // The second pass: decoded again with the whole calibration's timing.
    await calLive.settle();
    calLive.stop();
    calUnsub?.();
    calUnsub = null;
    calText = calLive.text;
    const mic = settings.input === 'mic';
    const vs = (calText.match(/V/g) ?? []).length;
    const marks = calLive.marks.length;
    const model = calLive.decoder.model();
    const wpm = calLive.decoder.wpm;
    // Inside a letter the gap is one dit by the book; hand keying often runs longer.
    const inner = model.gapModel ? model.elemGap / model.dit : null;
    if (!marks) {
      calNote = mic
        ? "The microphone didn't pick up a clear tone. Turn up the sound from your key or move the microphone closer."
        : 'No keying was detected. Hold the key down for each dit and dah.';
    } else if (vs >= 2 && (!mic || marks <= vs * 4 + 2)) {
      settings.sendWpm = Math.round(wpm);
      calGood = true;
      const where = mic && signal.pitch ? ` at ${Math.round(signal.pitch)} Hz` : '';
      const gaps = inner !== null && inner >= 1.8 ? ` The gaps inside your letters are ${inner.toFixed(1)} dits long; the standard is 1.` : '';
      calNote = `Your key came through at ${Math.round(wpm)} wpm${where} (${vs} Vs read), and that speed is now saved.${gaps}`;
    } else if (mic && marks > (vs || 3) * 4 + 2) {
      calNote = "The tone is breaking up. Turn your key's volume down a little, or move the microphone further away.";
    } else {
      calNote = `${calText ? `That read as ${calText}` : 'Nothing clear came through'}. V is 3 dits and a dah; keep the gaps inside each V shorter than the gaps between them.`;
    }
    if (mic) checkLevels(vs >= 2 && marks <= vs * 4 + 2);
    cal = 'done';
  }

  const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

  /**
   * How far the tone stood above the room while keyed. A good calibration sets
   * the squelch at half that rise (9 to 20 dB): room sounds quieter than that
   * never key. The locked tone is offered for pinning.
   */
  function checkLevels(good: boolean) {
    if (calLevels.rise.length < 3) {
      engine.command({ type: 'squelch', db: settings.squelchDb });
      return;
    }
    const rise = Math.round(median(calLevels.rise));
    if (good) {
      settings.squelchDb = Math.max(9, Math.min(20, Math.round(rise / 2)));
      calLevelNote = `Your tone is ${rise} dB above room noise, so sounds quieter than ${settings.squelchDb} dB above the room will be ignored.`;
    } else {
      calLevelNote = `Your tone is ${rise} dB above room noise. Squelch (sounds quieter than this are ignored) ${settings.squelchDb ? `stayed at ${settings.squelchDb} dB` : 'did not change'}.`;
    }
    if (rise < 15) calLevelNote += ' The tone is faint. Turn up the sound from your key or move the microphone closer.';
    engine.command({ type: 'squelch', db: settings.squelchDb });
    if (good && signal.pitch && (!settings.pinnedHz || Math.abs(settings.pinnedHz - signal.pitch) > 10)) calPin = Math.round(signal.pitch);
  }

  function clearSquelch() {
    settings.squelchDb = null;
    engine.command({ type: 'squelch', db: null });
  }

  // Drawn at the container's pixel width so the axis text stays 13 px.
  let specWidth = $state(0);
  const W = $derived(Math.max(240, specWidth || 600));
  const H = 160;
  const path = $derived.by(() => {
    if (!spec.hz.length) return '';
    const lo = spec.hz[0];
    const hi = spec.hz[spec.hz.length - 1];
    const max = Math.max(...spec.db);
    const min = max - 60;
    return spec.hz
      .map((hz, i) => {
        const x = ((hz - lo) / (hi - lo)) * W;
        const y = H - Math.max(0, Math.min(1, (spec.db[i] - min) / 60)) * H;
        return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join('');
  });
  const lo = $derived(spec.hz[0] ?? 200);
  const hi = $derived(spec.hz[spec.hz.length - 1] ?? 1500);
  const xOf = (hz: number) => ((hz - lo) / (hi - lo)) * W;

  /** The pitch under a press on the picture. */
  function pinAt(e: MouseEvent) {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    setPitch(lo + ((e.clientX - r.left) / r.width) * (hi - lo));
  }

  /** Moves the pinned pitch, within the band the detector searches. */
  function setPitch(hz: number) {
    if (Number.isFinite(hz)) pin(Math.max(300, Math.min(1200, Math.round(hz))));
  }

  const ON = (v: boolean | null) => (v === null ? 'not reported' : v ? 'on' : 'off');

  const DRILL: Record<string, string> = {
    live: 'Live decoder', send: 'Send drill', 'hear-send': 'Hear it, send it', copy: 'Copy drill', familiarity: 'Spot the new character',
    pair: 'Tell two apart', ttr: 'Time to recognise', ifr: 'Sound surfing', 'head-copy': 'Head copy', sprint: 'the sprint', class: 'the exercise',
  };

  // A way back to the screen you came from: a lesson, a drill, a QSO.
  const back = $derived.by(() => {
    const p = route.prev;
    if (!p || !p.length || p[0] === 'setup') return null;
    const label =
      p[0] === 'qso' && p[1] === 'learn' && p[2]
        ? 'Back to the lesson'
        : p[0] === 'qso'
          ? 'Back to the QSO'
          : p[0] === 'practice' && p[1]
            ? DRILL[p[1]] ? `Back to ${DRILL[p[1]]}` : 'Back to the drill'
            : 'Back to where you were';
    return { path: p, label };
  });
</script>

<section class="setup">
  <div class="title">
    <h1>Input setup</h1>
    {#if back}<a class="back" href={href(...back.path)}>{back.label}</a>{/if}
  </div>

  <div class="row">
    <!-- The input in use: on a BC lesson in strict mode, saved paddles key as the straight key. -->
    <Segmented
      label="Input"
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
  {#if settings.input === 'straight' || settings.input === 'iambicA' || settings.input === 'iambicB'}
    <p class="muted small">
      Use Space (or [ and ]) for a straight key, and [ and ] (or Z and X) for paddles. A real key on a VBand USB adapter
      works the same way: left Ctrl is the straight key or the dit paddle, and right Ctrl is the dah paddle.
    </p>
  {/if}
  {#if straightOnly()}
    <p class="muted">LICW strict mode hides the paddle options in BC1 and BC2. The microphone, Touch key and Straight key still work.</p>
  {/if}

  {#if settings.input === 'mic'}
    <div class="block">
      <div class="row">
        {#if signal.micOn}
          <Button onclick={stopMic}>Stop microphone</Button>
        {:else}
          <Button kind="primary" onclick={micOn} disabled={signal.starting || !engine.micSupported}>Start microphone</Button>
        {/if}
        {#if devices.length > 1}
          <label class="select">
            <span class="label">Device</span>
            <select value={settings.micDeviceId} onchange={(e) => changeDevice((e.currentTarget as HTMLSelectElement).value)}>
              <option value="">Default</option>
              {#each devices as d (d.deviceId)}<option value={d.deviceId}>{d.label || 'Microphone'}</option>{/each}
            </select>
          </label>
        {/if}
      </div>
      {#if !engine.micSupported}
        <p class="warn">Open BeepBeep over HTTPS to use the microphone.</p>
      {/if}
      {#if signal.error}<p class="warn">{signal.error}</p>{/if}
      {#if signal.info}
        <dl class="facts">
          <div><dt class="label">Device</dt><dd>{signal.info.label}</dd></div>
          <div><dt class="label">Echo cancellation</dt><dd>{ON(signal.info.echoCancellation)}</dd></div>
          <div><dt class="label">Noise suppression</dt><dd>{ON(signal.info.noiseSuppression)}</dd></div>
          <div><dt class="label">Auto gain</dt><dd>{ON(signal.info.autoGainControl)}</dd></div>
          <div><dt class="label">Sample rate</dt><dd class="num">{signal.info.sampleRate} Hz</dd></div>
        </dl>
        {#if signal.info.echoCancellation || signal.info.noiseSuppression || signal.info.autoGainControl}
          <p class="warn">Your browser left voice processing on, which can chop up steady tones.</p>
        {/if}
        {#if signal.info.bluetooth}
          <p class="warn">Bluetooth can make the tone harder to read. Try the built-in microphone or wired earphones.</p>
        {/if}
      {/if}
    </div>

    {#if !signal.micOn}
      <div class="block">
        <h2>Your tone</h2>
        <p class="spec waiting muted">Your key's tone and pitch appear here once the microphone is on.</p>
      </div>
    {:else}
      <div class="block">
        <h2>Your tone</h2>
        <div class="spec-wrap" bind:clientWidth={specWidth}>
        <!-- A press on the picture pins the pitch there. The keyboard has the Pin button and the number box. -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <svg class="spec" viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label="Input spectrum, 200 to 1500 Hz" onclick={pinAt}>
          <rect x={xOf(300)} y="0" width={xOf(1200) - xOf(300)} height={H} class="band" />
          <!-- 20 and 40 dB below the loudest sound. -->
          {#each [20, 40] as d (d)}<line x1="0" x2={W} y1={(d / 60) * H} y2={(d / 60) * H} class="grid" />{/each}
          {#if settings.pinnedHz}<rect x={xOf(settings.pinnedHz - 75)} y="0" width={xOf(settings.pinnedHz + 75) - xOf(settings.pinnedHz - 75)} height={H} class="near" />{/if}
          {#if path}<path d={path} class="line" />{/if}
          {#if signal.pitch}<line x1={xOf(signal.pitch)} x2={xOf(signal.pitch)} y1="0" y2={H} class="lock" />{/if}
          {#each [400, 600, 800, 1000, 1200] as t (t)}<text x={xOf(t)} y={H - 4} class="tick" text-anchor="middle">{t}</text>{/each}
        </svg>
        </div>
        <div class="tone">
          {#if settings.pinnedHz}
            <div class="stepper">
              <Button kind="secondary" label="5 Hz lower" onclick={() => setPitch((settings.pinnedHz ?? 600) - 5)}><Icon name="minus" size={18} /></Button>
              <label class="hz">
                <span class="sr">Pinned pitch</span>
                <input
                  class="num"
                  type="number"
                  inputmode="numeric"
                  min="300"
                  max="1200"
                  step="1"
                  value={settings.pinnedHz}
                  onchange={(e) => setPitch(Number((e.currentTarget as HTMLInputElement).value))}
                />
                <span class="muted">Hz</span>
              </label>
              <Button kind="secondary" label="5 Hz higher" onclick={() => setPitch((settings.pinnedHz ?? 600) + 5)}><Icon name="plus" size={18} /></Button>
            </div>
            <Button kind="quiet" onclick={() => pin(null)}>Unpin</Button>
          {:else}
            <span class="muted">{#if signal.pitch}Heard at <span class="num">{Math.round(signal.pitch)} Hz</span>{:else}Searching 300 to 1200 Hz{/if}</span>
            <Button kind={signal.pitch ? 'primary' : 'secondary'} onclick={() => setPitch(signal.pitch ?? 600)}>Pin {Math.round(signal.pitch ?? 600)} Hz</Button>
          {/if}
        </div>
        <p class="muted small">
          Press the graph at your key's pitch, or send a few Vs and pin the pitch that appears. If your pitch drifts later, BeepBeep follows it.
        </p>
        <div class="row between">
          <p class="muted small">
            The input is at {Math.round(signal.level)} dB (decibels), with the tone {Math.round(signal.snr)} dB above room noise.{#if settings.squelchDb}
              Calibration set squelch to {settings.squelchDb} dB, so quieter sounds are ignored.{/if}
          </p>
          {#if settings.squelchDb}<Button kind="quiet" onclick={clearSquelch}>Clear squelch</Button>{/if}
        </div>
      </div>
    {/if}
    {#if __DEBUG__}<SampleRecorder />{/if}
  {/if}

  <!-- One decoder at a time: calibrating has the key to itself. -->
  {#if cal !== 'listening' && cal !== 'settling' && (settings.input !== 'mic' || signal.micOn)}
    <div class="block">
      <h2>Test your input</h2>
      {#key sendInput()}<KeyTest source={sendInput()} />{/key}
    </div>
  {/if}

  <div class="block">
    <h2>Calibrate</h2>
    <p class="muted">Send <span class="mono">V V V</span> to measure your sending speed{settings.input === 'mic' ? ' and check your tone' : ''}.</p>
    {#if cal === 'listening'}
      <p class="muted">Send <span class="mono">V V V</span>. You have {calLeft} {calLeft === 1 ? 'second' : 'seconds'} left.</p>
      <div class="left" aria-hidden="true"><span style:width="{(calLeft / CAL_SECONDS) * 100}%"></span></div>
      {#if !strict()}<KeyTape live={() => calLive} />{/if}
    {/if}
    {#if calText}<TokenText tokens={textTokens(calText).map((t) => ({ t }))} size="l" />{/if}
    {#if calNote}<p>{calNote}</p>{/if}
    {#if calLevelNote}<p>{calLevelNote}</p>{/if}
    {#if calPin}
      <div class="row">
        <Button kind="primary" onclick={() => { pin(calPin); calPin = null; }}>Pin {calPin} Hz</Button>
        <span class="muted small">Pin this pitch and BeepBeep listens near it first.</span>
      </div>
    {/if}
    <div class="row">
      {#if cal === 'listening'}
        <Button kind="primary" onclick={finishCal}>Done</Button>
        <Button kind="secondary" onclick={calibrate}>Start over</Button>
      {:else}
        <Button kind={cal === 'idle' && (settings.input !== 'mic' || (signal.micOn && !!settings.pinnedHz)) ? 'primary' : 'secondary'} onclick={calibrate} disabled={cal === 'settling'}>Calibrate</Button>
        <Button onclick={hearV} disabled={cal === 'settling'}>Hear V</Button>
        {#if cal === 'done' && calGood}<Button kind={calPin ? 'secondary' : 'primary'} href={back ? href(...back.path) : href('practice', 'send')}>{back ? back.label : 'Open Send drill'}</Button>{/if}
      {/if}
    </div>
  </div>

  <div class="block notes">
    <h2>Notes</h2>
    <ul>
      <li>Keep the microphone within a metre of your radio or practice buzzer, and wear headphones for the app's own audio.</li>
      {#if __DEBUG__}
        <li>Debug server: recorded samples are saved on the machine serving this page.</li>
      {:else}
        <li>All microphone audio stays on your device and is never uploaded.</li>
      {/if}
      <li>On iPhone, keep BeepBeep in the foreground while the microphone is listening.</li>
    </ul>
  </div>
</section>

<style>
  /* The time left to send in, running down. */
  .left {
    height: 4px;
    background: var(--line);
  }

  .left span {
    display: block;
    height: 100%;
    background: var(--signal);
    transition: width 1s linear;
  }

  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--s-1) var(--s-3);
  }

  .back {
    font-size: var(--size-s);
  }

  .setup {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    width: 100%;
    max-width: 760px;
    margin: 0 auto;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .block h2 {
    font-size: var(--size-l);
  }

  .row {
    display: flex;
    gap: var(--s-2);
    align-items: flex-end;
    flex-wrap: wrap;
  }

  .between {
    justify-content: space-between;
    align-items: baseline;
  }

  .select {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  select {
    min-height: var(--target);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    padding: 0 var(--s-1);
    max-width: 320px;
  }

  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1) var(--s-4);
    margin: var(--s-1) 0 0;
  }

  .facts div {
    display: flex;
    flex-direction: column;
  }

  .facts dd {
    margin: 0;
  }

  .warn {
    border-left: 2px solid var(--signal);
    padding-left: var(--s-1);
  }

  .tone {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
  }

  .stepper {
    display: flex;
    align-items: center;
    gap: var(--s-1);
  }

  .stepper :global(.btn) {
    padding: 0 var(--s-1);
  }

  .hz {
    display: flex;
    align-items: baseline;
    gap: var(--s-half);
  }

  .hz input {
    width: 7ch;
    min-height: var(--target);
    padding: 0 var(--s-1);
    text-align: center;
    font-size: var(--size-l);
    background: var(--surface);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .spec {
    display: block;
    box-sizing: border-box;
    width: 100%;
    height: 160px;
    border: var(--hairline) solid var(--line);
    background: var(--well);
    border-radius: var(--radius);
    cursor: crosshair;
  }

  .band {
    fill: var(--surface-2);
  }

  .line {
    fill: none;
    stroke: var(--rx);
    stroke-width: 1.5;
  }

  .grid {
    stroke: var(--line);
    stroke-width: 1;
  }

  /* Where BeepBeep listens first: 75 Hz either side of the pinned pitch. */
  .near {
    fill: var(--signal-soft);
  }

  .lock {
    stroke: var(--signal);
    stroke-width: 2;
  }

  .tick {
    font-size: var(--size-s);
    fill: var(--muted);
    font-family: var(--font-mono);
  }

  .small {
    font-size: var(--size-s);
  }

  .notes ul {
    margin: 0;
    padding-left: 1.2em;
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
    max-width: var(--reading);
  }

  .waiting {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 96px;
    padding: var(--s-2);
    border-radius: var(--radius);
    background: var(--well);
    text-align: center;
  }
</style>
