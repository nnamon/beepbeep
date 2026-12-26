// What the signal bar shows: input level, tone lock, key state, speed.

import { untrack } from 'svelte';
import { engine, type MicInfo } from '../audio/engine';
import { settings } from './settings.svelte';

export const signal = $state({
  micOn: false,
  starting: false,
  info: null as MicInfo | null,
  error: '',
  level: -90,
  pitch: null as number | null,
  snr: 0,
  keyDown: false,
  wpm: 0,
  /** True during receive drills: the bar hides key and level in strict mode. */
  receiving: false,
  /** Last time the key was down (ms, performance clock). */
  lastKeyDown: 0,
  /** A short message such as a speed change, cleared after a moment. */
  notice: '',
  /** A decoder is listening to the on-screen touch key: the pad is live. */
  touchKey: false,
  /** Screens where you send are open: the pad stays in place (faded while not listening). */
  touchArea: 0,
});

let noticeTimer: ReturnType<typeof setTimeout> | null = null;

export function notify(text: string) {
  signal.notice = text;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (signal.notice = ''), 1800);
}

let unsub: (() => void) | null = null;
/** Why the last start failed, as the browser (or the engine) said it. */
let failure: unknown = null;

/** The error behind the last failed start of the microphone; `micError` words it. */
export function lastMicFailure(): unknown {
  return failure;
}

/** A start still waiting (often on the browser's permission prompt). */
let pending: Promise<MicInfo | null> | null = null;

/**
 * Starts the microphone. A second press while the browser is still asking for
 * it shares that start instead of opening a second stream, which would stay
 * on after you leave.
 */
export function startMic(): Promise<MicInfo | null> {
  pending ??= openMic().finally(() => (pending = null));
  return pending;
}

async function openMic(): Promise<MicInfo | null> {
  signal.starting = true;
  signal.error = '';
  failure = null;
  try {
    const info = await engine.startMic(settings.micDeviceId || undefined);
    signal.info = info;
    signal.micOn = true;
    if (settings.pinnedHz) engine.command({ type: 'pin', hz: settings.pinnedHz });
    if (settings.squelchDb) engine.command({ type: 'squelch', db: settings.squelchDb });
    unsub?.();
    const own = engine.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'status') {
          signal.level = e.level;
          signal.pitch = e.pitch;
          signal.snr = e.snr;
          signal.keyDown = e.keyDown;
          if (e.keyDown) signal.lastKeyDown = performance.now();
        } else if (e.type === 'lock') signal.pitch = e.hz;
      }
    });
    // While Radio listens, its detector hears the microphone instead: the bar
    // shows the level, no pitch (there may be many), and the key light while
    // any signal keys.
    const radio = engine.onRadio((b) => {
      signal.level = b.level;
      signal.pitch = null;
      signal.snr = 0;
      signal.keyDown = b.keying > 0;
      if (b.keying) signal.lastKeyDown = performance.now();
    });
    unsub = () => {
      own();
      radio();
    };
    return info;
  } catch (err) {
    failure = err;
    signal.error = micError(err);
    signal.micOn = false;
    return null;
  } finally {
    signal.starting = false;
  }
}

// A microphone unplugged while on (or taken by the system): it is off, and the screens that listen say so.
engine.onMicEnded(() => {
  stopMic();
  signal.error = 'The microphone was disconnected.';
});

export function stopMic() {
  unsub?.();
  unsub = null;
  engine.stopMic();
  signal.micOn = false;
  signal.pitch = null;
  signal.keyDown = false;
  signal.level = -90;
}

/** A failed start of the microphone, in a plain sentence. */
export function micError(err: unknown): string {
  const name = (err as { name?: string })?.name;
  if (name === 'NotAllowedError') return "The microphone is blocked. Allow it in the browser's site settings, then try again.";
  if (name === 'NotFoundError') return 'No microphone was found.';
  if (name === 'NotReadableError') return 'Another app is using the microphone.';
  return "The microphone didn't start.";
}

/**
 * Call from a screen where you send (in an $effect): the touch key pad stays
 * on screen while it is open, so it does not come and go, moving the layout,
 * each time a decoder starts or stops. Returns the release.
 */
export function touchKeyArea(): () => void {
  // Untracked: the calling effect must not depend on the count it changes.
  untrack(() => signal.touchArea++);
  return () => {
    untrack(() => (signal.touchArea = Math.max(0, signal.touchArea - 1)));
  };
}
