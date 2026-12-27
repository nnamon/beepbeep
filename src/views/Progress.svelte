<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { engine } from '../lib/audio/engine';
  import LineChart from '../ui/LineChart.svelte';
  import Readout from '../ui/Readout.svelte';
  import TimingGauge from '../ui/TimingGauge.svelte';
  import { okRanges } from '../lib/train/scoring';
  import Segmented from '../ui/Segmented.svelte';
  import RhythmView from '../ui/RhythmView.svelte';
  import { confusions, getItems, getKv, qsos, sessions, type QsoRecord, type SessionRecord } from '../lib/state/db';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { href } from '../lib/state/router.svelte';
  import { currentLevel, playCw, playMarks, trackLevels, wait, type SlipCounts } from '../lib/train/session';
  import { windowStats, type ItemStat } from '../lib/train/srs';
  import { displayToken, isProsign } from '../lib/morse/code';
  import { FORMATS } from '../lib/qso/bot';
  import Button from '../ui/Button.svelte';
  import DayBars from '../ui/DayBars.svelte';
  import { modeName, routeOf } from '../lib/train/modes';
  import { nameOf } from '../lib/train/compare';
  import { listed } from '../lib/util/list';
  import { speedText } from '../lib/train/classes';
  import { logCsv } from '../lib/qso/logcsv';
  import { follow, played } from '../lib/audio/sounding.svelte';
  import { advice, ago } from '../lib/train/advice';
  import { byDay, minutesByDay, sendingSeconds } from '../lib/train/daily';
  import { mixedPairs } from '../lib/train/pairs';
  import { encodePart } from '../lib/util/path';
  import { fistOf, isNum, sendsOf, slipsOf, type RecentSend } from '../lib/state/records';

  let list = $state<SessionRecord[]>([]);
  let log = $state<QsoRecord[]>([]);
  let rx = $state<Map<string, ItemStat>>(new Map());
  let tx = $state<Map<string, ItemStat>>(new Map());
  let mixes = $state<{ pair: string; want: string; got: string; count: number; last: number }[]>([]);
  let pairs = $state<{ pair: string; want: string; got: string; count: number }[]>([]);
  let slips = $state<SlipCounts | null>(null);
  let sends = $state<RecentSend[]>([]);
  let heatOf = $state<'rx' | 'tx'>('rx');
  let days = $state<7 | 30>(30);
  let charTable = $state(false);
  let recentOpen = $state(false);
  /** The last 15 sessions, newest first. */
  const recent = $derived(list.filter((s) => isNum(s.at) && typeof s.mode === 'string').slice(-15).reverse());
  /** On a phone one chart shows at a time. */
  let chart = $state(0);
  let loaded = $state(false);

  onMount(async () => {
    try {
      [list, log, rx, tx] = await Promise.all([sessions(), qsos(), getItems('rx:'), getItems('tx:')]);
      // Stored values of the wrong shape are left out rather than break the page.
      mixes = await confusions();
      pairs = mixes
        .filter((c) => typeof c.want === 'string' && typeof c.got === 'string' && c.want && c.got && isNum(c.count))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
      slips = slipsOf(await getKv('sendSlips', null));
      sends = sendsOf(await getKv('recentSends', []));
    } catch {
      /* storage unavailable */
    }
    loaded = true;
  });

  const secs = (s: SessionRecord) => (isNum(s.seconds) ? s.seconds : 0);
  /** The seconds of it that were your own sending. */
  const mine = (s: SessionRecord) => sendingSeconds({ seconds: secs(s), sending: s.sending === true, sendSeconds: isNum(s.sendSeconds) ? s.sendSeconds : undefined });
  const week = $derived(list.filter((s) => isNum(s.at) && s.at > Date.now() - 7 * 864e5));
  const minutes = $derived(Math.round(week.reduce((a, s) => a + secs(s), 0) / 60));
  const sendShare = $derived.by(() => {
    const total = week.reduce((a, s) => a + secs(s), 0);
    const send = week.reduce((a, s) => a + mine(s), 0);
    return total ? Math.round((send / total) * 100) : null;
  });

  // Each chart takes the sessions whose figure is a number; a damaged one is left out.
  const points = (key: 'wpm' | 'sentWpm' | 'ttrDelay' | 'recovery', keep: (s: SessionRecord) => boolean = () => true, how: 'middle' | 'highest' = 'middle') =>
    byDay(list.filter((s) => isNum(s.at) && isNum(s[key]) && keep(s)).map((s) => ({ t: s.at, y: s[key] as number })), how);
  /** Ordinary Copy drill rounds only: your own text, and speeds chosen for listening, comfort or stretch say nothing about how fast you copy. */
  const ordinary = (s: SessionRecord) => s.mode === 'copy' && !s.own && !s.only && !s.comfort && !s.stretch && !s.partial && s.wpm > 0;
  const receive = $derived(points('wpm', ordinary));
  const sprint = $derived(points('wpm', (s) => s.mode === 'sprint' && s.wpm > 0, 'highest'));
  const lastCopy = $derived(list.findLast((s) => ordinary(s) && isNum(s.at) && isNum(s.wpm) && isNum(s.accuracy)) ?? null);
  const sent = $derived(points('sentWpm', (s) => s.sentWpm! > 0));
  const ttr = $derived(points('ttrDelay', (s) => s.ttrDelay! > 0));
  const recovery = $derived(points('recovery'));
  const lastSend = $derived(list.findLast((s) => fistOf(s.fist)) ?? null);
  const lastFist = $derived(lastSend ? fistOf(lastSend.fist) : null);
  const lastFistAt = $derived(lastSend && isNum(lastSend.at) ? lastSend.at : Date.now());

  const CHARTS = [
    { tab: 'Copying', title: 'Copy drill speed', unit: 'wpm', digits: 0, lower: false, points: () => receive, sending: false },
    { tab: 'Sending', title: 'Decoded sending speed', unit: 'wpm', digits: 0, lower: false, points: () => sent, sending: true },
    { tab: 'Sprint', title: 'Highest speed copied in Callsign and word sprint', unit: 'wpm', digits: 0, lower: false, points: () => sprint, sending: false },
    { tab: 'TTR', title: 'Time you had to answer in Time to recognise (TTR)', unit: 's', digits: 2, lower: true, points: () => ttr, sending: false },
    { tab: 'Surfing', title: 'Characters missed in a row in Sound surfing', unit: 'characters', digits: 1, lower: true, points: () => recovery, sending: false },
  ];
  const ok = $derived(okRanges(settings.sendTolerance));
  const DAYS = 28;
  const daily = $derived(minutesByDay(list.filter((s) => isNum(s.at)).map((s) => ({ at: s.at, seconds: secs(s), sending: s.sending === true, sendSeconds: mine(s) })), DAYS));

  const level = $derived(currentLevel());
  const tips = $derived.by(() => {
    const month = Date.now() - 30 * 864e5;
    return advice({
      chars: level.known.flatMap((t) => {
        const w = windowStats(rx.get(`rx:${t}`), month);
        return w ? [{ t, n: w.n, accuracy: w.accuracy }] : [];
      }),
      mixed: mixedPairs(mixes, level.known),
      fist: lastFist,
      fistAt: lastFistAt,
      tolerance: settings.sendTolerance,
      week: { seconds: week.reduce((a, s) => a + secs(s), 0), sending: week.reduce((a, s) => a + mine(s), 0) },
    });
  });
  const since = $derived(Date.now() - days * 864e5);
  let order = $state<'weak' | 'lesson'>('weak');
  /** Weakest first, then the ones with no answers yet, so the top of the grid is what to practise; or as the lessons add them. */
  const chars = $derived(
    level.known.map((t) => {
      const r = windowStats(rx.get(`rx:${t}`), since);
      const x = windowStats(tx.get(`tx:${t}`), since);
      const w = heatOf === 'rx' ? r : x;
      return { t, r, x, a: w?.accuracy ?? null, n: w?.n ?? 0 };
    }).sort((p, q) => (order === 'weak' ? (p.a ?? 2) - (q.a ?? 2) : 0)),
  );
  /** The character whose tile was pressed. */
  let picked = $state('');
  const detail = $derived.by(() => {
    const c = chars.find((x) => x.t === picked);
    if (!c) return null;
    const m = mixes.filter((p) => (p.want === c.t || p.got === c.t) && level.known.includes(p.want) && level.known.includes(p.got)).sort((p, q) => q.count - p.count)[0];
    return { ...c, mix: m ? (m.want === c.t ? m.got : m.want) : '', from: trackLevels().find((l) => l.added.includes(c.t)) ?? null };
  });
  const charRows = $derived(chars.filter((c) => (heatOf === 'rx' ? c.r : c.x)));
  const pct = (v: number | null | undefined) => (v === null || v === undefined ? 'no data' : `${Math.round(v * 100)}%`);
  const SLIPS: { kind: Exclude<keyof SlipCounts, 'pairs'>; label: string }[] = [
    { kind: 'merged-words', label: 'Words ran together' },
    { kind: 'merged-letters', label: 'Letters ran together' },
    { kind: 'split-letter', label: 'Letter split in 2' },
    { kind: 'split-word', label: 'Word split in 2' },
  ];
  const slipTotal = $derived(slips ? SLIPS.reduce((a, k) => a + slips![k.kind], 0) : 0);
  const slipPairs = $derived(slips ? Object.entries(slips.pairs).sort((a, b) => b[1] - a[1]).slice(0, 6) : []);
  const time = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  /** Five steps of colour, so the key under the grid can name each one. */
  const STEPS = [
    { from: 0, label: 'under 50%' },
    { from: 0.5, label: '50 to 69%' },
    { from: 0.7, label: '70 to 79%' },
    { from: 0.8, label: '80 to 89%' },
    { from: 0.9, label: '90% or more' },
  ];
  const stepOf = (a: number) => STEPS.findLastIndex((s) => Math.round(a * 100) >= Math.round(s.from * 100)) + 1;

  /** Bumped by each press and on leaving, so an earlier pair stops there. */
  let pairTurn = 0;
  async function playPair(want: string, got: string) {
    const mine = ++pairTurn;
    engine.stopAll();
    for (const [k, t] of [want, got].entries()) {
      if (k) await wait(300);
      if (mine !== pairTurn) return;
      await (await playCw(t, { plain: true })).done;
    }
  }
  onDestroy(() => {
    pairTurn++;
    engine.stopAll();
  });

  /** About one dit of a stored send: the middle of its shorter sounds. */
  function ditOf(marks: { start: number; end: number }[]): number {
    const d = marks.map((m) => m.end - m.start).sort((a, b) => a - b);
    const short = d.filter((x) => x < d[0] * 2);
    return short[short.length >> 1] ?? 0;
  }

  /** The parts of the page there is something in. The address holds the screen's name, so these move the page themselves. */
  const parts = $derived(
    [
      { id: 'work', name: 'What to work on', on: tips.length > 0 },
      { id: 'charts', name: 'Charts', on: list.length > 0 },
      { id: 'chars', name: 'Characters', on: list.length > 0 || rx.size > 0 || tx.size > 0 },
      { id: 'sending', name: 'Sending', on: !!lastFist || sends.length > 0 },
      { id: 'sessions', name: 'Sessions', on: recent.length > 0 },
      { id: 'log', name: 'QSO log', on: log.length > 0 },
    ].filter((p) => p.on),
  );
  function jump(id: string) {
    const h = document.getElementById(`progress-${id}`);
    h?.scrollIntoView({ block: 'start' });
    h?.focus({ preventScroll: true });
  }

  function saveLog() {
    const url = URL.createObjectURL(new Blob([logCsv(log, fmtName)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `beepbeep-qso-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  const fmtName = (f: string) => FORMATS.find((x) => x.id === f)?.name ?? f;
  const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
  const day = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  /** Sessions listed before the button that shows the rest. */
  const FEW = 5;
  /** The charts with nothing in them yet: on a wide screen one line stands for them all. */
  const blank = $derived(CHARTS.filter((c) => !c.points().length).map((c) => c.tab));
  /** Side by side on a wide screen, the charts with nothing in them yet come last. */
  const inOrder = $derived([...(strict() ? [...CHARTS.slice(3), ...CHARTS.slice(0, 3)] : CHARTS)].sort((a, b) => Number(!a.points().length) - Number(!b.points().length)));
</script>

<section class="progress">
  <h1>Progress</h1>

  {#if loaded && !list.length}
    <div class="empty">
      <p>Complete a practice session to see your results:</p>
      <ul class="muted">
        <li>Your practice minutes each day, and your speeds for copying and sending.</li>
        <li>Your accuracy for each character, and the characters you mix up most.</li>
        <li>The timing of your sending, and a log of your QSOs (contacts between two stations).</li>
      </ul>
      <Button kind="primary" href={href('practice')}>Go to Practice</Button>
    </div>
  {/if}

  {#if parts.length > 1}
    <nav class="jump" aria-label="On this page">
      {#each parts as p (p.id)}<button type="button" onclick={() => jump(p.id)}>{p.name}</button>{/each}
    </nav>
  {/if}

  {#if tips.length}
    <div class="block">
      <h2 id="progress-work" tabindex="-1">What to work on</h2>
      <ol class="tips">
        {#each tips as t (t.id)}
          <li>
            <div><strong>{t.title}</strong><span class="muted">{t.why}</span>{#each t.lines ?? [] as l (l)}<span class="num">{l}</span>{/each}</div>
            <Button href={href(...t.to)}>{t.action}</Button>
          </li>
        {/each}
      </ol>
    </div>
  {/if}

  {#if !loaded || list.length}
  <div class="strips">
    <Readout
      big
      items={[
        { label: 'Minutes, 7 days', value: minutes },
        { label: 'Sessions, 7 days', value: week.length },
        { label: 'Sending, 7 days', value: sendShare === null ? 'no data yet' : `${sendShare}%`, unit: sendShare === null ? '' : 'of your practice' },
        { label: 'QSOs', value: log.length },
      ]}
    />
    <Readout
      items={[
        { label: 'Lesson', value: level.name.replace(/^Lesson /, '') },
        { label: 'Characters introduced', value: level.known.length },
        { label: 'Comfort speed', value: settings.comfortWpm, unit: 'wpm' },
        { label: 'Stretch speed', value: settings.stretchWpm, unit: 'wpm' },
      ]}
    />
  </div>
  {/if}

  {#if list.length}
    <h2 id="progress-charts" tabindex="-1" class="visually-hidden">Charts</h2>
    <DayBars title="Minutes practised each day" days={daily} goal={settings.sessionMinutes} />
    <div class="which"><Segmented label="Chart" options={CHARTS.map((c, i) => ({ value: i, label: c.tab }))} bind:value={chart} /></div>
    <div class="charts">
      {#each inOrder as c (c.title)}
        <div class:blank={!c.points().length} class="chart" class:shown={CHARTS[chart] === c}><LineChart title={c.title} unit={c.unit} digits={c.digits} points={c.points()} lowerIsBetter={c.lower} sending={c.sending} /></div>
      {/each}
    </div>
    {#if blank.length}<p class="none-yet muted">There is no data yet for {listed(blank)}.</p>{/if}
    <div class="under">
      {#if lastCopy}<p>In your last full Copy drill round, {ago(lastCopy.at)}, you copied {Math.round(lastCopy.accuracy! * 100)}% at {isNum(lastCopy.effectiveWpm) ? speedText(Math.round(lastCopy.wpm), Math.round(lastCopy.effectiveWpm)) : `${Math.round(lastCopy.wpm)} wpm characters`}.</p>{/if}
      <p class="muted small">Each point shows the middle result for that day. For Callsign and word sprint it shows the highest, and rounds you stopped early or repeated count too.</p>
    </div>
  {/if}

  {#if list.length || rx.size || tx.size}
  <div class="block">
    <div class="head">
      <h2 id="progress-chars" tabindex="-1">Accuracy by character</h2>
      <div class="controls">
        <Segmented label="Accuracy of" bind:value={heatOf} options={[{ value: 'rx', label: 'Copying' }, { value: 'tx', label: 'Sending' }]} />
        <Segmented label="Period" bind:value={days} options={[{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }]} />
        {#if !charTable}<Segmented label="Order" bind:value={order} options={[{ value: 'weak', label: 'Weakest first' }, { value: 'lesson', label: 'Lesson order' }]} />{/if}
      </div>
    </div>
    <div class="note">
      <p class="muted small">
        {heatOf === 'rx' ? 'How accurately you copied each character' : 'How accurately the decoder read each character you sent'} over the
        last {days} days. BeepBeep uses up to your last 500 answers for each character.
      </p>
      {#if charRows.length}<button type="button" class="tbtn" onclick={() => (charTable = !charTable)}>{charTable ? 'Colour chart' : 'Table'}</button>{/if}
    </div>
    {#if charTable && charRows.length}
      <!-- A region that scrolls sideways must take keyboard focus (WCAG 2.1.1). -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="scroll" tabindex="0" role="region" aria-label="Accuracy by character, scrolls sideways">
        <table class="chars">
          <thead><tr><th>Character</th>{#if heatOf === 'rx'}<th>Copied</th><th>Answer time</th>{:else}<th>Sent</th><th>Timing error</th>{/if}</tr></thead>
          <tbody>
            {#each charRows as c (c.t)}
              <tr>
                <td class="mono" class:prosign={isProsign(c.t)}>{displayToken(c.t)}</td>
                {#if heatOf === 'rx'}
                <td class="num">{pct(c.r?.accuracy)} <span class="muted">{c.r ? `of ${c.r.n}` : ''}</span></td>
                <td class="num">{c.r?.value ? `${(c.r.value / 1000).toFixed(1)} s` : 'no data'}</td>
                {:else}
                <td class="num">{pct(c.x?.accuracy)} <span class="muted">{c.x ? `of ${c.x.n}` : ''}</span></td>
                <td class="num">{c.x?.value ? `${Math.round(c.x.value / 10)}%` : 'no data'}</td>
                {/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="muted small">{heatOf === 'rx' ? 'Answer time runs from the end of the sound to your first key press, for single characters.' : 'Timing error is the average difference between your timing and standard timing within each character.'}</p>
    {:else}
      <ul class="heat">
        {#each chars as c (c.t)}
          <li class={c.a === null ? 'none' : `s${stepOf(c.a)}`}>
            <button type="button" aria-expanded={picked === c.t} aria-controls="char-detail" onclick={() => (picked = picked === c.t ? '' : c.t)}>
              <span class="mono ch" class:prosign={isProsign(c.t)}>{displayToken(c.t)}</span>
              <span class="pc num">{c.a === null ? '' : `${Math.round(c.a * 100)}%`}<span class="visually-hidden">{c.a === null ? 'no data yet' : ` of ${c.n}`}</span></span>
            </button>
          </li>
        {/each}
      </ul>
      <div id="char-detail" class="detail-slot" aria-live="polite">
        {#if detail}
          <div class="detail">
            <span class="mono big" class:prosign={isProsign(detail.t)}>{displayToken(detail.t)}</span>
            <p>
              {#if detail.r}You copied {Math.round(detail.r.accuracy * detail.r.n)} of {detail.r.n} correctly ({pct(detail.r.accuracy)}){detail.r.value ? `. Your average answer time was ${(detail.r.value / 1000).toFixed(1)} seconds` : ''}.{:else}You haven't copied this character in the last {days} days.{/if}
              {#if detail.x}BeepBeep read {Math.round(detail.x.accuracy * detail.x.n)} of the {detail.x.n} you sent correctly ({pct(detail.x.accuracy)}).{:else}You haven't sent this character in the last {days} days.{/if}
              {#if detail.mix}You mix it up most often with <span class="mono">{nameOf(detail.mix)}</span>.{/if}
              {#if detail.from}You first met this character in <a href={href('practice', 'lessons', encodePart(detail.from.id))}>{detail.from.name}</a>.{/if}
            </p>
            <div class="detail-acts">
              <Button onclick={() => playCw(detail!.t, { plain: true })}>Hear it</Button>
              {#if heatOf === 'tx'}<Button href={href('practice', 'send', 'only', encodePart(detail.t))}>Practise sending {nameOf(detail.t)}</Button>
              {:else if detail.mix}<Button href={href('practice', 'pair', encodePart(detail.t), encodePart(detail.mix))}>Tell {nameOf(detail.t)} and {nameOf(detail.mix)} apart</Button>
              {:else}<Button href={href('practice', 'copy', 'only', encodePart(detail.t))}>Practise copying {nameOf(detail.t)}</Button>{/if}
            </div>
          </div>
        {:else}<p class="muted small">Press a character for its details.</p>{/if}
      </div>
      <ul class="legend" aria-label="What the colours mean">
        {#each STEPS as st, i (st.from)}<li><span class="swatch s{i + 1}" aria-hidden="true"></span>{st.label}</li>{/each}
        <li><span class="swatch none" aria-hidden="true"></span>no data yet</li>
      </ul>
    {/if}
  </div>
  {/if}

  {#if pairs.length}
    <div class="block">
      <h2>Mixed up most</h2>
      <ul class="pairs">
        {#each pairs as p (p.pair)}
          <li>
            <span class="said">You typed <strong class="mono" class:prosign={isProsign(p.got)}>{nameOf(p.got)}</strong> instead of <strong class="mono" class:prosign={isProsign(p.want)}>{nameOf(p.want)}</strong> <span class="muted">{times(p.count)}</span></span>
            <span class="acts">
            <button type="button" class="play" onclick={() => playPair(p.want, p.got)}>Play both<span class="visually-hidden">: {nameOf(p.want)}, then {nameOf(p.got)}</span></button>
            {#if level.known.includes(p.want) && level.known.includes(p.got)}
              <a class="play" href={href('practice', 'pair', encodePart(p.want), encodePart(p.got))}>Practise<span class="visually-hidden"> {nameOf(p.want)} and {nameOf(p.got)}</span></a>
            {/if}
            </span>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if slips && slipTotal}
    <div class="block">
      <h2>Spacing slips</h2>
      <Readout items={SLIPS.map((k) => ({ label: k.label, value: slips![k.kind] }))} />
      {#if slipPairs.length}
        <ul class="slips">
          {#each slipPairs as [d, n] (d)}
            <li><span class="mono">{d}</span>{' '}<span class="muted" aria-hidden="true">·</span>{' '}<span class="num muted">{times(n)}</span></li>
          {/each}
        </ul>
      {/if}
      <div><Button href={href('practice', 'send')}>Open Send drill</Button></div>
    </div>
  {/if}

  {#if lastFist}
    <div class="block">
      <h2 id="progress-sending" tabindex="-1">Timing of your last send</h2>
      <div class="gauges">
        <TimingGauge label="Gap between words" value={lastFist.wordGap ?? null} aim={7} low={ok.wordGap[0]} high={ok.wordGap[1]} unit="units" />
        <TimingGauge label="Gap between letters" value={lastFist.charGap ?? null} aim={3} low={ok.charGap[0]} high={ok.charGap[1]} unit="units" />
        <TimingGauge label="Dah length in dits" value={lastFist.dahRatio ?? null} aim={3} low={ok.dahRatio[0]} high={ok.dahRatio[1]} none="not measured" />
        <TimingGauge label="Dit to gap inside a letter" value={lastFist.weighting ?? null} aim={1} low={ok.weighting[0]} high={ok.weighting[1]} digits={2} none="not measured" />
      </div>
      <p>Speed: <span class="num">{lastFist.wpm.toFixed(0)}</span> wpm. You sent this {ago(lastFistAt)}.</p>
      <p class="muted small">One unit equals one dit at your sending speed.</p>
    </div>
  {/if}

  {#if sends.length || settings.keepSends}
    <div class="block">
      <h2 id={lastFist ? undefined : 'progress-sending'} tabindex="-1">Recent sends</h2>
      {#if sends.length}
        <ul class="sends">
          {#each sends as r, i (i)}
            <li>
              <div class="send-head">
                <span class="mono">{r.text || 'nothing decoded'}</span>
                <span class="muted small">{time(r.at)}</span>
                <button type="button" class="play" onclick={async () => follow(`send${i}`, await playMarks(r.marks))}>Replay</button>
              </div>
              {#if !strict()}<RhythmView rows={[{ label: '', marks: r.marks, tone: 'tx', played: played(`send${i}`) }]} labelWidth={0} unit={ditOf(r.marks)} />{/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted small">You haven't saved any sending yet. Live decoder and Send drill keep your last 8 attempts.</p>
      {/if}
    </div>
  {:else if list.length}
    <p class="muted small">Turn on <a href={href('settings')}>Keep recent sends</a> to replay your last 8 sends here.</p>
  {/if}

  {#if recent.length}
    <div class="block">
      <h2 id="progress-sessions" tabindex="-1">Recent sessions</h2>
        <ul class="recent">
          {#each recentOpen ? recent : recent.slice(0, FEW) as s, i (s.id ?? i)}
            {@const to = routeOf(s)}
            <li>
              <span class="what">{modeName(s)}</span>
              <span class="muted small">{time(s.at)}</span>
              <span class="num muted small">{[secs(s) < 60 ? `${secs(s)} s` : `${Math.round(secs(s) / 60)} min`, isNum(s.accuracy) ? `${Math.round(s.accuracy * 100)}% right` : '', isNum(s.wpm) && s.wpm > 0 ? `${Math.round(s.wpm)} wpm` : ''].filter(Boolean).join(' · ')}</span>
              {#if to}<a class="play" href={href(...to)}>Practise again<span class="visually-hidden">: {modeName(s)}</span></a>{/if}
            </li>
          {/each}
        </ul>
      {#if recent.length > FEW}<div><Button expanded={recentOpen} onclick={() => (recentOpen = !recentOpen)}>{recentOpen ? `Show the last ${FEW}` : `Show all ${recent.length} sessions`}</Button></div>{/if}
    </div>
  {/if}

  {#if log.length}
  <div class="block">
    <div class="head">
      <h2 id="progress-log" tabindex="-1">QSO log</h2>
      <Button onclick={saveLog}>Save log (.csv)</Button>
    </div>
      <!-- A region that scrolls sideways must take keyboard focus (WCAG 2.1.1). -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="scroll" tabindex="0" role="region" aria-label="QSO log, scrolls sideways">
        <table class="log">
          <thead><tr><th>Date</th><th>Format</th><th>Callsign</th><th>Name</th><th>Location</th><th>Report sent</th><th>Report received</th><th>Time</th><th>You copied</th><th>They copied</th></tr></thead>
          <tbody>
            {#each [...log].reverse() as q (q.id)}
              <tr>
                <td data-label="Date">{day(q.at)}</td><td data-label="Format">{fmtName(q.format)}</td><td data-label="Callsign" class="mono">{q.call}</td><td data-label="Name" class="mono">{q.name}</td>
                <td data-label="Location" class="mono">{q.qth}{q.state && q.state !== q.qth ? ` ${q.state}` : ''}</td><td data-label="Report sent" class="num">{q.format === 'sst' ? 'no report in SST' : q.rstSent || 'none'}</td><td data-label="Report received" class="num">{q.format === 'sst' ? 'no report in SST' : q.rstRcvd || 'none'}</td>
                <td data-label="Time" class="num">{Math.floor(q.seconds / 60)}:{String(q.seconds % 60).padStart(2, '0')}</td>
                <td data-label="You copied" class="num">{Math.round(q.copyScore * 100)}%</td><td data-label="They copied" class="num">{Math.round(q.sendScore * 100)}%</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
  </div>
  {/if}
</section>

<style>
  .progress {
    display: flex;
    flex-direction: column;
    gap: var(--s-5);
  }

  .small {
    font-size: var(--size-s);
  }

  .recent {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .recent li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--s-2);
    min-height: var(--target);
    padding: var(--s-half) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .recent .what {
    flex: 1 1 200px;
  }

  .jump {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--s-3);
    margin: calc(-1 * var(--s-3)) 0;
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

  .strips {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .gauges {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
    gap: var(--s-3) var(--s-5);
  }

  .controls {
    display: flex;
    gap: var(--s-1);
    flex-wrap: wrap;
  }

  .note {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--s-2);
  }

  .tbtn {
    flex: none;
    border: 0;
    background: none;
    color: var(--muted);
    font-size: var(--size-s);
    text-decoration: underline;
    padding: 0;
    min-height: var(--target-min);
  }

  table.chars {
    min-width: 0;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
    flex-wrap: wrap;
  }

  .slips {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-half) var(--s-3);
  }

  .sends {
    list-style: none;
    padding: 0;
    margin: 0;
  }

  .sends li {
    display: flex;
    flex-direction: column;
    gap: var(--s-half);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .send-head {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
  }

  .send-head .mono {
    overflow-wrap: anywhere;
    min-width: 0;
  }

  .which {
    display: none;
  }

  @media (max-width: 760px) {
    .which {
      display: block;
    }

    .chart:not(.shown) {
      display: none;
    }
  }

  /* Wide: a line of text stands for the charts with nothing in them. Narrow: the one chosen says so itself. */
  @media (min-width: 761px) {
    .chart.blank {
      display: none;
    }
  }

  @media (max-width: 760px) {
    .none-yet {
      display: none;
    }
  }

  .charts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 440px), 1fr));
    gap: var(--s-4) var(--s-5);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }

  .heat {
    list-style: none;
    padding: 0;
    margin: var(--s-1) 0 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(52px, 1fr));
    gap: 2px;
  }

  .heat li {
    border-radius: var(--radius);
    background: var(--surface);
  }

  .detail-slot {
    min-height: 60px;
  }

  .detail {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-3);
    padding: var(--s-1) var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .detail p {
    flex: 1 1 260px;
  }

  .detail .big {
    font-size: var(--size-big);
    font-weight: var(--weight-strong);
  }

  .detail-acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }

  .heat button[aria-expanded='true'] {
    outline: 2px solid var(--ink);
    outline-offset: 1px;
  }

  .heat button {
    width: 100%;
    min-height: 52px;
    padding: 0;
    border: 0;
    border-radius: var(--radius);
    background: none;
    color: inherit;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }

  :is(.heat li, .swatch).none {
    border: var(--hairline) dashed var(--line-strong);
    background: none;
  }

  :is(.heat li, .swatch).s1 {
    background: var(--heat-1);
  }

  :is(.heat li, .swatch).s2 {
    background: var(--heat-2);
  }

  :is(.heat li, .swatch).s3 {
    border: var(--hairline) solid var(--line-strong);
    background: var(--heat-3);
  }

  :is(.heat li, .swatch).s4 {
    background: var(--heat-4);
  }

  :is(.heat li, .swatch).s5 {
    background: var(--heat-5);
    color: var(--heat-5-ink);
  }

  .legend {
    list-style: none;
    margin: var(--s-half) 0 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-half) var(--s-2);
    font-size: var(--size-s);
    color: var(--muted);
  }

  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .swatch {
    width: 14px;
    height: 14px;
    border: var(--hairline) solid var(--line);
    border-radius: 2px;
  }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-2);
  }

  .tips {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: var(--hairline) solid var(--line);
  }

  .tips li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-1) var(--s-3);
    padding: var(--s-1) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  .tips div {
    display: flex;
    flex: 1 1 280px;
    flex-direction: column;
    max-width: var(--reading);
  }

  .ch {
    font-size: var(--size-m);
    font-weight: var(--weight-strong);
  }

  .pc {
    font-size: var(--size-s);
  }

  .pairs {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
  }

  .pairs li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-half) var(--s-2);
    padding: var(--s-half) 0;
    border-bottom: var(--hairline) solid var(--line);
    min-height: var(--target);
  }

  .said {
    flex: 1 1 220px;
  }

  .acts {
    display: flex;
    gap: var(--s-1);
  }

  .play {
    margin-left: auto;
    border: var(--hairline) solid var(--line);
    background: transparent;
    border-radius: var(--radius);
    min-height: var(--target-min);
    padding: 0 var(--s-1);
    font-size: var(--size-s);
    display: inline-flex;
    align-items: center;
    text-decoration: none;
  }

  .play + .play {
    margin-left: 0;
  }

  .scroll {
    overflow-x: auto;
  }

  .scroll:focus-visible {
    outline: 2px solid var(--signal);
    outline-offset: 2px;
  }

  table {
    border-collapse: collapse;
    font-size: var(--size-s);
    min-width: 640px;
  }

  th,
  td {
    text-align: left;
    padding: var(--s-half) var(--s-2) var(--s-half) 0;
    border-bottom: var(--hairline) solid var(--line);
    white-space: nowrap;
  }

  th {
    color: var(--muted);
    font-weight: var(--weight-strong);
  }

  /* On a phone each contact is a block of its own: who and when, then the rest with its names. Nothing scrolls sideways. */
  @media (max-width: 600px) {
    .log {
      display: block;
      min-width: 0;
    }

    .log thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .log tbody {
      display: block;
    }

    .log tr {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--s-half) var(--s-2);
      padding: var(--s-1) 0;
      border-bottom: var(--hairline) solid var(--line);
    }

    .log td {
      padding: 0;
      border: 0;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    .log td::before {
      content: attr(data-label);
      display: block;
      color: var(--muted);
      font-family: var(--font-ui);
      font-size: var(--size-xs);
    }

    .log td:nth-child(3) {
      order: -1;
      font-size: var(--size-m);
      font-weight: var(--weight-strong);
    }
  }
</style>
