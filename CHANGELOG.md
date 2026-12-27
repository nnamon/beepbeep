# Changelog

What changed in each version of BeepBeep. The version shows at the top of the app. Tap it to open this page.

## 0.6.0 (26 December 2026)

A new look

- Drills have a large display that shows what you hear, type or send, with the buttons below it.
- Blue usually marks received Morse, amber marks your sending or the button to press next, green is right or on target, and red is a miss or off target.
- In Live decoder and Send drill, a moving tape draws each dit and dah as you key it. If your device is set to reduce motion, the tape stays still and is redrawn after each one. LICW strict mode doesn't show it.
- Your timing (gaps, dah length and dit length) now shows on scales. The shaded part is the range that gets no timing note, and it follows the Timing notes setting.
- On a phone held upright, the header and tabs move out of the way during a drill, a Pocket round or a QSO. They come back when it ends. On a phone held sideways, the header does too while you don't need the microphone or a signal light. Back or Stop leads out at any time.
- On a computer with a mouse, the on-screen keyboard is hidden by default. Show on-screen keyboard brings it back. On larger screens, outside LICW strict mode, a list beside the Copy drill shows your answers so far.
- On a phone or tablet, large answer keys show the characters for your practice. All keys shows the full keyboard in alphabetical order. Every key is at least 44 pixels wide and high.
- On a computer, a drill's choices and its Start button sit in one panel.
- Outside LICW strict mode, when you replay an answer whose rhythm is drawn on screen, a line under its dits and dahs follows the sound.
- The main button on each screen is bright amber with dark text in every theme. Sliders have a larger handle, and choices fill the width of a phone.
- When a lesson has more than 6 characters, the large answer keys are in alphabetical order.
- On a computer, 6 keys type the prosigns (letters sent as one character): + is AR, = is BT, * is SK, % is BK, ( is KN and & is AS. SK and BK had no key before. The screen lists the ones your lesson uses.
- Keyboard shortcuts lists the keys you can use. Alt + R replays the sound while you type an answer. Press ? while no drill is running, or open it from the Guide.

Marking

- When you review a longer answer, it lines up with what was sent, and gaps show where a character was missing. One sentence names the first mistake.
- The bar at the top of a round shows which questions were right and which were missed. In LICW strict mode it only counts them until the round ends.
- In Copy drill and Sprint, the next prompt plays about 1 second after a right answer. After a miss, the drill waits for Next. To press Next every time, turn off Go on after a right answer in Settings. In LICW strict mode the next one always follows, right or wrong.
- After a round of Copy drill, Sprint or Pocket, if you missed characters from your lesson, one sentence says what you got wrong most, with a button that practises it.
- After a round with misses, Copy drill, Sprint and Pocket can repeat only what you missed. Copy drill can also play a round of up to 5 characters you missed, or open Tell two apart with the pair you mixed up most.
- Review misses, after a round of Sound surfing, Callsign and word sprint or Pocket, shows each miss beside what was sent. You can hear each one again, and in Copy drill and Head copy too.
- An answer you type before the sound ends is now marked after the last sound, and until then the screen says that your answer is in. With words and groups, Copy drill waits for you to press Done, so you can correct a mistake.
- Send drill says how many characters matched before anything else. Send it again keeps the same text. Play both plays your sending, then the standard. Stop shows how many texts you sent, how many characters matched and your timing. Outside strict mode, it draws the rhythm of the first word with a mistake when BeepBeep read enough of your sending. Sprint has Replay and Finish now.
- After a miss in Copy drill (words and groups) or Sprint, Hear it slower plays it again with more space between the characters.
- A key you hold down now counts as one answer, not as an answer to the questions after it too.
- Fixed: on a busy or slow device, a drill could wait several seconds before it showed Right or Missed. The result now shows at once and is saved afterwards.
- Fixed: in Copy drill, a short phrase typed correctly was marked wrong, because the space key did nothing.
- Fixed: Copy drill and Sprint asked you to type while the sound was still playing, and showed the number of the next question beside your result.
- Fixed: Hear it, send it stopped listening after 8 seconds, even if you were still sending. Once you start sending, it now waits until you pause or press Done. Outside strict mode, if you send nothing for 8 seconds you see the answer. After a miss you can listen again, send it again or move on. In strict mode you see the results at the end.

Practice

- Callsign and word sprint lets you set the first speed on its own screen. It says at once when your lesson has too few characters for it.
- Fixed: in LICW strict mode, Time to recognise could change the time you had to answer in the middle of a round while the screen still showed the old one. A new time now starts with your next round.
- Fixed: Hear it, send it counted the time the microphone took to start as part of your 8 seconds.
- On a phone, All drills beside Today goes to the list of drills.
- Speeds for sending, for Hear it, send it and for the stations in a QSO now have the same minus and plus buttons as the other drills.
- Fixed: in Time to recognise, the ( key was marked wrong for KN. The answer time saved in Progress is now the one you had in that round, not the one for the next round.
- Fixed: a new round of Time to recognise changed your time after its first answer, because it still counted answers from the round before.
- Send drill has Characters: one character at a time. With a key, the touch key or the keyboard, a short wrong answer is now marked instead of being ignored.
- Sound surfing shows how many seconds are left, and tells you when to finish typing.
- Hear it, send it says when to start sending and shows when your key is heard. Enter presses Done.
- Today has a Start button that opens the first step. After a step, a button above the drill opens the next one. Reloading in the same tab keeps it there. A longer session length can add rounds to some steps. A round you stop early, play with your own text, or play with other characters than the step asks for doesn't tick a step. A round in another lesson of the same course still counts, except for a step about new characters.
- Outside LICW strict mode, the lesson panel shows the new characters with their rhythms, which light up as they play. In the lessons that add characters, it also shows every character in the course, with the ones introduced so far marked.
- All lessons lists every lesson in your course with how well you copied its new characters in the last 30 days. You can hear a lesson's characters without choosing it. On the LICW track it also lists the later stages, BC3 to OverLearn.
- Tell two apart is a new drill. Two characters play at random and you press the one you heard. Outside strict mode, both play again after a miss, and you can press either one to hear it. Today suggests it when you keep mixing up a pair.
- When you first open Practice, once sound is available, a short note in Today says how to begin and has a button that plays your first new character. On an iPhone or iPad, if you are new and on the first lesson, that character is also the sound that Turn sound on plays. New users now send with the touch key on a phone and the space bar on a computer, unless they choose the microphone. Your own setting doesn't change.
- Time to recognise and Hear it, send it have Pause. Time to recognise also has Find the keys, a try with no sound and no time limit. It isn't scored.
- Spot the new character starts with a try of 5 sounds the first time. That try isn't saved, and you can skip it.
- With spoken answers off, the LICW exercises and Today no longer mention a voice, in their names or in their notes.
- In All lessons, Find a character shows which lesson adds it.
- Copy drill and Send drill can use your own text, pasted or from a .txt file.
- Hear this speed plays a word at the speeds you chose, wherever a drill lets you change them.
- You can change your speeds where Copy drill, Time to recognise (TTR), Sound surfing and Head copy start, and on the lesson panel when the lesson doesn't set them.
- Spot the new character shows its Tap pad while the example plays and has a Stop button. Head copy has one too, and shows the right answers after you check yours.
- Finish now, or the Esc key, ends a Copy drill, Sprint or Pocket round early and records your result so far. A round ended early doesn't count towards the next lesson.
- Practice time now starts when a round starts, and each round has its own time. Before, time spent on a drill's settings counted, and a second round counted the first one again.
- The list of drills shows when you last did each one. Comfort session and Stretch session moved there from Today.

Progress

- What to work on lists your weakest characters, the pair you mix up most and your sending timing, each with a button that opens a drill.
- A new chart shows your minutes of practice each day. In a QSO and in Hear it, send it, sending time runs from your first key press to your last, so waiting doesn't count. The other charts now show one point per day.
- Accuracy by character uses 5 colours, from red to green, with a key. Press a character to see how you copy and send it, hear it, and practise it beside the one you mix it up with.
- Recent sessions lists your last 15 practice sessions, with accuracy and speed when available. Practise again opens the matching practice screen, with the lesson and speeds you have now. The 5 latest show at first.
- The copying chart now shows only ordinary Copy drill rounds: not your own text, Comfort or Stretch sessions, or rounds you stopped early. Sprint has its own chart, with your highest speed of each day.
- For a character you find hard to send, Practise sending opens Send drill with groups that include it.
- A dashed line on the chart of minutes marks the session length you chose in Settings.
- Links at the top go to each part of the page, and Save log keeps your QSO log as a .csv file.
- On a phone, the charts show one at a time, and each contact in the QSO log is a block of its own.

Pocket

- Listen only is a new round. Each character plays, then a voice names it, or its name shows if spoken answers are off. You don't need to answer. You can choose the pause before the name and how long it plays for. You can pause it. In LICW strict mode it needs spoken answers, and it stops and says so if the voice can't play.
- A new character shows its name (such as question mark) and how many times it has played, and you can skip to the questions.
- Chunks is now called Short combinations.
- You can change your speeds before a Pocket round.
- Custom set has buttons for your lesson's characters, letters and numbers. It counts different characters and words, and says when it needs more to start.

Radio

- A live picture of the band shows a marker at each signal's pitch. Press a marker to follow that signal. When markers are close together, a list lets you choose.
- You can choose the size of the text. On a phone, Text size is beside the signal's pitch.
- When you choose a signal yourself, Follow automatically appears beside its pitch. It goes back to the signal that is sending.
- A character Radio can't read is an empty dotted box. The circle used before looked like the letter O. Copied and saved text still has ○.
- Radio is less likely to start a new signal with a stray E or T from another station's key clicks, or to show a fainter copy of a loud station at 2 or 3 times its pitch.
- When Radio is reading 8 signals at once, a new signal can replace one that has been silent for more than 10 seconds.
- If you leave Radio while the browser is still asking for the microphone, the microphone is now let go. If the microphone is unplugged, Radio says so.
- The text box stays on the same signal while you scroll back to read.
- Corrections to the 0.4.0 notes: Radio reads up to 8 signals at the same time, not every signal. BeepBeep treats signals less than 25 Hz apart as one signal. A signal shows as quiet after 30 seconds, not 45.

Other screens

- In a QSO, the station's text is on the left and yours is on the right, with the newest at the top while the QSO is running. Outside strict mode, a tape draws your keying and a bar shows how long you can pause before your turn ends.
- At the end of a QSO you see the whole contact, even with Show transcript off. Your score now counts every part the station copied, including your signal report and, in a contest, your serial number.
- Learn QSOs and the QSO simulator can use practice details, so you can try them before you have a callsign. Your station settings stay the same.
- With no callsign saved, the QSO simulator starts with practice details. After a guided lesson, Try this in a QSO opens the simulator with the same kind of contact.
- You can change your speeds in Learn QSOs.
- An LICW exercise you have paused can repeat the line it stopped on.
- Setup lets you test your key before you calibrate and hear the V you need to send. Press the picture of the sound to pin a pitch.
- In the character reference, choose 2 characters and press Hear both to play them in order. It can show only your lesson's characters, or the ones that are easily confused. You can also type up to 60 characters. BeepBeep plays the ones it recognises.
- Settings has Hear these conditions, which plays a short call with the noise, fading and interference you chose. A list of its sections stays in view.
- The light that shows while Morse plays can now stay steady, so it doesn't give the rhythm away. If you had it on, it still flashes. If the light is on, it stays steady in strict mode. Your phone doesn't vibrate in strict mode.
- Before an import replaces your data, Settings says what is in the file and what is on this device, and offers to export what you have.
- The Guide starts with 3 things to do, explains the words you will meet first, and says what to do when something goes wrong.
- On phones, the signal bar shows only on screens that use an input.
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
