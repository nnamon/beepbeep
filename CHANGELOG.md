# Changelog

What changed in each version of BeepBeep. The version shows at the top of the app, beside the build.

## 0.6.0 (26 December 2026)

A new look

- Every screen has been laid out again. In a drill, one large display shows what you hear, type or send, with the buttons below it.
- Colours now mean the same thing everywhere. Blue is what you receive, amber is your sending and the button to press next, green is right or on target, and red is a miss or off target.
- In Live decoder and Send drill, a moving tape draws each dit and dah as you key it. LICW strict mode doesn't show it.
- Your timing (gaps, dah length, dit to inner gap) now shows on scales. The shaded part is the range that gets no timing note, and it follows the Timing notes setting.
- On a phone, a running drill, Pocket round or QSO gets the whole screen. The header and tab bar come back when it ends, and Back or Stop leads out at any time.
- On a computer, drills no longer draw a keyboard on the screen, because you type on your own. Show on-screen keyboard brings it back.

Marking

- Your answer and what was sent now line up letter by letter, in Copy drill, Send drill, Sprint, Hear it, send it and Pocket. A letter you left out shows as an empty box, and one sentence names the first mistake.
- The bar at the top of a round shows which prompts were right and which were missed. In LICW strict mode it only counts them until the round ends.
- After a Copy drill round you can practise only the characters you missed, or open Tell two apart with the pair you mixed up. Pocket offers the pair too.
- Send drill has Send it again, which keeps the same text. Sprint has Replay and Finish now.

Practice

- Today has a Start button that opens the first step. A line above each drill shows which step you are on and, when the step is done, opens the next one. The line is still there if you reload.
- The lesson panel shows the new characters with their rhythms, which light up as they play, and every character in the course, with the ones you know marked. LICW strict mode doesn't show rhythms.
- All lessons lists every lesson in your course with how well you copied its new characters in the last 30 days. On the LICW track it also lists the later stages, BC3 to OverLearn. Choose one to switch to it.
- Tell two apart is a new drill. Two characters play at random and you press the one you heard. If you miss, both play again, and you can press either one to hear it as often as you like. Choose any two characters of your lesson. Today suggests it when you keep mixing up a pair.
- If you haven't practised yet, a small Start here box says how to begin and plays a test sound. New users now send with the touch key on a phone and the space bar on a computer, unless they choose the microphone. Your own setting doesn't change.
- Copy drill and Send drill can use your own text, pasted or from a .txt file.
- You can change your speeds on the lesson panel. On the LICW track, one switch chooses between the LICW exercises and the list of all drills.
- Spot the new character shows its Tap pad from the start and has a Stop button. Head copy has one too.
- Head copy, Sound surfing and the LICW exercises show how much is left.
- Finish now ends a Copy drill or Pocket round early and saves your answers. A round ended early doesn't open the next lesson.
- The list of drills shows when you last did each one. Comfort session and Stretch session moved there from Today.

Progress

- What to work on lists your weakest characters, the pair you mix up most and your sending timing, each with a button that opens a drill.
- A new chart shows the minutes you spent copying and sending each day. The other charts now show one point per day.
- Accuracy by character uses 5 colours, from red to green, with a key.
- Your lesson, characters known, and comfort and stretch speeds are in a strip under What to work on.
- Press a character's tile to see how you copy and send it, hear it, and practise it beside the one you mix it up with. The weakest come first.
- On a phone, each contact in the QSO log is a block of its own, so nothing scrolls sideways.

Pocket

- Listen only is a new round. Each character plays, then a voice names it. There is nothing to press.
- A new character shows its name (such as question mark) and how many times it has played, and you can skip to the questions.
- Custom set has buttons for your lesson's characters, letters and numbers, and says when it needs more to start.

Radio

- A live picture of the band shows a marker at each signal's pitch. Press a marker to follow that signal.
- A new signal no longer starts with a stray E or T from a nearby station's key clicks.
- Fainter copies of a loud station at 2 or 3 times its pitch no longer show up as separate signals.
- When 8 signals are listed and a new one starts, it takes the place of the one that has been silent longest, if that one has been silent for more than 10 seconds.
- If you leave Radio while the browser is still asking for the microphone, the microphone is now let go. If the microphone is unplugged, Radio says so.
- The text box stays on the same signal while you scroll back to read.
- Corrections to the 0.4.0 notes: Radio reads up to 8 signals at the same time, not every signal. Stations less than 25 Hz apart are read as one signal. A signal shows as quiet after 30 seconds, not 45.

Other screens

- In a QSO, the station's text is on the left and yours is on the right, with the newest at the top. A tape draws your keying, and a bar shows how long you can pause before your turn ends.
- Learn QSOs has Use practice details, for trying the lessons before you have a callsign.
- The character reference can show only your lesson's characters, or the ones that are easily confused.
- Settings has Hear these conditions, which plays a short call with the noise, fading and interference you chose.
- The Guide has links to its sections at the top.
- Settings has a list of its sections that stays in view as you scroll.
- On phones, the signal bar shows only on screens that listen.
- Much of the app's text has been rewritten to be shorter and plainer.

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
