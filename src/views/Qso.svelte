<script module lang="ts">
  import { againKind } from '../lib/state/today.svelte';
  import type { BotIdentity, BotTurn, Format, Opener, QsoBot } from '../lib/qso/bot';
  import type { FistReport } from '../lib/train/fist';
  import type { DecoderOutput } from '../lib/decoder/decoder';
  import type { Schedule } from '../lib/morse/schedule';

  export type FieldKey = 'call' | 'rst' | 'name' | 'qth' | 'state' | 'skcc' | 'serial';
  type Line = { from: 'bot' | 'you'; who: string; text: string };
  type Result = { station: BotIdentity; copied: Record<FieldKey, string> };
  /** A station transmission as played: the sound, and the keying the visual cue follows. */
  type Audio = { mix: Float32Array; schedule: Schedule };

  /**
   * A QSO left open when you went to another tab. It waits here, paused, and
   * the QSO screen picks it up when you come back (until the page reloads).
   */
  interface Kept {
    at: number;
    stage: 'paused' | 'copying';
    bot: QsoBot;
    format: Format;
    opener: Opener;
    crowd: number;
    botWpm: number;
    botEff: number;
    transcriptOn: boolean;
    lines: Line[];
    copied: Record<FieldKey, string>;
    results: Result[];
    started: number;
    away: number;
    sentMs: number;
    lastAudio: Audio | null;
    lastTurns: BotTurn[];
    interrupted: boolean;
    pastOutputs: DecoderOutput[];
    sendReport: FistReport | null;
    sendNote: string;
  }
  let kept: Kept | null = null;
</script>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import Icon from '../ui/Icon.svelte';
  import { listed } from '../lib/util/list';
  import { drillFocus } from '../lib/state/focus.svelte';
  import { holdReload } from '../lib/state/update';
  import Button from '../ui/Button.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Slider from '../ui/Slider.svelte';
  import Toggle from '../ui/Toggle.svelte';
  import TokenText, { type Tok } from '../ui/TokenText.svelte';
  import InputHelp from '../ui/InputHelp.svelte';
  import { guideFor } from '../lib/qso/guide';
  import KeyTape from '../ui/KeyTape.svelte';
  import { engine, type Playback } from '../lib/audio/engine';
  import { LiveDecoder } from '../lib/audio/live';
  import { settings, strict, effectiveMix } from '../lib/state/settings.svelte';
  import { signal, touchKeyArea, startMic } from '../lib/state/signal.svelte';
  import { href, route } from '../lib/state/router.svelte';
  import { QsoBot as Bot, FORMATS, reportSent } from '../lib/qso/bot';
  import { whenSent } from '../lib/qso/fields';
  import { pauseLeft, sendScore } from '../lib/qso/score';
  import Stepper from '../ui/Stepper.svelte';
  import Steppers from '../ui/Steppers.svelte';
  import StationFields from '../ui/StationFields.svelte';
  import { practice, SAMPLE } from './QsoLearn.svelte';
  import { endsTurn, words } from '../lib/qso/parse';
  import { buildSchedule } from '../lib/morse/schedule';
  import { renderSchedule } from '../lib/morse/render';
  import { conditions, followInput, saveSession, sendInput } from '../lib/train/session';
  import { analyseFist } from '../lib/train/fist';
  import FistPanel from '../ui/FistPanel.svelte';
  import { oneNote } from '../lib/train/scoring';
  import { addQso } from '../lib/state/db';
  import { textTokens } from '../lib/util/text';
  import { randomSeed } from '../lib/util/random';
  import { keepAwake } from '../lib/util/wakelock';

  /** Your station: your own details, or the practice ones Learn QSOs uses too. */
  const you = $derived(practice.on ? { ...SAMPLE, skcc: '' } : settings.you);

  /** The list of formats is open. On a wide screen it always is. */
  let formatsOpen = $state(false);

  /** What there is to copy, in the order it usually comes. */
  const FIELDS: Record<Format, FieldKey[]> = {
    ragchew: ['call', 'rst', 'name', 'qth'],
    licw: ['call', 'rst', 'name', 'qth'],
    skcc: ['call', 'rst', 'state', 'name', 'skcc'],
    sst: ['call', 'name', 'state'],
    pota: ['call', 'rst', 'state'],
    sota: ['call', 'rst', 'state'],
    contest: ['call', 'serial'],
    pileup: ['call', 'state'],
  };
  const LABEL: Record<FieldKey, string> = { call: 'Callsign', rst: 'Signal report (RST)', name: 'Name', qth: 'Location (QTH)', state: 'Region', skcc: 'SKCC number', serial: 'Serial number' };
  /** What ends your turn without K, in formats with short exchanges (see QsoBot.turnComplete). */
  const NO_K: Partial<Record<Format, string>> = {
    contest: 'your callsign when answering a CQ, CQ with your callsign when calling, or 5NN with your serial number',
    sst: 'your callsign when answering a CQ, CQ with your callsign when calling, or your name and region',
    pota: 'your callsign when answering a CQ, CQ with your callsign when calling, or your report and region',
    sota: 'your callsign when answering a CQ, CQ with your callsign when calling, or your report and region',
    pileup: 'CQ with your callsign, a callsign (or partial with ?) to pick a station, or any reply to the station you are working',
  };

  type Stage = 'setup' | 'running' | 'copying' | 'paused' | 'ended';

  let format = $state<Format>('ragchew');
  let opener = $state<Opener>('bot');
  let botWpm = $state(Math.min(30, settings.sendWpm + 2));
  let botEff = $state(Math.min(30, settings.sendWpm + 2));
  let crowd = $state(3);
  let transcriptOn = $state(!strict());
  let stage = $state<Stage>('setup');
  let turn = $state<'bot' | 'you'>('you');
  let bot = $state<QsoBot | null>(null);
  // A QSO in progress lives only in this page's memory, on screen or kept while
  // you are elsewhere: an app update must not reload it away until it ends.
  $effect(() => holdReload('qso', !!bot && (stage === 'running' || stage === 'copying' || stage === 'paused')));
  $effect(() => (stage === 'running' || stage === 'copying' || stage === 'paused' ? drillFocus() : undefined));
  let lines = $state<Line[]>([]);
  let overTokens = $state<Tok[]>([]);
  let copied = $state<Record<FieldKey, string>>({ call: '', rst: '', name: '', qth: '', state: '', skcc: '', serial: '' });
  let results = $state<Result[]>([]);
  let elapsed = $state(0);
  /** How much of the pause that ends your turn is left, 1 to 0, once you have stopped keying. */
  let handover = $state<number | null>(null);
  let sendNote = $state('');
  let sendReport = $state.raw<FistReport | null>(null);
  let received = $state<number | null>(null);
  let lastAudio = $state.raw<Audio | null>(null);
  /** Their transmission was cut short when you left: it plays again when you carry on. */
  let interrupted = $state(false);

  let live: LiveDecoder | null = null;
  let watch: ReturnType<typeof setInterval> | null = null;
  let onBotKey: (() => void) | null = null;
  let playing: Playback | null = null;
  let lastTurns: BotTurn[] = [];
  let pastOutputs: DecoderOutput[] = [];
  let overReq = 0;
  let lastKey = 0;
  /** When this turn's first key press was, and how long you have been sending in all your turns, ms. */
  let firstKey = 0;
  let sentMs = 0;
  let started = 0;
  /** Time spent away from the screen while paused, ms. */
  let away = 0;
  let pausedAt = 0;
  let starting = false;
  /** The screen was left: async work that is still running stops. */
  let gone = false;
  /**
   * What you have sent so far ends your turn after a pause: 'end' after an
   * ending prosign, 'exchange' after a whole exchange that needs no K.
   * `armedKey` is the key event it was armed after; any later key cancels it.
   */
  let armed: 'end' | 'exchange' | null = null;
  let armedKey = 0;

  const fields = $derived(FIELDS[format]);

  // Opened from a lesson: the same kind of contact is chosen already.
  if (route.path[1] === 'try') {
    const f = FORMATS.find((x) => x.id === route.path[2]);
    if (f) format = f.id;
    if (route.path[3] === 'you') opener = 'you';
  }

  // Coming back to a QSO you left: it waits, paused, where you were.
  {
    const k = kept;
    kept = null;
    if (k && Date.now() - k.at < 2 * 3600_000) {
      format = k.format;
      opener = k.opener;
      crowd = k.crowd;
      botWpm = k.botWpm;
      botEff = k.botEff;
      transcriptOn = k.transcriptOn;
      started = k.started;
      away = k.away;
      sentMs = k.sentMs;
      lastAudio = k.lastAudio;
      lastTurns = k.lastTurns;
      interrupted = k.interrupted;
      pastOutputs = k.pastOutputs;
      sendReport = k.sendReport;
      sendNote = k.sendNote;
      bot = k.bot;
      lines = k.lines;
      copied = k.copied;
      results = k.results;
      pausedAt = k.at;
      stage = k.stage;
      turn = 'you';
      elapsed = Math.round((k.at - k.started - k.away) / 1000);
    }
  }

  // The touch key pad stays in place from the start of a QSO to its log.
  $effect(() => {
    if (stage !== 'setup') return touchKeyArea();
  });
  // Start QSO sits at the bottom of a long page: the running QSO opens at its top, with your turn in view.
  let shownStage: Stage | null = null;
  $effect(() => {
    const s = stage;
    if ((shownStage === 'setup' && s === 'running') || (shownStage === 'ended' && s === 'setup')) window.scrollTo(0, 0);
    shownStage = s;
  });
  // Switching input while sending (Use the touch key) moves the decoder over at once.
  $effect(() => {
    void settings.input;
    void followInput(live);
  });

  const toTokens = (outs: DecoderOutput[]): Tok[] =>
    outs.map((x) => (x.kind === 'space' ? { t: ' ' } : { t: x.char.token ?? '⁇', state: x.char.token ? 'ok' : 'unknown' }));

  async function start() {
    if (starting) return;
    starting = true;
    try {
      if (settings.input === 'mic' && !signal.micOn && !(await startMic())) return;
      await engine.ensure();
      if (gone) return;
      bot = new Bot({
        format,
        opener: format === 'pileup' ? 'you' : opener,
        you: { ...you },
        mix: effectiveMix(),
        wpm: format === 'sst' ? Math.min(botWpm, 20) : botWpm,
        seed: randomSeed(),
        crowd,
      });
      lines = [];
      results = [];
      clearCopied();
      turn = bot.opener === 'bot' ? 'bot' : 'you';
      stage = 'running';
      started = Date.now();
      away = 0;
      sentMs = 0;
      firstKey = 0;
      elapsed = 0;
      sendNote = '';
      sendReport = null;
      received = null;
      pastOutputs = [];
      interrupted = false;
      void keepAwake(true);
      await listen();
      if (gone) return;
      const opening = bot.start();
      if (opening.length) await botSays(opening);
      else yourTurn();
    } finally {
      starting = false;
    }
  }

  /** Starts decoding your sending, and the clock that ends your turn. */
  async function listen() {
    const l = new LiveDecoder({
      source: sendInput(),
      charWpm: settings.sendWpm,
      pitch: settings.pitch,
      onOutput: (o) => {
        if (turn !== 'you' || stage !== 'running' || live !== l) return;
        // Re-decoded with what has been learned so far, so early letters settle.
        const n = ++overReq;
        const keyAt = lastKey;
        void l.settled().then((outs) => {
          if (n !== overReq || turn !== 'you' || gone) return;
          overTokens = toTokens(outs);
          // Only a finished word can end your turn: "K" may be the start of K1ABC.
          // Your own region (VA, SK, AR) is a region, not a prosign.
          if (o.kind === 'space') {
            const text = overText();
            armed = endsTurn(text, you.state) ? 'end' : bot?.turnComplete(text) ? 'exchange' : null;
            armedKey = keyAt;
          }
        });
      },
      onKey: (down) => {
        lastKey = performance.now();
        if (down && turn === 'you' && !firstKey) firstKey = lastKey;
        if (down && turn === 'bot') onBotKey?.();
      },
    });
    live = l;
    await l.start();
    if (gone || live !== l) {
      l.stop();
      return;
    }
    if (watch) clearInterval(watch);
    watch = setInterval(tick, 100);
  }

  /**
   * About two word spaces at your speed after an ending prosign, three after a
   * whole exchange; never longer than the silence that always ends your turn.
   */
  function pauseMs(kind: 'end' | 'exchange'): number {
    const unit = 1200 / Math.max(5, live?.decoder.wpm || settings.sendWpm);
    const ms = kind === 'end' ? Math.max(1000, 14 * unit) : Math.max(1500, 21 * unit);
    return Math.min(ms, settings.overTimeout * 1000);
  }

  function tick() {
    elapsed = Math.round((Date.now() - started - away) / 1000);
    const at = playing && turn === 'bot' ? engine.now - playing.startTime : -1;
    sounding = fields.find((f) => times[f]?.some((t) => at >= t.start && at <= t.end)) ?? null;
    if (stage !== 'running' || turn !== 'you' || !overTokens.length || !lastKey) return;
    const quiet = performance.now() - lastKey;
    const limit = armed && armedKey === lastKey ? pauseMs(armed) : settings.overTimeout * 1000;
    // Shown once you have clearly stopped, not between words.
    handover = signal.keyDown ? null : pauseLeft(quiet, limit);
    if (armed && armedKey === lastKey && quiet > pauseMs(armed)) void endOver();
    else if (quiet > settings.overTimeout * 1000) void endOver();
  }

  function overText(): string {
    return overTokens.map((t) => t.t).join('').trim();
  }

  function yourTurn() {
    if (gone) return;
    turn = 'you';
    handover = null;
    overTokens = [];
    armed = null;
    lastKey = 0;
    firstKey = 0;
    live?.resetOver();
  }

  /** Adds this turn's sending, from its first key press to its last, to the time you have sent. */
  function turnSent() {
    if (firstKey) sentMs += Math.max(0, lastKey - firstKey);
    firstKey = 0;
  }

  let ending = false;
  async function endOver() {
    if (ending || stage !== 'running' || turn !== 'you' || !bot || !live) return;
    ending = true;
    try {
      armed = null;
      live.flush();
      overReq++;
      overTokens = toTokens(await live.settle());
      turnSent();
      if (gone || stage !== 'running') return;
      const text = overText();
      if (!text) return yourTurn();
      lines.push({ from: 'you', who: you.call || 'You', text });
      const before = bot.completed.length;
      const replies = bot.hear(text);
      logCompleted(before);
      if (replies.length) await botSays(replies);
      else if (bot.done) await contactOver();
      else yourTurn();
    } finally {
      ending = false;
    }
  }

  /** In a pileup each station's copy is kept as you finish with it; the boxes clear for the next. */
  function logCompleted(before: number) {
    if (!bot || format !== 'pileup') return;
    for (const s of bot.completed.slice(before)) {
      results.push({ station: s, copied: { ...copied } });
      clearCopied();
    }
  }

  /**
   * The stations' keying, mixed, and their marks for the visual cue (all of
   * them in a pileup). The marks are the keying itself, before band noise.
   */
  function render(turns: BotTurn[], sampleRate: number): Audio {
    const schedules = turns.map((t) =>
      buildSchedule(t.text, {
        charWpm: t.wpm,
        effectiveWpm: Math.min(t.wpm, botEff + (t.wpm - botWpm)),
        fist: settings.humanFist ? { jitter: 0.06, seed: randomSeed() } : undefined,
        leadIn: 0.2 + (turns.length > 1 ? Math.random() * 0.9 : 0),
      }),
    );
    const rendered = schedules.map((s, i) =>
      renderSchedule(s, {
        sampleRate,
        pitch: settings.pitch + turns[i].pitchOffset,
        amplitude: turns.length > 1 ? 0.3 : 0.45,
        ...(i === 0 ? conditions() : {}),
        seed: randomSeed(),
      }),
    );
    const len = Math.max(...rendered.map((r) => r.length));
    const mix = new Float32Array(len);
    for (const r of rendered) for (let k = 0; k < r.length; k++) mix[k] += r[k];
    const schedule = { ...schedules[0], marks: schedules.flatMap((s) => s.marks).sort((a, b) => a.start - b.start) };
    return { mix, schedule };
  }

  /** The station sends (or sends `again` once more), then it is your turn, or the contact is over. */
  /** When each thing to copy sounds in the station's transmission, on its own clock. Not in a pileup, where several send at once. */
  let times = $state.raw<Partial<Record<FieldKey, { start: number; end: number }[]>>>({});
  /** The one sounding at this moment. */
  let sounding = $state<FieldKey | null>(null);
  /** What an empty box says about itself: only that its part is sounding, or came in the reply just finished. */
  const coming = (f: FieldKey): string => {
    if (strict() || stage !== 'running' || copied[f].trim()) return '';
    if (turn === 'bot') return sounding === f ? 'Listen now' : '';
    return times[f]?.length ? 'Just sent' : '';
  };

  async function botSays(turns: BotTurn[], again?: Audio) {
    turn = 'bot';
    armed = null;
    const ctx = await engine.ensure();
    if (gone || stage !== 'running') return;
    const audio = again ?? render(turns, ctx.sampleRate);
    lastAudio = audio;
    lastTurns = turns;
    const s = turns.length === 1 ? bot?.active : null;
    times = s ? Object.fromEntries(fields.map((f) => [f, whenSent(audio.schedule.chars, asKeyed(s, f))])) : {};
    const pb = await engine.play(audio.mix, { schedule: audio.schedule });
    if (gone || stage !== 'running') return pb.stop();
    playing = pb;
    interrupted = true;
    // Break-in: keying stops the station and starts your turn. Keys typed into
    // the copy boxes don't key (the decoder ignores text fields). With the mic
    // this needs headphones, since otherwise the mic is muted while the station sends.
    if (settings.input !== 'mic' || settings.headphones) onBotKey = () => pb.stop();
    await pb.done;
    onBotKey = null;
    playing = null;
    sounding = null;
    if (gone || stage !== 'running') return;
    interrupted = false;
    // Kept with the transcript off too: the results show the whole contact.
    for (const t of turns) lines.push({ from: 'bot', who: t.who, text: t.text });
    if (bot?.done) return contactOver();
    yourTurn();
  }

  async function replayLast() {
    if (!lastAudio || (stage === 'running' && turn !== 'you')) return;
    playing?.stop();
    const pb = await engine.play(lastAudio.mix, { schedule: lastAudio.schedule });
    if (gone) return pb.stop();
    playing = pb;
  }

  function clearCopied() {
    copied = { call: '', rst: '', name: '', qth: '', state: '', skcc: '', serial: '' };
  }

  /** Stops decoding your sending and measures your fist over the whole QSO. */
  async function stopListening() {
    if (watch) clearInterval(watch);
    watch = null;
    const l = live;
    live = null;
    if (!l) return;
    l.flush();
    await l.settle();
    l.stop();
    const rep = analyseFist([...pastOutputs, ...l.outputs]);
    sendReport = rep;
    sendNote = rep ? oneNote(rep, [], settings.sendTolerance) : '';
  }

  /** Values as they are sent: 5NN is 599, 042 is 42. */
  function asSent(text: string): string {
    return ` ${words(text)
      .map((w) => (/^[1-5][1-9N][1-9N]$/.test(w) ? w.replace(/N/g, '9') : /^\d+$/.test(w) ? String(Number(w)) : w))
      .join(' ')} `;
  }

  /**
   * The contact is complete. When their last transmission carried something
   * you copy (other than the callsign, which is in most of them), or a box is still empty, you get time to finish typing and press
   * Score; otherwise it is scored at once.
   */
  async function contactOver() {
    if (stage !== 'running' || !bot) return;
    await stopListening();
    if (gone || stage !== 'running') return;
    const s = bot.active ?? bot.completed[0];
    if (format !== 'pileup' && s) {
      const last = asSent(lastTurns.map((t) => t.text).join(' '));
      const pending = FIELDS[format].some((k) => !copied[k].trim() || (k !== 'call' && last.includes(` ${truth(s, k).toUpperCase()} `)));
      if (pending) {
        stage = 'copying';
        return;
      }
    }
    await finalize();
  }

  /** Scores what you copied, logs the QSO and records the session. */
  async function finalize() {
    if (!bot || (stage !== 'running' && stage !== 'copying' && stage !== 'paused')) return;
    const from = stage;
    stage = 'ended';
    if (from === 'paused') away += Date.now() - pausedAt;
    if (from === 'running') await stopListening();
    void keepAwake(false);
    const b = bot;
    if (format !== 'pileup') {
      const s = b.active ?? b.completed[0];
      results = b.done && s ? [{ station: s, copied: { ...copied } }] : [];
    }
    received = sendScore(format, b.copied, you);
    const seconds = Math.round((Date.now() - started - away) / 1000);
    elapsed = seconds;
    const overs = lines.filter((l) => l.from === 'you').length;
    for (const r of results) {
      await addQso({
        at: Date.now(),
        format,
        opener,
        call: r.station.call,
        name: r.station.name,
        qth: r.station.qth,
        state: r.station.state,
        rstSent: b.copied.rst ?? '',
        rstRcvd: reportSent(format, r.station),
        seconds,
        overs,
        copyScore: score(r.station, r.copied).copy,
        sendScore: received,
        wpm: b.botWpm,
      }).catch(() => undefined);
    }
    // The time counts in Progress: what you keyed as sending, the rest as copying.
    turnSent();
    if (overs) {
      await saveSession({
        mode: 'qso',
        seconds,
        sendSeconds: Math.round(sentMs / 1000),
        sending: true,
        items: overs,
        accuracy: results.length ? results.reduce((a, r) => a + score(r.station, r.copied).copy, 0) / results.length : null,
        wpm: b.botWpm,
        sentWpm: sendReport?.wpm,
        fist: sendReport,
      });
    }
  }

  function stop() {
    if (stage === 'running') {
      engine.stopAll();
      void finalize();
    } else if (stage === 'copying' || stage === 'paused') void finalize();
  }

  /** Picks up a QSO you left: their cut-off transmission again, then your turn. */
  async function carryOn() {
    if (stage !== 'paused' || !bot || starting) return;
    starting = true;
    try {
      if (settings.input === 'mic' && !signal.micOn && !(await startMic())) return;
      await engine.ensure();
      if (gone) return;
      away += Date.now() - pausedAt;
      stage = 'running';
      void keepAwake(true);
      await listen();
      if (gone) return;
      if (interrupted && lastAudio) await botSays(lastTurns, lastAudio);
      else yourTurn();
    } finally {
      starting = false;
    }
  }

  function truth(s: BotIdentity, k: FieldKey): string {
    switch (k) {
      case 'call':
        return s.call;
      case 'rst':
        return reportSent(format, s);
      case 'name':
        return s.name;
      case 'qth':
        return s.qth;
      case 'state':
        return s.state;
      case 'skcc':
        return s.skcc;
      case 'serial':
        return String(s.serial);
    }
  }

  /** As the station keyed it: 5NN rather than 599, 042 rather than 42. */
  function asKeyed(s: BotIdentity, k: FieldKey): string {
    if (k === 'rst' && truth(s, k) === '599' && (format === 'pota' || format === 'contest' || format === 'pileup')) return '5NN';
    if (k === 'serial') return truth(s, k).padStart(3, '0');
    return truth(s, k);
  }

  const norm = (k: FieldKey, v: string) => {
    let x = v.trim().toUpperCase().replace(/\s+/g, ' ');
    if (k === 'rst') x = x.replace(/N/g, '9');
    if (k === 'serial') x = String(Number(x.replace(/T/g, '0').replace(/N/g, '9')) || x);
    return x;
  };

  function score(s: BotIdentity, c: Record<FieldKey, string>) {
    const ks = FIELDS[format];
    const ok = ks.filter((k) => norm(k, c[k]) === norm(k, truth(s, k)) || (k === 'qth' && norm(k, c[k]).startsWith(norm(k, truth(s, k)))));
    return { copy: ok.length / ks.length, ok };
  }

  onDestroy(() => {
    gone = true;
    if (watch) clearInterval(watch);
    watch = null;
    if (live) pastOutputs = [...pastOutputs, ...live.outputs];
    live?.stop();
    live = null;
    engine.stopAll();
    void keepAwake(false);
    // Left mid-QSO: keep it, paused, for when you come back.
    if (bot && (stage === 'running' || stage === 'paused' || stage === 'copying')) {
      kept = {
        at: Date.now(),
        stage: stage === 'copying' ? 'copying' : 'paused',
        bot,
        format,
        opener,
        crowd,
        botWpm,
        botEff,
        transcriptOn,
        lines: $state.snapshot(lines),
        copied: { ...copied },
        results: $state.snapshot(results) as Result[],
        started,
        sentMs,
        away: stage === 'paused' ? away + (Date.now() - pausedAt) : away,
        lastAudio,
        lastTurns,
        interrupted: interrupted && stage === 'running',
        pastOutputs,
        sendReport,
        sendNote,
      };
      // Kept only in this page's memory: an app update must not reload it away.
      holdReload('qso', true);
    }
  });

  function onkey(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    // Focused buttons, links and lists do their own thing with Enter.
    if (tag === 'BUTTON' || tag === 'A' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'Enter') {
      if (stage === 'running' && tag !== 'INPUT') {
        e.preventDefault();
        void endOver();
      } else if (stage === 'copying') {
        e.preventDefault();
        void finalize();
      }
    } else if (e.key === 'Escape' && tag !== 'INPUT') stop();
  }

  /** Your details in the examples of what to send, with stand-ins for what is blank. */
  const guideMe = $derived.by(() => {
    const y = you;
    const up = (s: string, other: string) => s.trim().toUpperCase() || other;
    return { call: up(y.call, 'N0CALL'), name: up(y.name, 'SAM'), qth: up(y.qth, 'SINGAPORE'), state: up(y.state, ''), skcc: up(y.skcc, '') };
  });
  /** The station's speed, as the drills play theirs. */
  function hearSpeed() {
    engine.stopAll();
    void engine.playText('PARIS', { charWpm: botWpm, effectiveWpm: Math.min(botEff, botWpm), pitch: settings.pitch });
  }
  const toks = (s: string): Tok[] => textTokens(s).map((t) => ({ t }));
  const mins = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const lasted = (s: number) => (s < 60 ? plural(s, 'second') : `${plural(Math.floor(s / 60), 'minute')} ${plural(s % 60, 'second')}`);
  // The station changes what it has copied as the QSO goes on: read again after each transmission.
  const working = $derived.by(() => {
    void lines.length;
    void turn;
    return bot?.active?.call && bot.copied.call ? bot.active.call : null;
  });
  const latest = $derived(lines.findLast((l) => l.from === 'bot') ?? null);
  const formatName = $derived(FORMATS.find((f) => f.id === format)?.name ?? '');

  /** What the station copied from your sending, in a sentence. */
  const heard = $derived.by(() => {
    if (!bot) return '';
    const c = bot.copied;
    const parts = [
      c.call && `your callsign as ${c.call}`,
      c.name && `your name as ${c.name}`,
      c.state && `your region as ${c.state}`,
      c.skcc && `your SKCC number as ${c.skcc}`,
      c.serial && `your serial number as ${c.serial}`,
      c.rst && `your report on them as ${c.rst}`,
    ].filter((x): x is string => !!x);
    const what = parts.length ? `The station copied ${listed(parts)}.` : 'The station copied nothing from you.';
    return received === null ? what : `${what} That covers ${Math.round(received * 100)}% of your exchange.`;
  });
</script>

<svelte:window onkeydown={onkey} />

{#snippet quicker()}
  <p class="small">
    To end your turn sooner, send one of these and then pause for a moment: <span class="mono">K</span> (go ahead),
    <span class="mono">KN</span> (go ahead, this station only), <span class="mono">BK</span> (back to you),
    <span class="mono">AR</span> (end of message) or <span class="mono">SK</span> (end of contact).
    {#if NO_K[format]}In this format you can also pause after {NO_K[format]}.{/if}
  </p>
{/snippet}

{#if stage === 'setup'}
  <section class="setup">
    <div class="title">
      <h1>QSO</h1>
      <div class="begin">
        {#if you.call.trim()}<Button kind="primary" onclick={start} disabled={signal.starting}>Start QSO</Button>
        {:else}<Button kind="primary" onclick={() => ((practice.on = true), void start())} disabled={signal.starting}>Start with practice details</Button>{/if}
      </div>
    </div>
    <div class="learn">
      <p>A QSO is a contact between two stations. Send a reply and the other station will answer. The lessons in <a href={href('qso', 'learn')}>Learn QSOs</a> explain each reply.</p>
      <Button href={href('qso', 'learn', 'answer-cq')}>Learn to answer a call</Button>
    </div>
    <div class="grid">
      <div class="col field">
        <h3>Format</h3>
        <div class="formats" class:open={formatsOpen} role="radiogroup" aria-label="Format">
          {#each FORMATS as f (f.id)}
            <label class:on={format === f.id}>
              <input type="radio" name="format" value={f.id} bind:group={format} onchange={() => (formatsOpen = false)} />
              <span class="name">{f.name}</span>
              <span class="muted ex">{f.exchange}</span>
            </label>
          {/each}
        </div>
        <div class="more-formats"><Button expanded={formatsOpen} onclick={() => (formatsOpen = !formatsOpen)}>{formatsOpen ? 'Close formats' : 'Change format'}</Button></div>
      </div>
      <div class="col">
        {#if format !== 'pileup'}
          <div class="field">
            <h3>Who sends CQ (a call to any station)</h3>
            <Segmented label="Who sends CQ" bind:value={opener} options={[{ value: 'bot', label: 'The station' }, { value: 'you', label: 'You' }]} />
          </div>
        {:else}
          <Slider label="Stations calling" bind:value={crowd} min={2} max={4} />
        {/if}
        <div class="field">
          <h3>Station speed</h3>
          <Steppers onhear={hearSpeed}>
            <Stepper label="Character speed" name="characters" value={botWpm} min={8} max={40} onstep={(d) => ((botWpm += d), (botEff = Math.min(botEff, botWpm)))} />
            <Stepper label="Overall speed" name="overall" value={botEff} min={5} max={botWpm} onstep={(d) => (botEff += d)} />
          </Steppers>
        </div>
        <p class="muted small">Setting overall speed lower than character speed adds extra space between characters.</p>
        {#if format === 'sst'}<p class="muted small">SST runs at 20 wpm or slower.</p>{/if}
        <Toggle bind:checked={transcriptOn} label="Show transcript" detail="Each transmission appears once it finishes. The results show the whole contact either way." />
        <div class="field">
          <h3>You</h3>
          {#if practice.on}
            <p>You are using practice details: <span class="mono">{SAMPLE.call}</span>, <span class="mono">{SAMPLE.name}</span>, <span class="mono">{SAMPLE.qth}</span>. Your station settings stay the same.</p>
            <div><Button onclick={() => (practice.on = false)}>Use my own details</Button></div>
          {:else}
          {#if !settings.you.call.trim()}
            <p>Send your callsign when you answer. If you leave it blank, you practise as <span class="mono">{SAMPLE.call}</span>, <span class="mono">{SAMPLE.name}</span>, <span class="mono">{SAMPLE.qth}</span>.</p>
          {/if}
          <StationFields skcc={format === 'skcc'} />
          <p class="muted small">
            BeepBeep saves your details in <a href={href('settings')}>Settings</a>. Leave Region blank for a city-state such
            as Singapore.
          </p>
          {/if}
        </div>
        <p class="muted small">Band conditions (noise, fading, interference) are set in <a href={href('settings')}>Settings</a>.</p>
        <InputHelp />
      </div>
    </div>
  </section>
{:else}
  <section class="run">
    <!-- On a phone on its side the title, status and buttons share one row, so your sending stays above the touch key. -->
    <div class="top">
      <div class="head">
        {#if stage !== 'ended'}<a class="back" href={href('practice')} aria-label="Back to Practice. This QSO waits for you."><Icon name="back" size={18} /></a>{/if}
        <h1>QSO · {formatName}</h1>
        <span class="num muted">{mins(elapsed)}</span>
      </div>

      <div class="bar">
        <div class="status" class:them={turn === 'bot' && stage === 'running'} class:you={turn === 'you' && stage === 'running'} role="status" aria-live="polite">
          {#if stage === 'ended' || stage === 'copying'}
            <span>QSO ended</span>
          {:else if stage === 'paused'}
            <span>Paused</span>
          {:else if turn === 'bot'}
            <span class="dot" aria-hidden="true"></span><span>Station sending</span>
          {:else}
            <span class="dot" aria-hidden="true"></span><span>Your turn</span>
          {/if}
        </div>
        <div class="actions">
          {#if stage === 'running'}
            <Button kind={turn === 'you' ? 'primary' : 'secondary'} onclick={endOver} disabled={turn !== 'you'} hint="Enter">End my turn</Button>
            <Button onclick={replayLast} disabled={turn !== 'you' || !lastAudio}>Replay last</Button>
            <Button kind="quiet" onclick={stop} hint="Esc">Stop</Button>
          {:else if stage === 'copying'}
            <Button kind="primary" onclick={finalize} hint="Enter">Score</Button>
            <Button onclick={replayLast} disabled={!lastAudio}>Replay last</Button>
          {:else if stage === 'paused'}
            <Button kind="primary" onclick={carryOn} disabled={signal.starting}>Resume</Button>
            <Button kind="quiet" onclick={stop} hint="Esc">Stop</Button>
          {:else}
            <Button kind={againKind()} onclick={() => (stage = 'setup')}>New QSO</Button>
            <Button href={href('progress')}>QSO log</Button>
          {/if}
        </div>
      </div>
    </div>

    {#if stage === 'running' && turn === 'you' && !strict()}
      <div class="over" aria-live="polite">
        <div class="heads"><span class="label">What BeepBeep reads</span><span class="muted small">You are <span class="mono">{you.call.trim().toUpperCase()}</span></span></div>
        <!-- On a short screen only the newest lines show. -->
        <div class="said">{#if overTokens.length}<TokenText tokens={overTokens} size="l" />{:else}<p class="muted">What you send appears here.</p>{/if}</div>
        <KeyTape live={() => live} />
        <div class="hand" aria-hidden="true"><span style:width="{(handover ?? 0) * 100}%"></span></div>
        <p class="small muted hand-text">{handover === null ? `Press End my turn, or stop sending for ${settings.overTimeout} seconds.` : 'Your turn is ending. Keep sending if you need more time.'}</p>
      </div>
    {:else if stage === 'copying'}
      <p class="note">Enter what you copied, then press Score. Replay last plays the station's last reply.</p>
    {:else if stage === 'paused'}
      <p class="note">
        This QSO paused while you were away. Press Resume to go on from your turn{interrupted ? ' after their last transmission plays again' : ''},
        or Stop to finish and see your results.
      </p>
    {/if}

    {#if stage !== 'ended' && transcriptOn && latest}
      <!-- On a phone the boxes come before the transcript: the station's newest line stays above them. -->
      <div class="line latest"><span class="who mono muted">{latest.who}</span><TokenText tokens={toks(latest.text)} size="m" /></div>
    {/if}

    <div class="cols" class:ended={stage === 'ended'}>
      <div class="main">
        {#if stage === 'ended'}
          <div class="outcome">
            <div class="scored">
              {#each results as r, k (k)}
                {@const sc = score(r.station, r.copied)}
                <table class="res">
                  <caption>{r.station.call}: you copied {Math.round(sc.copy * 100)}%</caption>
                  <thead><tr><th>What</th><th>They sent</th><th>You copied</th></tr></thead>
                  <tbody>
                    {#each fields as f (f)}
                      <tr><td class="muted">{LABEL[f]}</td><td class="mono">{asKeyed(r.station, f)}</td><td class="mono" class:miss={!sc.ok.includes(f)}>{r.copied[f] || 'nothing'}</td></tr>
                    {/each}
                  </tbody>
                </table>
              {:else}
                <p>This contact ended early, so it wasn't added to your QSO log.</p>
              {/each}
              {#if bot}
                <div class="heard">
                  <h3>What the station copied from you</h3>
                  <p>{heard}</p>
                  <p class="muted">The QSO lasted {lasted(elapsed)}.</p>
                </div>
              {/if}
            </div>
            {#if sendReport}<div class="fist"><FistPanel report={sendReport} note={sendNote} /></div>{:else if sendNote}<p>{sendNote}</p>{/if}
          </div>
        {/if}
        {#if stage === 'running' && strict()}
          <p class="muted small">Press End my turn when you finish, or stop sending for {settings.overTimeout} seconds.</p>
          <details class="ends">
            <summary>Quicker ways to end your turn</summary>
            {@render quicker()}
          </details>
        {/if}
        {#if transcriptOn || stage === 'ended'}
          <div class="log" class:empty={!lines.length} class:alone={stage !== 'ended' && latest && lines.length === 1}>
            {#if stage !== 'ended' && lines.length > 1}<p class="small muted">Newest first</p>{/if}
            {#each stage === 'ended' ? lines : [...lines].reverse() as l, k (k)}
              <div class="line" class:mine={l.from === 'you'} class:pinned={stage !== 'ended' && l === latest}>
                <span class="who mono muted">{l.from === 'you' ? 'You' : l.who}</span>
                <TokenText tokens={toks(l.text)} size="m" />
              </div>
            {/each}
          </div>
        {/if}
      </div>
      {#if stage !== 'ended'}
        <aside class="side">
          <h3>{working ? `Copy what ${working} sends` : format === 'pileup' ? 'Copy the station you work' : 'Write down what you hear'}</h3>
          <div class="copy">
            {#each fields as f (f)}
              <label class:coming={coming(f)}><span class="label">{LABEL[f]}{#if coming(f)}<span class="now">{coming(f)}</span>{/if}</span><input class="mono" bind:value={copied[f]} autocapitalize="characters" autocomplete="off" spellcheck="false" /></label>
            {/each}
          </div>
          {#if !strict()}
            <details class="guide">
              <summary>What to send in this format</summary>
              <ol>
                {#each guideFor(format, opener, guideMe, bot?.active?.call ?? 'DL1ABC') as g (g.what)}
                  <li>{g.what}<TokenText tokens={toks(g.send)} size="s" /></li>
                {/each}
              </ol>
              {@render quicker()}
            </details>
          {/if}
        </aside>
      {/if}
    </div>
  </section>
{/if}

<style>
  .ends summary {
    display: flex;
    align-items: center;
    min-height: var(--target);
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
  }

  .line.latest {
    display: none;
  }

  .heads {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 var(--s-2);
  }

  /* What was copied, with the timing of your sending beside it. */
  .outcome {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 360px);
    align-items: start;
    gap: var(--s-3) var(--s-5);
  }

  .scored {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }

  .title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
  }

  .setup,
  .run {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }

  .grid,
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--s-4) var(--s-6);
    align-items: start;
  }

  .cols {
    grid-template-columns: minmax(0, 1fr) 260px;
  }

  .cols.ended {
    grid-template-columns: minmax(0, 1fr);
  }

  .col,
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    min-width: 0;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .col.field {
    gap: var(--s-1);
  }

  .formats {
    overflow: hidden;
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
  }

  .learn {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-1) var(--s-3);
  }

  .learn p {
    flex: 1 1 320px;
    max-width: var(--reading);
  }

  .more-formats {
    display: none;
  }

  /* On a phone the chosen format shows, and the others are behind a button. */
  @media (max-width: 760px) {
    .formats:not(.open) label:not(.on) {
      display: none;
    }

    .more-formats {
      display: block;
    }
  }

  .formats label {
    display: flex;
    flex-direction: column;
    padding: var(--s-1) var(--s-2);
    border-bottom: var(--hairline) solid var(--line);
    border-left: 3px solid transparent;
    cursor: pointer;
    min-height: var(--target);
  }

  .formats label:last-child {
    border-bottom: 0;
  }

  .formats label:hover {
    background: var(--surface);
  }

  .formats label.on {
    border-left-color: var(--signal);
    background: var(--surface-2);
  }

  .formats input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }

  .formats label:has(input:focus-visible) {
    outline: 2px solid var(--signal);
    outline-offset: -2px;
  }

  .name {
    font-weight: var(--weight-strong);
  }

  .ex,
  .small {
    font-size: var(--size-s);
  }

  .copy {
    display: grid;
    grid-template-columns: 1fr;
    gap: var(--s-1) var(--s-2);
    align-items: end;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  input:not([type='radio']) {
    min-height: 44px;
    padding: 0 var(--s-1);
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    font-size: var(--size-field);
    text-transform: uppercase;
    width: 100%;
  }

  .top {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }

  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--s-2);
  }

  .head h1 {
    flex: 1;
  }

  /* On a phone the tab bar is away while a QSO runs, so the way out is here. */
  .back {
    display: none;
    align-items: center;
    justify-content: center;
    min-width: var(--target);
    min-height: var(--target);
    margin-left: calc(-1 * var(--s-2));
    color: var(--muted);
  }

  @media (max-width: 760px) and (min-height: 501px) {
    .back {
      display: inline-flex;
    }

    .head h1 {
      font-size: var(--size-l);
    }

    .top {
      gap: var(--s-1);
    }
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-3);
  }

  .status {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    min-height: var(--target);
    font-size: var(--size-l);
    font-weight: var(--weight-strong);
  }

  .status.you {
    color: var(--signal);
  }

  .status.them {
    color: var(--rx);
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--rx);
  }

  .you .dot {
    background: var(--signal);
  }

  .over {
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
    padding: var(--s-1) var(--s-2);
    border: var(--hairline) solid var(--line);
    border-top: 2px solid var(--signal);
    border-radius: var(--radius);
    background: var(--well);
  }

  .heads .label {
    color: var(--signal);
  }

  .hand {
    height: 4px;
    background: var(--line);
  }

  .hand span {
    display: block;
    height: 100%;
    background: var(--signal);
  }

  .note {
    max-width: var(--reading);
    border-left: 2px solid var(--signal);
    padding-left: var(--s-1);
  }

  .log {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--well);
  }

  .log.empty {
    display: none;
  }

  /* Two sides: the station on the left in the receiving colour, you on the right in yours. */
  .line {
    display: flex;
    flex-direction: column;
    align-self: flex-start;
    max-width: 85%;
    padding-left: var(--s-2);
    border-left: 3px solid var(--rx);
  }

  .line.mine {
    align-self: flex-end;
    padding: 0 var(--s-2) 0 0;
    border-right: 3px solid var(--signal);
    border-left: 0;
    text-align: right;
  }

  .line :global(.text) {
    font-size: var(--size-l);
  }

  .who {
    color: var(--rx);
    font-size: var(--size-s);
  }

  .mine .who {
    color: var(--signal);
  }

  /* The station has sent this one, or is sending it: only that it came, never what it was. */
  .coming input {
    border-left: 3px solid var(--rx);
  }

  .now {
    margin-left: var(--s-1);
    color: var(--rx);
    font-weight: var(--weight-regular);
  }

  .guide summary {
    display: flex;
    align-items: center;
    min-height: var(--target);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .guide ol {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    margin: 0;
    padding-left: 1.4em;
    font-size: var(--size-s);
  }

  .side {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .res {
    border-collapse: collapse;
    width: 100%;
    max-width: 560px;
  }

  .res caption {
    text-align: left;
    font-weight: var(--weight-strong);
    padding-bottom: var(--s-1);
  }

  .res th {
    text-align: left;
    font-size: var(--size-s);
    color: var(--muted);
    font-weight: var(--weight-strong);
  }

  .res td,
  .res th {
    padding: var(--s-half) var(--s-2) var(--s-half) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .miss {
    color: var(--fault);
    text-decoration: underline dotted;
  }

  .heard {
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
    max-width: var(--reading);
  }

  .actions {
    display: flex;
    gap: var(--s-1);
    flex-wrap: wrap;
  }

  /* While the phone's own keyboard is up for a box, the touch key would take the rest of the screen. */
  @media (max-width: 760px) and (pointer: coarse) {
    :global(body:has(.copy input:focus) .dock) {
      display: none;
    }
  }

  @media (max-width: 860px) {
    .line.latest {
      display: flex;
    }

    /* It is above the boxes already. */
    .line.pinned,
    .log.alone {
      display: none;
    }

    .grid,
    .outcome,
    .cols {
      grid-template-columns: minmax(0, 1fr);
    }

    .side {
      order: -1;
    }

    .copy {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  /* On a phone held upright Start stays on screen, above the tab bar, however long the list of formats is. */
  @media (max-width: 760px) and (min-height: 501px) {
    .title {
      display: contents;
    }

    .begin {
      order: 1;
      position: sticky;
      bottom: var(--tabbar);
      z-index: 4;
      margin: 0 calc(-1 * var(--s-2));
      padding: var(--s-1) var(--s-2);
      border-top: var(--hairline) solid var(--line);
      background: var(--bg);
    }

    .begin :global(.btn) {
      width: 100%;
    }
  }

  /*
   * A phone on its side: the touch key takes the bottom of a short screen. The
   * title, status and buttons share a row, and what you are sending shows its
   * newest two lines beside its label, so all of it stays above the key.
   */
  @media (orientation: landscape) and (max-height: 500px) {
    .run {
      gap: var(--s-1);
    }

    .top {
      flex-flow: row wrap;
      align-items: center;
      gap: var(--s-1) var(--s-2);
    }

    .run h1 {
      font-size: var(--size-m);
    }

    .bar {
      gap: var(--s-1);
    }

    .over {
      flex-direction: row;
      align-items: flex-start;
      gap: var(--s-2);
      padding: var(--s-half) var(--s-1);
    }

    .over .label,
    .over .heads .muted {
      flex: none;
      line-height: calc(1.4 * var(--size-l));
    }

    .said {
      flex: 1;
      min-width: 0;
      max-height: calc(2 * 1.4 * var(--size-l));
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
    }

    .said .muted {
      line-height: calc(1.4 * var(--size-l));
    }

    .over > :global(.tape),
    .hand,
    .hand-text {
      display: none;
    }
  }
</style>
