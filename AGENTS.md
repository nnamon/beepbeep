# Working on BeepBeep

Rules for anyone changing this repo, people and coding agents alike. Read the whole file before you start. If `docs/HANDOFF.md` exists, read it next: it lists unfinished work.

BeepBeep is a CW (Morse code) trainer that runs in the browser. Its users are mostly beginners. Many of them follow the LICW syllabus. Write and build for someone who started learning Morse a few weeks ago.

## Tooling

Everything runs in Docker. Never install or run node, npm, vite, vitest or Playwright on the host.

```sh
docker compose run --rm -T dev npm install
docker compose run --rm -T dev npm run check        # svelte-check: 0 errors, 0 warnings
docker compose run --rm -T dev npm run lint:css     # stylelint: count the ✖ lines; it must be 0
docker compose run --rm -T dev npm test             # vitest, including decoder accuracy
docker compose run --rm -T e2e npx playwright test --project=desktop   # or phone, pixel, small, mic, mic-pixel, mic-radio, mic-radio-pair
docker compose run --rm -T dev npm run bench        # decoder benchmarks, for decoder changes
```

The Playwright projects pick their specs by file name (`testMatch` in `playwright.config.ts`). When you add a spec, add it to the projects it should run in.

## Changes

- Every bug fix comes with a test that fails on the old code and passes on the new. Check that it fails first.
- Run all the checks above before you commit. Say what you ran and what you did not.
- Commit to `main` and push. No pull requests during the initial build.
- Every push that changes the app bumps the version in `package.json` (the last number for fixes, the middle one for a batch of changes or new features) and adds an entry at the top of `CHANGELOG.md`: what changed for the person using the app, in the plain style below. Tag the release `v<version>` and publish it on GitHub with the same notes. The app shows the changelog as Version history: tap the version number at the top of any screen, or open it from Settings. On a phone held upright the header, with the version number, is hidden while a drill, Pocket round or QSO runs.
- `samples/` holds the owner's own recordings. It is gitignored and must never be committed or pushed.
- Ship none of LICW's class texts. Exercises play material we generate or text the user loads. LICW is a trademark: ask them before naming a public feature after them.
- The decoder's job is to read beginner hand keying the way an experienced operator would. Never trade accuracy on beginner keying for accuracy on textbook timing without saying so.

## Writing for the screen

This covers every string a user can see or hear: labels, hints, notes, notices, errors, aria-labels, the README and the docs.

### Write plain, whole sentences

- Say what to do and what will happen. "Type what you hear. Replay it as often as you like; replays don't change your score."
- Use whole sentences with a subject and a verb. No clipped fragments such as "Changes each day." or "The same with words."
- Clear beats short. Two plain sentences are better than one clever one.
- Use the words a beginner would use. If you must use a ham or LICW term, say what it means the first time it appears on a screen: "SKCC (Straight Key Century Club) member number".
- Say what a setting does, not what it is. "Squelch: sounds quieter than this are ignored."
- Only say what the code actually does. If the code changes, change the text. A false claim is a bug.
- British spelling: practise (verb), practice (noun), recognise, colour.
- Numbers as digits. "wpm" in lower case. In sentences write "seconds"; "5 s" is fine in compact readouts.

### Never write these

- Em dashes (—). Use a full stop, colon, comma or brackets.
- Rhetorical questions.
- Slogans and taglines: "keying is the real thing", "Short, fast, and the same shape every time."
- "Not X but Y" and "not just X, Y".
- Meta-narration about the app or the text itself: "This screen shows…", "Here you'll find…".
- Justification tails that add nothing: "…so you can learn faster."
- Encouragement and coaching voice: "Great job!", "You're ready", "Take your time", "at your own pace", "Get it wrong as often as you like."
- Stock phrases: seamless, effortless, journey, unlock, elevate, dive in, let's, whether you're.
- Exclamation marks.
- Triplets used for rhythm.
- Internal words: item, card, slot, verdict, mark (for a dit or dah), "counted, not scored".
- Reminders of what LICW says not to do, or advice the user didn't ask for about following LICW. Users decide for themselves. LICW strict mode, which they turn on, is where LICW's method lives.
- Raw error text from the browser. Catch it and say what happened and what is left: "That export file is damaged. Nothing was changed."
- A dash (– or —) as an empty value. Screen readers read it as "en dash". Write "none" or "no data yet".

### Feedback notes keep their numbers

Notes about the user's sending carry the measurement and the target: "Word gaps short: 4.8 units, aim 7." That format is intended. Keep it. Write "units", not "u".

### Words we use

Use these terms and only these. If you need a new term, add it here first.

| Use | For | Not |
| --- | --- | --- |
| lesson | One step of a course. Koch: "Lesson 14". LICW carousel: named by its characters, "BC1 · REA". | level, group (for this meaning) |
| stage | A part of the LICW syllabus: BC1, BC2, BC3, INT 1 to 3, ADV 1 to 3, TTR+, OverLearn. | class (as a label), course |
| group | Random characters played together to copy: "groups of 5". | |
| exercise | An LICW exercise, played by the exercise player. | card, item |
| drill | One of BeepBeep's own practice screens: Copy drill, Send drill. | |
| round | One run of a drill, an exercise or a Pocket quiz, from Start to the results. | stage |
| prompt | One thing a drill plays for you to copy, or shows for you to send. In Pocket it is a question. | item, card |
| Pause, Resume | Stop the clock and the sound of a running drill, and carry on with the same prompt. | |
| Short combinations | Pocket's round of letters often sent together, such as CQ, DE and ING. | chunks |
| Find the keys | An unscored round in Time to recognise that shows a character for you to press on the keyboard. | |
| Save log | The button on Progress that saves the QSO log as a .csv file. | export (for the log) |
| callsign | One word. | call sign |
| QSO | A contact between two stations. Explain it the first time it appears on a screen. | |
| your turn | The part of a QSO you send. "over" only with an explanation. | over (alone) |
| region | State, province or country. Optional. Never "state" alone. | state |
| character speed, overall speed | How fast each character is sent, and the speed including the extra space between characters. Write "12 wpm characters, 8 wpm overall" in sentences, and "12 wpm, 8 overall" in a one-line subtitle. | effective speed, Farnsworth (without explanation), "12/8" |
| Microphone, Touch key, Straight key, Paddles A, Paddles B | The inputs. The last three are keyboard keys; say "on the keyboard" where it isn't obvious. | Keyboard iambic A |
| VBand USB adapter | A USB adapter that plugs a real straight key or paddles into a computer as keyboard keys: left Ctrl for a straight key or the dit paddle, right Ctrl for the dah paddle. Say "VBand USB adapter" the first time on a screen. | VBand interface, dongle |
| Spot the new character | BeepBeep's drill for picking out a new sound. | Familiarity (that is the LICW exercise) |
| Tell two apart | BeepBeep's drill that plays only two characters, the ones you mix up. | contrast, minimal pairs |
| Hear it, send it | BeepBeep's drill: copy something, then send it back. The LICW sending exercises open it under this name. | Sending practice |
| Speed Racing | The LICW exercises where a word plays at falling speeds. | Speed Racer |
| TTR | Time to recognise. Spell it out on first use on a screen. | |
| Sound surfing | BeepBeep's continuous-stream drill. | IFR (on screen) |
| Radio | BeepBeep's screen that writes down the Morse a ham radio receives. | Decoder (as its name) |
| signal | On Radio: the Morse heard at one pitch, decoded on its own. Two stations less than 25 Hz apart are one signal. | station (on Radio), channel, trace |
| follow | On Radio: show one signal's text in large type. BeepBeep follows the signal that is sending unless you choose one, and doesn't switch while you scroll back to read. | track, select, lock |
| Large keys, All keys | The two sets of answer keys on a phone: large keys for the characters that can come up, or the full keyboard in the QWERTY layout. Past 24 characters there is only the full keyboard. | |
| Listen only | The Pocket round that plays characters and names them, with nothing to press. | Passive mode |
| tape | The moving drawing of your own keying while you send. | scope, waterfall |
| Recent sessions | On Progress: the last 15 times you practised. | history, activity |
| Keyboard shortcuts | The list of keys that opens with ?. | hotkeys |
| quiet | On Radio: a signal not heard for 30 seconds. | idle, inactive, lost |
| strong, fair, weak | On Radio: how far a signal stands above the noise. Written "strength: fair". | SNR, loud, quiet (for this meaning) |

### Don't assume the USA

Users are worldwide; the owner is in Singapore (9V1NE). Placeholders, examples and generated material use callsigns, towns and regions from several countries. A city-state has no region, and that must look normal, not missing.

## Visual design

- Colours, type sizes and spacing come only from `src/styles/tokens.css`. stylelint rejects raw colour values elsewhere.
- Colours have one meaning each. `--signal` (amber): the user's own sending, and the one button to press next. `--rx` (blue): what the user receives. `--ok` (green): right or on target. `--fault` (red): a miss or off target. Never colour alone: a word, a shape or an underline says it too.
- At most one filled amber button on a screen. Stop is never filled.
- `--well` is the sunken surface for live displays: the tape, decoded text, the band. Never use it as the background of a button or a text box. Drills show what is heard, typed or sent in `Display`, figures in `Readout`, and sending measurements in `TimingGauge`.
- Never draw the rhythm of what is playing while the user is still copying it: it gives the answer away. Draw it after the answer.
- No gradients, emoji, glow, decorative shadows, confetti, badges, streak counters or other game decoration.
- No grids of feature cards and no dashboard tiles that only decorate. Lists, tables and plain headings.
- Both themes must work: look at dark and light before you call a screen done.
- Phones first: 360 px wide is the narrowest supported screen. Tap targets at least 44 px. The one exception is the QWERTY answer keyboard, where 10 keys share a row: those keys are at least 44 px tall and as wide as fits (about 32 px on the narrowest phone). Text boxes use `--size-field` (16 px on touch screens) so iOS doesn't zoom in.
- Nothing may sit under the tab bar, the on-screen keyboard or the home bar. Use the `--safe-top`, `--safe-bottom` and `--tabbar` tokens.
- Every state needs a way out. No screen may leave the user stuck or with no way back.
