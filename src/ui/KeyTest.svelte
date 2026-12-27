<script lang="ts">
  // Setup: try the chosen input before calibrating or starting a drill. Every
  // press sounds, moves the tape and is read back. LICW strict mode shows no
  // tape, only that the key is down and what was read after a pause.
  import { onDestroy } from 'svelte';
  import KeyTape from './KeyTape.svelte';
  import TokenText from './TokenText.svelte';
  import { engine } from '../lib/audio/engine';
  import { LiveDecoder, type InputSource } from '../lib/audio/live';
  import { outputsToText } from '../lib/decoder/pipeline';
  import { settings, strict } from '../lib/state/settings.svelte';
  import { signal } from '../lib/state/signal.svelte';
  import { textTokens } from '../lib/util/text';

  let { source }: { source: InputSource } = $props();

  let live = $state.raw<LiveDecoder | null>(null);
  let read = $state('');
  let used = $state(false);
  let gone = false;
  let n = 0;
  let quiet: ReturnType<typeof setTimeout> | null = null;

  // The parent makes a new one of these when the input changes.
  // svelte-ignore state_referenced_locally
  const l = new LiveDecoder({
    source,
    charWpm: settings.sendWpm,
    pitch: settings.pitch,
    onKey: (down) => {
      used = true;
      if (quiet) clearTimeout(quiet);
      if (down) return;
      // After a pause the next press starts a new line of text.
      quiet = setTimeout(() => void finish(), 2000);
    },
    onOutput: () => {
      const at = ++n;
      if (strict()) return;
      void l.settled().then((o) => {
        if (at === n && !gone) read = outputsToText(o);
      });
    },
  });
  void l.start().then(() => {
    if (gone) l.stop();
    else live = l;
  });

  /** After a reload the browser keeps sound off until a press: that press turns it on, and the test starts. */
  const wake = () => {
    if (!live && !gone) void engine.ensure().catch(() => undefined);
  };

  async function finish() {
    l.flush();
    const at = ++n;
    const text = outputsToText(await l.settle());
    if (gone || at !== n) return;
    if (text) read = text;
    l.resetOver();
  }

  onDestroy(() => {
    gone = true;
    if (quiet) clearTimeout(quiet);
    l.stop();
  });

  const HOW: Record<InputSource, string> = {
    mic: 'Send a few dits and dahs near the microphone to test it.',
    touch: 'Press the touch key to test it.',
    straight: 'Hold Space on the keyboard to test it.',
    iambicA: 'Press [ and ] on the keyboard to test the paddles.',
    iambicB: 'Press [ and ] on the keyboard to test the paddles.',
  };
</script>

<svelte:window onkeydown={wake} onpointerdown={wake} />

<div class="test">
  <div class="line">
    <span class="led" class:on={signal.keyDown} aria-hidden="true"></span>
    {#if read}
      <span class="label">BeepBeep read</span>
      <TokenText tokens={textTokens(read.slice(-24)).map((t) => ({ t }))} size="m" />
    {:else}
      <p class={used ? '' : 'muted'}>{used ? 'Your key is coming through.' : HOW[source]}</p>
    {/if}
  </div>
  {#if !strict()}<KeyTape live={() => live} />{/if}
</div>

<style>
  .test {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    padding: var(--s-1) var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    background: var(--well);
    color: var(--ink);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--s-1);
    min-height: var(--s-4);
  }

  .led {
    flex: none;
    width: 12px;
    height: 12px;
    border: 1.5px solid var(--muted);
    border-radius: 50%;
  }

  .led.on {
    border-color: var(--signal);
    background: var(--signal);
  }
</style>
