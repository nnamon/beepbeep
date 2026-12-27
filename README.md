# BeepBeep

BeepBeep is a browser-based CW (Morse code) trainer. It reads your keying through the microphone, from the tone of a radio, practice oscillator or buzzer. You can also key on the screen or the keyboard.

**https://nnamon.github.io/beepbeep/** · [Version history](CHANGELOG.md)

BeepBeep runs in desktop and phone browsers (Safari on iOS 16.4+, current Chrome on Android), installs as an offline web app, and saves your progress in the browser when its storage is available. Export a backup from Settings before you clear browser data.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/live-decoder-dark.png"><img src="docs/images/live-decoder-light.png" alt="The Live decoder has read VVV CQ CQ DE K1ABC K from the microphone. A tape under the text shows the latest dits and dahs, and below it the rhythm of the last 20 or so is drawn above the standard rhythm. On the right, one note says the timing is within range, and four gauges show the gaps between words and letters, the dah length and the dits against their targets."></picture>

Live decoder: the example uses simulated keying with fan noise and speech, supplied as microphone input during a browser test.

<table>
<tr>
<td width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/phone-pocket-dark.png"><img src="docs/images/phone-pocket-light.png" alt="A Pocket round on a phone after a wrong answer. The character was I and M was typed. The rhythm of I is drawn above the rhythm of M, and the Play both and Next buttons are at the bottom."></picture></td>
<td width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/phone-practice-dark.png"><img src="docs/images/phone-practice-light.png" alt="The Practice screen on a phone, on the Koch course. Today has a button that plays the new character of Lesson 14, then lists 4 steps in order, about 14 minutes in all: Spot the new character: J, which is larger and has a Start button, then the Copy drill (2 rounds), Time to recognise (TTR) and Hear it, send it. Sound surfing is under If you have time."></picture></td>
<td width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/phone-setup-dark.png"><img src="docs/images/phone-setup-light.png" alt="Setup on a phone with the microphone on. The spectrum has the tone's peak marked. Under it the tone is heard at 604 Hz, with a button that pins that pitch, and below are how loud the input is and how far the tone is above the noise. Test your input has read 2 Vs and draws the dits and dahs."></picture></td>
</tr>
<tr>
<td>Pocket: audio quiz rounds on a phone. Outside strict mode, after a wrong answer to a single character you hear the right one followed by your pick.</td>
<td>Practice: your current lesson and today's checklist. Start opens the first step.</td>
<td>Setup: finds your sidetone pitch amid other sounds in the room.</td>
</tr>
</table>

<table>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/send-drill-dark.png"><img src="docs/images/send-drill-light.png" alt="The Send drill after a 4-letter word was sent with the Space bar as a straight key. BeepBeep read all 4 letters. The rhythm sent is drawn above the standard rhythm. The one note says the gaps between letters are short: 2.2 units, aim 3 (a unit is one dit long), and the gauge for letter gaps marks them in red, outside the target range."></picture></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/qso-dark.png"><img src="docs/images/qso-light.png" alt="A contest QSO (a contact between two stations) with the simulated station W4N, after it ended. You copied its serial number, 157, and it copied your callsign, serial number and report. Beside that is one note on your timing, with gauges for your gaps, dahs and dits. Below is the whole exchange, with the station's lines on the left and yours on the right."></picture></td>
</tr>
<tr>
<td>Send drill: compare what BeepBeep read with the text you were asked to send, and your rhythm with standard timing.</td>
<td>QSO simulator: work a simulated contest station, then compare what each side copied.</td>
</tr>
</table>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/progress-dark.png"><img src="docs/images/progress-light.png" alt="Progress after a few weeks of practice. What to work on comes first: a pair of characters to tell apart and characters to copy, each with a button that opens a drill. Below it are minutes and sessions in the last 7 days, the share of your practice spent sending, QSOs, your lesson, the characters introduced and your comfort and stretch speeds. Charts show the minutes practised each day, your Copy drill speed, the highest speed you copied in Callsign and word sprint, your sending speed as decoded, the time you had to answer in Time to recognise (TTR) and characters missed in a row in Sound surfing. Below, each character introduced by lesson 40 is coloured by how accurately you copied it."></picture>

Progress: focus areas, speed trends over time, and per-character copy accuracy.

## Features

| Area | Modes |
| --- | --- |
| Send | Live decoder, Send drill (decoded text first, then one timing note) |
| Both | Hear it, send it; QSO simulator |
| Receive | Copy drill (your lesson or your own text), Spot the new character, Tell two apart, Time to recognise (TTR), Sound surfing, Head copy, Callsign and word sprint |
| Pocket | Phone audio quizzes: characters, short combinations, words, callsigns, phrases, custom sets. Listen only plays characters and names them (by voice, or on screen if spoken answers are off; strict mode needs the voice, and Listen only stops if it can't play), with nothing to answer |
| QSO | Learn QSOs: guided lessons on each part of a contact. BeepBeep checks the replies you type or key. QSO simulator: ragchew (chat), LICW QSO protocol, SKCC (Straight Key Century Club), K1USN SST, POTA and SOTA (parks and summits), contests and DX pileups |
| Radio | Decode live Morse off a radio, up to 8 signals at the same time, with one followed in large text and the rest listed by pitch. Copy any signal or save a timestamped .txt transcript |
| LICW exercises | Syllabus exercises for BC1 to BC3, INT 1 to 3, ADV 1 to 3, TTR+ and OverLearn: familiarity, recognition, TTR, VET and VST, groups, Speed Racing, CW-voice-CW and more, at each stage's speeds |

Practice opens on today's checklist: steps in order for your lesson, which can include more rounds in a longer session. Start opens the first step, and a button above each drill opens the next one. A step ticks itself when its rounds are done. Rounds you stop early, rounds with your own text and rounds on other characters than the step's don't count. A round in an earlier lesson of the same course does, except for a step about new characters.

BeepBeep supports two course tracks: classic Koch order (K M R S U…) and the LICW Beginners Carousel (BC1, BC2). Students in an LICW class can start the carousel at the lesson where they joined. LICW strict mode follows the LICW Method Guide: it hides rhythm drawings and the character reference, holds the written answers of scored copying rounds until the end (a voice can still name them), shows decoded sending only after you pause, and hides the paddle options in BC1 and BC2.

The LICW exercises work for both class students and self-study. They run on generated material from your lesson or your own pasted text or `.txt` files, playing line by line or word by word. Morse Browser's `{cw|speech}` markup works too, so a line can send one thing and speak another. BeepBeep ships none of LICW's class texts.

You can key through the microphone, the on-screen touch key, or a keyboard as a straight key (Space, `[` or `]`) or iambic paddles (`[`/`]` or `Z`/`X`). A real key plugged into a VBand USB adapter works the same way: left Ctrl keys a straight key or the dit paddle, and right Ctrl keys the dah paddle. Open the in-app Guide (`#/guide`) to see how to get started with or without a key.

## How decoding works

Signal processing and a small statistical decoder; there is no trained network in the app. Parameters were tuned on synthetic audio, simulated beginner keying and microphone recordings.

### Tone detection (`src/lib/dsp/detector.ts`, runs in an AudioWorklet)

1. **Pitch search.** A peak-hold FFT (4096 points, about every 43 ms) finds the strongest keyed peak between 300 and 1200 Hz and locks to it. A pitch pinned in Setup is used instead, but the search goes on within 75 Hz of it: a keyed tone that keeps starting and stopping there, and scores 8 times what the pinned pitch scores, takes the lock. A buzzer or oscillator 30 Hz from the pin is heard this way. After a lock, the previous 2.5 s of audio is processed again so the first characters are kept.
2. **Lock-in channel.** The input is mixed down from the locked pitch to I and Q, and both are low-passed (2nd order, cutoff about 4/dit, 50 Hz at 15 wpm). The envelope, at 1 kHz, is the tone level in a band about 100 Hz wide.
3. **Thresholds.** Levels are in dB above the channel's noise floor. The floor follows the median room level at up to 10 dB/s, so marks, voices and thumps move it very little. Key-down needs the envelope halfway (in dB) between the floor and the level of recent marks, and above the squelch: 9 dB by default, or half the tone's rise over the room measured at calibration. Key-up is at 40% of that span, or 10 dB below the mark's own level; the second rule ends marks in rooms with echo.
4. **Room gate.** Two more lock-in channels, a few hundred hertz either side of the tone, measure the room. When the room rises 6 dB or more in them, key-down also needs the tone channel to rise 8 dB more than they do. Typing, key thumps, doors and fans raise all three channels; a sidetone raises only its own.
5. **Pitch steadiness.** The tone channel's phase is compared with its value 4 ms earlier. A keyed tone gives a constant phase rate (its pitch offset from the lock), the same in every mark. Key-down needs that rate within 20 Hz of the lock until three marks are learned, then within 10 Hz of the learned pitch.
6. **Whole-mark pitch check.** When a mark ends, its pitch is measured over its steady middle (phase against the value 10 ms earlier, across the plateau), to within 1–2 Hz. It must be within 3 Hz of the pitch learned from earlier marks (4 Hz around a pinned pitch until three marks are in), with a wider tolerance for short marks. Marks that fail are withdrawn. If four steady withdrawn marks agree on another pitch, the pin is taken to be wrong: the lock moves to that pitch and the last 2.5 s is processed again, so the withdrawn marks count. A mark in progress ends once the pitch has been off for 0.6 dit, so speech continuing after a dah is not added to it.
7. **Third harmonic and second detector.** Buzzers and square-wave oscillators have a strong third harmonic. If accepted marks show the third harmonic rising with the tone, every later mark must have it; voices and radios near the same pitch rarely do. A second detector then runs at three times the tone's pitch, as measured from the marks, which can be a few hertz from the locked pitch. Speech and radio voices mask the fundamental much more than the third harmonic, so when the fundamental channel hears sound that is not the tone, marks from the second detector are used; when it hears silence or the tone, the fundamental decides. Silence is its level over 10 ms within 6 dB of its floor, whatever the bands beside it hear. When the fundamental withdraws a mark because a voice pulled its pitch away, and the second detector heard the same mark as the tone, the mark is kept. In a quiet room the harmonic can ring on for up to 90 ms after the key is up, about 12 dB down; while it does, the second detector starts a new mark only within 6 dB of the last mark's level. A pure-sine sidetone has no third harmonic, and both stay off.
8. **Edge timing.** Each edge is placed where the envelope crosses half the mark's amplitude (6 dB down), searching back up to 200 ms, so a key thump that delays the decision does not shorten the mark. A state change must hold for a short debounce. Marks shorter than a quarter dit are dropped as clicks.

On laptop microphone recordings (`src/lib/decoder/samples.test.ts`), V's and CQs keyed in a quiet or noisy room decode correctly. Talking near the laptop gave 24 to 38 false letters per take with the earlier detector and gives 1 or 2 now. Keying while typing, talking or with a radio playing still decodes with errors: where another sound covers the tone at its pitch, that stretch is lost unless the second detector hears it at the third harmonic. On synthetic room sounds (`src/lib/dsp/room.test.ts`), a fan and typing give no letters (a fan gave 30 letters in 80 s before) and speech gives 4 letters in 80 s (58 before).

### Decoding (`src/lib/decoder/`)

1. Dit and dah lengths come from k-means on recent mark durations. Until the marks show both lengths, a mark goes to the nearer of the expected dit and dah, with the boundary two thirds of the way to the dah: beginners key slower than their speed setting far more often than faster, so EE keyed at 8 wpm with the setting at 15 reads as EE, not T T. A mark longer than 5 dahs, and at least 1.2 s, is a key held down: it is ignored and does not change the speed estimate. Gap classes are learned separately: the deepest valleys in the density of recent gaps (log time) separate gaps inside a letter, between letters and between words. Hand keying needs this because its gaps do not scale with its marks; a touch key, for example, gives short taps with long pauses.
2. A pattern that is not a valid character is split at its most prominent internal gap.
3. The whole over (one station's turn at sending: here, what you key before you pause or press Done sending) is decoded again by a search (`settle.ts`). Each reading is scored on timing, with a tempo per letter drawn from a tempo curve across the over and an allowance for hesitations that only lengthens gaps, plus a light language model: character trigrams over operating text, callsigns and English, and word-level terms for real words, callsign shapes, numbers and repeats such as CQ CQ. A beam search keeps the best readings; the fist is re-estimated from the best one and the over is decoded again. The language model only decides between readings the timing scores about equally, so clearly sent wrong text decodes as sent. Practice groups of a lesson's few characters (KKKMM MKMK KKMM) are text no language model expects, so a reading can also be scored as groups: few characters, about five to a group. When a fist's gaps all sit within about 10% of their class, the search trusts them from its first reading, so a letter gap is not taken for a word gap or a pause inside a letter. The search runs in a worker, and key events carry their own timestamps, so neither affects the timing measurement.
4. While you key, the over is read again after every letter. A word is written once about 20 marks (five or six letters) follow it, using the full search, and does not change after that (`stable.ts`); later readings must start with it. A change of speed later in the over does not rewrite words already shown. On the beginner scorecard this costs about 0.6 points of character error against reading the whole over again.

Tests run the same code on synthetic audio with noise, fading, interference, static, chirp, drift, room echo and hand-sent timing (`src/lib/decoder/accuracy.test.ts`), on synthetic room sounds (`src/lib/dsp/room.test.ts`), on a tone with a third harmonic under talking and with the harmonic ringing on after key-up (`src/lib/dsp/ear.test.ts`), and on simulated beginner keying with short dahs, rushed letters, hesitations, speeding up and touch-key pauses (`src/lib/decoder/newbie.test.ts`, which prints a scorecard for the end of the over and for what is shown while keying).

A character is shown once the silence after it is longer than a gap inside a character, about 1.7 dits. Latency from key-up (90th percentile, `src/lib/decoder/latency.test.ts`): 184 ms at 12 wpm, 153 ms at 15, 115 ms at 20, 84 ms at 30.

### Radio (`src/lib/radio/`, the detector runs in an AudioWorklet of its own)

The Radio screen reads up to 8 signals in a radio's audio at the same time. While it listens, the tone detection above does not run: the microphone feeds this detector instead (`detector.ts`, in `radio.worklet.ts`).

1. **Finding signals.** The input is low-passed and reduced to about 8 kHz. A spectrum search (64 ms frames, every 16 ms) scores narrow peaks that hold their pitch from one frame to the next and keep starting and stopping, as a keyed tone does. A voice's harmonics glide, so they score little. A pitch that scores enough gets a channel of its own, which first hears the last 6 seconds of audio again, so the first characters are kept. Tones closer than 25 Hz share a channel. At most 8 channels run at once.
2. **A channel per signal.** Each channel mixes its pitch down to I and Q and averages them over 0.6 and then 0.3 of a dit, sized to the shorter of two dits: the one its own marks show and the one its decoder measures. Key-down needs the level halfway, in dB, between the channel's own noise and the level of its marks, and both follow the signal as it fades. A rise across the whole band away from the channels (a static crash, a voice) lifts the noise while it lasts. Digital silence (a muted input, or the first moments of a microphone stream) is left out of every noise estimate.
3. **Checking each mark.** When a mark ends it must stand clear of the noise, hold its pitch, sit at a pitch the channel knows, be about as loud as the channel's earlier marks there, and not be a louder signal nearby heard through the channel's filter. A mark that fails is withdrawn and never reaches the decoder. Where another sound held the level up between two marks, the mark is cut in two.
4. **Passing a channel on.** A new channel shows nothing until 5 of its last 6 marks agree in pitch, level and glide. Then its marks so far are decoded at once. A channel with no mark for 45 seconds is dropped. When all 8 are in use, a new signal can take the place of one silent for more than 10 seconds.
5. **Decoding each signal.** Each signal has its own decoder (`channel.ts`), built from the one for your own keying. Nobody presses Done sending on a radio, so an over (one station's turn at sending) ends after a silence of about 3 word gaps, and never under a second. Each over is read by the whole-over search. When the two sides of a QSO take turns on nearly one pitch, a clear change of speed at a word gap starts a new over there. A new line starts at each over and after a word that hands over (K, KN, SK, BK). A word is written once about 20 marks follow it and does not change after that. The detector's events reach the decoders in batches every 50 ms, and each decoder is told the time as it was about 0.35 seconds ago, since the detector can take that long to decide on a mark. The searches of every signal take turns in one worker.
6. **Signals that stop.** A signal keeps its text after it stops, and is shown as quiet once it has not been heard for 30 seconds. A new channel within 25 Hz of it later goes on with it, on a new line. Of the signals whose channel has ended, the 20 most recently heard stay listed until Clear; Save keeps the text of every signal since the last Clear. On screen each signal keeps its last 20,000 characters (Save keeps 100,000), so memory stays the same over hours of listening.

On 26 band clips made for the tests (`src/lib/radio/scenarios.ts`: strong and weak signals, fading, static, a voice nearby, pairs of signals 80, 150 and 300 Hz apart, QSOs on nearly one pitch, a busy band of 5, a straight key, a bug, a code-practice broadcast, drift and chirp), the whole pipeline as the app runs it gets 0.8% of characters wrong (26 errors in 3,315). Each of the 32 signals in them reads with under 10% wrong, and the 3 clips with no signal give no text at all (`src/lib/radio/multi.score.test.ts`, `RADIO_APP=all`). The same clips with other random noise, static, voices and fading, which the detector was not tuned on, give 1.0% and 0.9%. With a plain decoder per channel instead, the detector gets 0.8%, 1.1% and 1.1%. No recordings off a real radio have been tested yet. In Chromium the detector takes about 2% of the time the audio lasts, with 3 signals.

## Development

All tooling runs in containers. Nothing is installed on the host. The rules for changes, and for the app's wording, are in [AGENTS.md](AGENTS.md).

```sh
docker compose run --rm dev npm install
docker compose run --rm dev npm test                          # unit and decoder accuracy tests
docker compose run --rm dev npm run check                     # svelte-check
docker compose run --rm dev npm run lint:css                  # colour values only in tokens.css
docker compose run --rm --service-ports dev npm run dev       # http://localhost:7373
docker compose run --rm e2e                                   # Playwright: screens, axe, fake-mic decode, flows, visual
docker compose run --rm voice                                 # regenerate public/voice/ (Kokoro TTS)
```

The README images in `docs/images/` come from `e2e/readme.spec.ts`: `docker compose run --rm -T -e README_SHOTS=1 -e GITHUB_SHA=$(git rev-parse HEAD) e2e npx playwright test --project=readme`.

Screenshots from the e2e run land in `test-results/screens/`, for desktop, iPhone 13, Pixel 7 and a 360 px phone. The specimen page has visual baselines in `e2e/__screenshots__/`; refresh them with `docker compose run --rm e2e npx playwright test e2e/visual.spec.ts --update-snapshots` after a deliberate change.

Real recordings for the decoder go in `fixtures/recordings/` (see the README there). The test is skipped while it is empty.

Microphone samples: a debug server records the raw microphone input from a phone or laptop on the local network, with the detector's output, and saves it on the machine running the server.

```sh
# once: a self-signed certificate (browsers only allow the microphone over https)
docker run --rm -v "$PWD/certs:/c" -w /c mcr.microsoft.com/playwright:v1.63.0-noble \
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -keyout key.pem -out cert.pem \
  -subj "/CN=BeepBeep debug" -addext "subjectAltName=IP:<your LAN address>"
docker compose run -d --name beepbeep-debug --service-ports -e BEEPBEEP_DEBUG=1 dev npx vite --host 0.0.0.0 --port 7373
```

Open `https://<your LAN address>:7373/#/setup`, choose Microphone and use the Record a sample panel. Takes land in `samples/` (not committed) as a WAV with the detector's events and what it decoded. A playback take keys a known text through the device speaker, at your pitch or a random one from 400 to 1000 Hz, and saves the exact keying with it. `src/lib/decoder/samples.test.ts` replays every take and fails if one reads worse than `samples/best.json`; a new take's first result becomes its entry (`BEST=1` rewrites them all).

Spoken answers default to built-in clips for every character and prosign, generated by `scripts/voice_clips.py` with Kokoro-82M (Apache-2.0), voice `am_michael`. Words fall back to the device voice.

Pushing to `main` runs the tests and deploys to GitHub Pages (`.github/workflows/pages.yml`, built inside a `node:24-slim` container).

## Layout

```
src/lib/morse     code table, timing, keying schedules, audio renderer
src/lib/dsp       FFT, filters, tone detector, synthetic room sounds
src/lib/decoder   decoder, whole-over search, stable live reading, pipeline
src/lib/audio     AudioContext engine, worklet, keyboard keyer, live decoding, speech
src/lib/train     courses, material, spaced repetition, scoring, fist analysis
src/lib/qso       QSO parser and bot stations
src/lib/radio     Radio: the multi-signal detector and its worklet, a decoder per signal, the screen's source, the transcript for Save, test bands and scorecards
src/lib/state     settings, IndexedDB store, router, signal state
src/ui            components
src/views         screens
src/styles        design tokens and base styles
```

## Notes

LICW is a trademark of the Long Island CW Club. BeepBeep is not affiliated with LICW and uses its own generated practice material.
