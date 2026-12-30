# Changelog

What changed in each version of BeepBeep. The version shows at the top of the app. Tap it to open this page.

## 0.6.0 (30 December 2026)

A new look

- Drills now centre on a large display for what you hear, type or send, with the controls below. A thin bar slides along its top edge while Morse plays, always at the same pace, so it gives nothing away. On a computer, a drill's options and Start button sit together in one panel.
- Colours keep one consistent meaning across the app: blue for received Morse, amber for your sending and the main next button, green for right or on target, and red for a miss or off target.
- Live decoder, Send drill, Hear it, send it, QSOs and Setup show a moving tape of your dits and dahs as you key (drawn still if your device has reduced motion on, and hidden in LICW strict mode).
- Sending timing (gaps, dah length and dit length) is now plotted on gauges, with the accepted range shaded to match your Timing notes setting.
- On a phone held upright, the header and tab bar hide during a drill, Pocket round or QSO, leaving Back and Stop as the way out. Landscape phones hide the header too when no microphone meter or signal light is needed.
- On a computer with a mouse, the on-screen keyboard starts hidden and can be toggled with Show on-screen keyboard. Outside LICW strict mode, wide screens also show your answers so far beside Copy drill and Time to recognise.
- On phones and tablets, Large keys shows only the characters that can come up (laid out like a QWERTY keyboard once a lesson passes 6 characters), and All keys shows the full QWERTY keyboard. Past 24 characters there is only the full keyboard.
- Replaying an answer with a rhythm drawing underlines each dit and dah as it plays (outside LICW strict mode).
- On a computer, 6 keys type prosigns: + is AR, = is BT, * is SK, % is BK, ( is KN and & is AS. SK and BK had no shortcut before, and drills list whichever prosigns your lesson uses.
- Press ? while no drill is running (or open Keyboard shortcuts from the Guide) to see all shortcuts. Alt + R replays the sound while you type an answer.

Marking

- Longer answers now line up letter for letter against what was sent, with dashed boxes for missing characters and one sentence naming the first mistake.
- A progress bar at the top of a round marks which prompts were right and which were missed (in LICW strict mode it only counts them until the round ends).
- In Copy drill and Callsign and word sprint, a right answer moves on after about 1 second while a miss waits for Next. Turn off Go on after a right answer in Settings to press Next every time; LICW strict mode always moves on automatically.
- Every round in the drills, Pocket and Learn QSOs now ends the same way: your result, your most common mistake (in Copy drill, Callsign and word sprint and Pocket), and one main button for what to do next (Enter presses it), such as the next step in Today, the next lesson, practice for that mistake or another round. Other actions sit under More options. A practice round for a mistake starts at once, and its result leads back to the drill you came from.
- Round results in Copy drill, Callsign and word sprint, Sound surfing and Pocket let you review your answers and hear missed prompts again.
- Answers entered before the Morse finishes now wait until the last sound to be marked. Words and groups in Copy drill wait for Done so you can fix a typo.
- After a miss on words or groups in Copy drill, or in Callsign and word sprint, Hear it slower replays the prompt with wider gaps between characters.
- Send drill now leads with how many characters matched, adds Send it again and Play both (yours, then standard), draws the rhythm of the first word with a mistake outside strict mode, and summarises your session on Stop. Callsign and word sprint now has Replay and Finish now.
- Holding a key down now registers as one answer instead of answering the following prompts too.
- Fixed: a score just under the mark no longer rounds up to it. 89.7% is shown as 89.7%, not as the 90% that offers the next lesson.
- Fixed: with the Tab key, Enter and Space now press the on-screen key you are on. They used to send your answer.
- Fixed: slow or busy devices could pause several seconds before showing Right or Missed. Results now appear immediately and save in the background.
- Fixed: short phrases typed right in Copy drill were marked wrong because the space key did nothing.
- Fixed: Copy drill and Callsign and word sprint prompted you to type while the sound was still playing, and bumped the prompt counter early beside your result.
- Fixed: Hear it, send it cut you off after 8 seconds even mid-send. Once you start keying it now waits for a pause or Done; after a miss you can replay, try again or move on.

Practice

- Tell two apart is a new drill that plays 2 characters at random and replays both after a miss (outside strict mode). Today suggests it when you keep mixing up a pair.
- Today now has a Start button for the first step. A bar above each drill tracks your place, and finishing a step puts the button for the next step on the results screen. Longer sessions add rounds to steps where needed.
- New users see a short Start here note in Today with a button to hear their first character (on iPhone and iPad, Turn sound on plays that same character). New users default to Touch key on phones and Space on computers instead of the microphone; existing settings don't change.
- Outside LICW strict mode, the lesson panel plays and lights up each new character's rhythm and shows your progress through every character in the course.
- All lessons shows your 30-day copy accuracy for each lesson's new characters, lets you preview any lesson without switching to it, includes Find a character, and lists later LICW stages (BC3 to OverLearn).
- Copy drill, Callsign and word sprint, Time to recognise, Hear it, send it and Pocket now have Pause. Copy drill, Callsign and word sprint and Pocket also pause automatically if you switch apps or tabs, keeping what you had typed.
- Time to recognise adds Find the keys, an unscored warm-up with no sound or timer.
- Spot the new character offers a 5-sound unscored try the first time you open it, keeps its Tap pad visible while the example plays, and has a Stop button. Head copy also has a Stop button and shows the right answers after checking.
- Copy drill and Send drill now accept your own text, pasted or loaded from a .txt file. Send drill also adds a Characters option for single characters, and marks short wrong sends on touch and keyboard inputs instead of ignoring them.
- You can adjust speeds right on the start screen of Copy drill, Time to recognise, Sound surfing, Head copy, Callsign and word sprint, Pocket and Learn QSOs, as well as on the Practice lesson panel, with a Hear this speed preview.
- Finish now (or Esc) ends Copy drill, Callsign and word sprint or Pocket early and saves your score so far without counting towards the next lesson.
- Sound surfing shows the seconds remaining and tells you when to finish typing. Hear it, send it shows when to start sending and when your key is coming through, and Enter submits Done.
- With spoken answers turned off, LICW exercises and Today drop all mentions of a voice.
- Comfort session and Stretch session moved to All drills, which now shows when you last did each drill. Practice time is now measured per round from Start, not from opening the screen.
- Fixed: in Time to recognise, strict mode no longer changes your time mid-round while showing the old one, ( now counts as KN, and a new round no longer carries over answers from the round before.
- Fixed: Hear it, send it no longer counts microphone startup time against your 8 seconds.

Progress

- What to work on highlights your weakest characters, top mix-up pair and sending timing, each with a button to practise it.
- A new daily chart tracks your minutes of copying and sending against your target session length. In QSOs and Hear it, send it, sending time counts only from your first key press to your last.
- Other charts now plot one point per day. Copy drill speed tracks only ordinary full rounds, and Callsign and word sprint gets its own chart of daily top speeds.
- Accuracy by character uses a 5-step colour scale with a key; pressing any character shows your copy and send stats, plays its sound, and links to practice (including Send drill groups for sending).
- Recent sessions lists your last 15 sessions (showing 5 at first) with Practise again links.
- Jump links at the top reach each section, Save log (.csv) exports your QSO log, and phones show one chart at a time with stacked QSO log entries.

Pocket

- Pocket rounds now use the same display, keys and buttons as the drills. If you leave a round halfway, you can resume where you left off for up to 2 hours in the same tab.
- Fixed: in the LICW stages after BC2, Pocket no longer shows lesson arrows that changed your saved BC1 or BC2 lesson, or promises a next lesson.
- Listen only is a new round that plays characters and names them aloud (or on screen when spoken answers are off), with adjustable pause and duration plus Pause/Resume. In LICW strict mode it requires spoken answers.
- New characters now show their name (such as question mark) and play count, with a Skip to the questions button.
- Chunks is renamed to Short combinations. Custom set adds quick buttons for your lesson's characters, letters and numbers, and counts distinct characters and words before letting you start.

Radio

- A live band view shows a marker at each signal's pitch so you can tap a signal to follow it (nearby markers open a quick list to pick from).
- You can choose the text size (beside the signal's pitch on phones), and Follow automatically appears when you choose a signal manually.
- Unreadable characters now appear on screen as a dotted box so they aren't confused with O (copied and saved text still uses ○). The drills show the same box.
- Radio is less likely to open false signals from key clicks or harmonics of loud stations, and can replace a signal silent for over 10 seconds when 8 signals are already running.
- Leaving Radio while the browser is still asking for microphone permission now releases the mic cleanly, and unplugging the microphone shows a clear notice. Scrolling back to read keeps the box on the same signal.
- Fixed: on a long session, Clear now tells you when it will also delete signals that have dropped off the list, and the screen says that Save all signals includes them.
- Corrections to the 0.4.0 notes: Radio reads up to 8 signals at once (not unlimited), merges signals less than 25 Hz apart, and marks a signal quiet after 30 seconds (not 45).

Other screens

- QSOs now show the other station on the left and your transmissions on the right, newest first while running, with a keying tape and turn-ending bar outside strict mode. Results show the full contact even with Show transcript off, and your score now counts signal reports and contest serial numbers.
- Learn QSOs and the QSO simulator let you try contacts with practice details before you have a callsign, without changing Settings. After a Learn QSOs lesson, Try this in a QSO opens the matching simulator format.
- Paused LICW exercises can repeat the current line.
- Setup adds a live key test before calibration, a Hear V button, and tap-to-pin on the tone graph.
- Character reference can filter to your lesson or easily confused pairs, compare any 2 characters with Hear both, and play up to 60 characters of typed text.
- Settings adds a section index that stays in view, Hear these conditions to preview noise and fading, a steady option for the playback light, and a summary before an import replaces your data.
- The Guide now opens with 3 starting points, a plain glossary, and a troubleshooting section.
- On phones, the signal bar appears only on screens that use a key or microphone.
- Timed LICW exercises are now named by what they do, with LICW's name in brackets: Shrinking gaps (VET), Characters slow down (VST), and the same for their reverse versions.
- Fixed: Send drill, Live decoder and the QSOs said the microphone was listening for your key before it was turned on.
- Fixed: Tell two apart now takes the keyboard keys for prosigns, such as + for AR.
- Fixed: the flashing light and vibration gave away the answer while you were being asked to copy something. The light now stays steady and the phone doesn't vibrate until you replay the answer. In LICW strict mode this applies to everything you hear.
- Fixed: changing between the dark and light theme no longer makes the text on buttons vanish for a moment.
- Much of the app's text has been rewritten to read more naturally.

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
