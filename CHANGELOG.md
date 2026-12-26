# Changelog

What changed in each version of BeepBeep. The version shows at the top of the app, beside the build.

## 0.6.0 (26 December 2026)

Practice

- Today's session has a Start button. It opens the first step, a line above the drill says which step you are on, and when the step is done a button opens the next one.
- Practice shows the new characters of your lesson with their rhythm. Press one to hear it. In LICW strict mode the rhythm is not drawn.
- All lessons is a new screen with every lesson of your course, how well you have copied its new characters in the last 30 days, and a button to move to it.
- Tell two apart is a new drill. It plays one of two characters you mix up, 20 times, and you say which it was. After a wrong answer it plays both. When you often mix up two characters, Today's list offers it.
- The first time you open BeepBeep, Practice helps you choose a lesson and how you will send. You can dismiss it.
- Finish now ends a Copy drill or a Pocket round early and keeps your answers. A round ended early never moves you to another lesson.

Progress

- What to work on lists the characters you miss most, the ones you mix up and what to change in your timing, each with a button that opens a drill for it.
- A new chart shows the minutes you practised each day, copying and sending. The other charts have one point for each day, so they are easier to read.
- The table of characters uses 5 clearly different shades, with a key.

Radio

- A new station's text starts with its own first letter. Before, the key clicks of another station sending nearby could put a stray E in front of it.
- A loud station's harmonics (fainter copies at 2 or 3 times its pitch) no longer show as signals of their own.
- When 8 signals are listed and a new one starts, the one silent longest gives up its place, so a new station no longer waits.
- The microphone is let go if you leave while the browser is still asking for it, and BeepBeep says so when the microphone is unplugged.
- The large text stays on the same signal while you scroll back to read.
- Three things written here about 0.4.0 were wrong. Radio reads up to 8 signals at the same time, not every signal. Stations less than 25 Hz apart are read as one signal. A signal shows as quiet after 30 seconds, not 45.

Everywhere

- The main button on each screen is filled in, so it stands out. Screen titles are larger.
- On a phone, the bar that shows the microphone's level appears only on screens that listen, which leaves more room on the others.
- Settings starts with links to its sections.

## 0.5.0 (2 November 2026)

- A real key plugged into a VBand USB adapter now works as the straight key or the paddles. Choose Straight key or Paddles A or B in Setup. The adapter presses the Ctrl keys: left Ctrl works the straight key or the dit paddle, and right Ctrl works the dah paddle.
- The [ and ] keys now work the straight key too, as they already worked the paddles.
- The Ctrl keys key even while the cursor is in a text box, such as a QSO copy box, because they type nothing.
- A key held down when you switch to another window or tab is now let go, so its tone no longer keeps sounding.
- In Learn QSOs, the first press of any of these keys turns the sound on after a reload, as Space already did.

## 0.4.0 (13 October 2026)

- Radio reads every signal at the same time, each on its own. When two stations send at once, both are written down, and both sides of a QSO (a contact between two stations) show, each at its own pitch and speed. Before, Radio read one signal at a time.
- When BeepBeep finds a new signal, it reads the last 6 seconds of audio again, so the first characters are kept.
- A signal not heard for 45 seconds stays in the list as quiet, with its text, until you press Clear. If a signal comes back at nearly the same pitch, its text goes on there, on a new line. The 20 most recently heard of these are kept.
- On Radio the signal bar shows the sound level and lights while any signal is keyed. It shows no pitch, since there can be many.
- Radio was tested on 26 recordings made by BeepBeep's own tests: strong and weak signals, fading, static, a voice nearby, signals close together, QSOs, a busy band, hand keying, drift and chirp. It gets 0.8% of the characters wrong on them, and 2.0% and 0.9% with other random noise, static and fading. It has not been tested on recordings from a real radio yet.

## 0.3.0 (13 October 2026)

- A new tab, Radio. Leave BeepBeep listening to a radio and it writes down the Morse it hears. Connect the radio's audio to the microphone with a cable, or put the phone near the radio's speaker, and press Start. The signal that is sending shows in large text, and the other signals are listed by pitch; tap one to follow it instead. You can copy the text, or save every signal's text with times as a .txt file. The screen stays on while it listens.
- For now Radio reads one signal at a time. When two stations send at the same moment, only the stronger one is read, and the first second or so of a new station can be missed. Reading every signal at once comes next.

## 0.2.8 (13 October 2026)

- Pocket on the LICW track: a round that starts with a new character says its name, then plays it three times, as the LICW Familiarity exercise does. Before, it played the character 5 times without its name and asked you to tap each time, and nothing depended on the taps.
- The app no longer reminds you of LICW's rules or tells you to speed up or take a break. Four notes are removed: the one in Setup about not running the decoder during an LICW class, the one in Settings saying extra space between characters is temporary, the one on Practice asking you to raise the overall speed after 14 days of extra space, and "Take a break" after 30 minutes of practice. LICW strict mode, if you turn it on, still follows LICW's method.

## 0.2.7 (13 October 2026)

- The changes listed under 0.2.8. The 0.2.7 release on GitHub was made from the wrong commit, so they were released again as 0.2.8.

## 0.2.6 (13 October 2026)

- Tap the version number at the top of any screen to see the version history: what changed in each version, newest first. Back returns you to where you were. Settings links to it too.

## 0.2.5 (13 October 2026)

Fixes from an independent check of the drills and storage.

- Space on a Stop or Done button you reached with Tab presses the button. Before, it keyed a dit. After a mouse click, Space still keys as before.
- Pressing Start twice while the browser asks for the microphone opens one microphone stream, not two, and it is let go after you leave.
- The Live decoder saves your session when you leave by a link, not only when you press Stop.
- Imports are checked field by field. A file with damaged rows is refused or repaired instead of breaking Progress and Pocket, and those screens cope with a bad stored value.
- Esc stops a running LICW exercise, as it does in the other drills with a Stop button.
- In LICW strict mode with paddles saved, Setup and the signal bar show the straight key, which is what BC lessons use.
- Learn QSOs says when the microphone is blocked and offers the touch key.
- Settings keep to the allowed choices and slider ranges, so a hand-edited or old settings file can't stop the drills from playing.
- The space between words is never counted as a missed character.
- Learn QSOs no longer throws an error when the browser's storage is unavailable.

## 0.2.4 (13 October 2026)

- The decoder's second ear works as intended. When your tone has a harmonic (a buzzer or a square-wave oscillator) and talking covers the tone itself, BeepBeep listens to the harmonic instead. It was listening at the wrong pitch and could start false letters from the echo after each mark. On your own recordings three takes now read better (wrong letters 17% to 0%, 83% to 67%, 70% to 40%) and none read worse; stray letters in a quiet room are unchanged.

## 0.2.3 (12 October 2026)

- The decoder reads practice groups made from a lesson's few characters, such as KKKMM MKMK KKMM at Koch lesson 1, the way you sent them. Before, the reading at the end of your sending cut them into short words (K K K MM) or ran letters into digits. With textbook timing every test group now reads right (60 of 60, up from 23); from beginner hand keying, wrong letters fell from 56% to 35%.
- Still hard: groups made only of dahs (T, M, O) from beginner hand keying, where about half the letters still read wrong, and II, which still reads as H. Both are noted for later work.

## 0.2.2 (12 October 2026)

- The timing panel beside the Send drill and Live decoder puts each aim on its own line under its name ("Gap between words", then "aim 7 units"), so a narrow panel no longer breaks a label in two.
- The README's preview images show the app as it is now, with captions in plain words.

## 0.2.1 (12 October 2026)

A way to get the latest version on a phone, and fixes from a second, independent check of the layout and accessibility work.

- Settings, Version: **Reload the latest version** loads the app fresh from the internet, skipping the copy saved on your device. Use it when the app on your home screen seems out of date, since you can't force a refresh there. Your progress and settings are kept.
- Pocket: pressing Enter after a miss no longer counts the next question as a miss.
- Practice on a phone: tapping "guide" opens the Guide; it used to hit Dismiss.
- LICW exercises: the button that goes back one item is called Previous, so it isn't confused with Back, which leaves the exercise.
- Bigger tap targets: the header links on a phone on its side, the Today list, and the links in the Guide and Learn QSOs.
- Copy drill: a mix-up you made more than once shows once, with how many times ("E heard as Q (3 times)").
- Screen readers: the signal bar reads as one sentence, and the skip link points at the page's content.

## 0.2.0 (12 October 2026)

An independent audit of the whole app found about 80 problems, from lost progress to confusing wording. This version fixes almost all of them. The few left are listed in [docs/HANDOFF.md](docs/HANDOFF.md).

### Your progress

- Send drill and Live decoder sessions are saved again, so they show in Progress and tick Today.
- Importing a damaged file no longer wipes your progress, and a good file asks before it replaces anything.
- Delete progress says what it deletes, and keeps your saved texts and Pocket custom set. Reset settings asks first.

### Practice and Today

- Today ticks a step as soon as you come back from it, and starts a new list after midnight.
- "Work down the list from the top" replaces an order sentence that didn't match the list.
- Choosing Stage BC3 or later shows that stage and its speed. Your carousel lesson is kept for when you go back.
- Back from a drill returns to where you were on Practice.
- Koch lessons are called Lesson 1, Lesson 2 and so on.

### Drills

- Copy drill: extra typed characters count against you; a round is scored answer by answer; Next lesson really moves on; Replay after the answer doesn't take a second answer; a stray Enter doesn't submit an empty one.
- Quiz order with only 2 to 4 characters is no longer a fixed cycle, and weak characters come up more often.
- Sound stops when you leave or pause: Pocket, Spot the new character, TTR, Learn QSOs and spelled answers.
- Sound surfing scores only what had played when you stop.
- Head copy no longer counts one letter as a copy of a longer answer.
- Hear it, send it plays at the lesson's speed on the LICW track.
- Callsigns, words and phrases use only your lesson's characters, and drills say when the lesson can't make them yet.
- Enter and Space on a button or link you reached with Tab press that control instead of starting a drill.

### LICW strict mode

- It now does what it says: no rhythm bars, answers only at the end (including Pocket and TTR), and the straight key only in BC lessons.

### LICW exercises

- "Your text" shows the paste and file controls even before you have saved a text.
- A text deleted in one exercise no longer breaks another.
- Early BC1 lessons no longer play the same phrase or word over and over.
- Exercise descriptions match what plays (OverLearn sending, TTR+, Speed Racing speeds).
- An exercise you leave part-way, timed ones included, offers to carry on.

### Learn QSOs and the QSO simulator

- Your turn ends only when it really ends: not at HW?, 73 or a leading BK, and not at a region such as VA.
- Typing in a copy box no longer cuts the station off, and the station's last transmission is scored.
- The Learn QSOs checker gives one note per slip, names spacing slips as spacing, and accepts natural orders (QTH before name, 73 after SK) and AR in place of K.
- Stations outside the USA, regions instead of states, and a city-state like Singapore sent once, not repeated.
- A QSO you leave pauses and can carry on. QSOs count in Progress.
- Learn QSOs works on an iPhone after a reload: tap the key to start.

### The decoder

- One-letter words keep their spaces: V V V no longer reads as VVV.
- With no pitch pinned, it finds your keyed tone instead of locking onto room rumble.
- Fewer stray letters from talking near the microphone, and better copy under it.
- A pinned pitch slightly off your tone moves to the tone instead of going silent.
- EE sent slowly no longer reads as T T; holding the key down reads nothing instead of T.
- Keyboard and touch key timing stays right when the phone is busy.
- The microphone is released about 10 seconds after you leave the screens that use it.

### Phones and accessibility

- Words no longer break in the middle on phones.
- The Pocket answer stays in view after a miss on smaller iPhones.
- Phones on their side get a layout that fits, clear of the notch.
- Tap targets of at least 44 px, arrow keys in choice rows, a skip link, a window title and focus for each screen, and screen reader announcements for results and notices.

### Wording

- All the text in the app was rewritten in plain whole sentences, following the rules in [AGENTS.md](AGENTS.md): no fragments, jargon explained where you first meet it, one name for each thing, no dashes as empty values.
- Timing notes show only what was measured and say where a spacing slip happened.

### Updates

- After an update the app reloads into the new version at a safe moment, never in the middle of a drill or a QSO.

## 0.1.0 (11 October 2026)

The first version: the microphone decoder, the touch key and keyboard keys, Practice with the Koch and LICW tracks, the Copy, Send and other drills, Pocket rounds, the QSO simulator, Learn QSOs, the LICW exercises, Progress and Settings.
