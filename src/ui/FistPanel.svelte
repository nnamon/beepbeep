<script lang="ts">
  // One note first, then each measurement on a scale against its aim. The shaded
  // part of a scale is what earns no note at the tolerance set in Settings.
  import type { FistReport } from '../lib/train/fist';
  import { okRanges } from '../lib/train/scoring';
  import { settings } from '../lib/state/settings.svelte';
  import TimingGauge from './TimingGauge.svelte';

  let { report, note = '' }: { report: FistReport | null; /** Null: the screen shows the note itself. */ note?: string | null } = $props();
  const ok = $derived(okRanges(settings.sendTolerance));
</script>

<div class="panel">
  {#if note !== null}
    <div>
      <h3>Timing note</h3>
      <p class="note">{note || 'Send a few characters to see your timing.'}</p>
    </div>
  {/if}
  {#if report}
    <div class="gauges">
      <TimingGauge label="Gap between words" value={report.wordGap} aim={7} low={ok.wordGap[0]} high={ok.wordGap[1]} unit="units" />
      <TimingGauge label="Gap between letters" value={report.charGap} aim={3} low={ok.charGap[0]} high={ok.charGap[1]} unit="units" />
      <TimingGauge label="Dah length in dits" value={report.dahRatio} aim={3} low={ok.dahRatio[0]} high={ok.dahRatio[1]} none="not measured" />
      <TimingGauge label="Dit to gap inside a letter" value={report.weighting} aim={1} low={ok.weighting[0]} high={ok.weighting[1]} digits={2} none="not measured" />
    </div>
    <dl>
      <div><dt>Characters read with confidence</dt><dd class="num">{Math.round(report.clean * 100)}%</dd></div>
      <div><dt>Speed</dt><dd><span class="num">{report.wpm.toFixed(0)}</span> wpm</dd></div>
    </dl>
  {/if}
</div>

<style>
  .panel,
  .gauges {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }

  .gauges {
    gap: var(--s-2);
  }

  .note {
    margin-top: var(--s-half);
    font-size: var(--size-l);
    line-height: 1.35;
  }

  dl {
    margin: 0;
    border-top: var(--hairline) solid var(--line);
    font-size: var(--size-s);
  }

  dl div {
    display: flex;
    justify-content: space-between;
    gap: var(--s-2);
    padding: var(--s-half) 0;
    border-bottom: var(--hairline) solid var(--line);
  }

  dt {
    color: var(--muted);
  }

  dd {
    margin: 0;
  }
</style>
