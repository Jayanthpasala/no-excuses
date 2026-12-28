# No Excuses

Everyone knows they should exercise. The hard part is the moment you decide not to.

No Excuses is an exercise coach for that moment. You tell it why you can't today, in Telugu, Hindi, English or eight other Indian languages. It has a comeback, offers something smaller, and then watches through your phone camera while you do it. It counts the full reps, and tells you to go lower on the half ones.

Built for the Sarvam Year-End Hackathon, 25 to 29 December 2026, in the "Hit the Gym" track.

![Eight screens: today's plan, the camera coach, an excuse in Telugu, notes made from one sentence, the week plan, food and protein, a lab report explained and the weekly report](docs/screens.webp)

*Example data. The person in the camera screen is from a stock video; the count is real. The lab report is made up.*

The app is still changing every day. Try it at the [live link](https://no-excuses-green.vercel.app): log in with Google, on a phone if you can. To work on it, [run it on your computer](#set-it-up).

## What you can do with it

**Exercise with the camera.** Stand the phone against something and start. The coach counts out loud, corrects you during the rep, rests you, and moves on to the next exercise, so you never touch the screen. The camera can judge 27 exercises. For the rest, the coach counts along with you. The coach's voice during exercise is in Telugu, Hindi or English.

**Speak, and it is done.** One coach does everything by voice. Say "I drank four glasses of water, had two idlis with sambar and slept seven hours" and it writes down all three. Say "move leg day to Friday", "add ten pages of reading every night" or "change my walk to 45 minutes" and it changes your plan. Everything it did today is on one page, and each thing has its own undo.

**Call the coach.** Tap the button and it is a phone call: you talk, it answers in about half a second, and you can cut in while it speaks. It knows your day, argues with your excuse and hangs up when you say bye. Then the app writes down what you told it, with an undo for each line. A call lasts two minutes at most.

**Say it messily.** Tap "Write a note" and talk for up to 28 seconds. "Two idlis, no sorry, three" comes back as "3 idlis". You check the text, fix it if you like, and only then send it to the coach.

**Walk, run, cycle, or all three.** Say "start a walk for twenty minutes" and go. The phone measures distance, time and pace, and works out from your speed and step rhythm whether you are walking, running or cycling. If it guesses wrong, one tap corrects that part. The coach speaks at each kilometre in Telugu, Hindi or English. The drawing of your route stays on your phone; distance and time follow your login. Keep the page open: a web page gets no location while the phone is locked, so those stretches are shown as gaps and never guessed.

**Try an excuse.** Say you are tired and it teases you, then offers something small, like six wall push-ups. Refuse, and it offers a different exercise, never the same one twice in a row, and fewer of them. If you say you are ill or hurt, it stops joking and never pushes. If it sounds like an emergency, it gives you 112.

**Set your own week.** You pick the days and the time for each one; the app fills in nothing for you. Choose the training for a day (push, pull, legs, whole body and so on) or leave that to the coach. The exercises follow from that, your level, and what you have at home. There are 94 of them in the library, each with a moving figure and the muscles it works.

**Choose whose voice pushes you.** Read a few lines out loud for ten seconds, and the coach counts, corrects and answers in that voice, in Telugu, Hindi and English. It can be yours, or your mother's if she reads the lines herself: they contain her yes, and the server listens for it. The recording stays on the phone and can be deleted any time.

**Keep habits.** Each habit is a strip, and every tap paints a bit of it blue. The month below gets bluer the more you do. Give each habit your own time, or leave it open. One missed day is forgiven. Two in a row end the streak.

**Pack your tiffin.** Take a photo or say what you ate, and it goes into a steel tiffin carrier with a tier for each meal. A thali shows what is still missing, usually protein. Amounts are estimates.

**Understand a lab report.** Each result is shown against its normal range, with a short explanation you can listen to and questions to ask your doctor. It does not diagnose. The app has a made-up report to try it with.

**Hear your week.** What you did, which excuse you used most, and one change for next week.

**It all works together.** Hang up a call and the exercise you agreed on opens with the camera coach. The camera's last correction comes back before your next set, and the coach knows it on the next call. Note a banana and "Eat a fruit" is marked. Sleep under six hours and the app offers half sets. After every set, meal or habit, one button shows what comes next.

## Where Sarvam is used

| Job | Sarvam product | Model |
|---|---|---|
| Hear speech in 11 languages, also mixed with English | Speech to text | `saaras:v4` |
| Sort one sentence into eleven kinds of things, from food to a new exercise day to an emergency | Prism | `sarvam-prism` |
| Pull out the details, answer back, explain reports, tell the week | Sarvam 105B | `sarvam-105b-conversations` |
| Speak, both live and in the recorded coach lines | Text to speech | `bulbul:v4-flash` |
| Hold a live phone call with the coach, where either side can cut in | Voice Agents | |
| Coach you in a voice you recorded, with every line listened to and trimmed before it is used | Instant voice cloning, checked by speech to text | `saaras:v4` for the check |
| Turn a long spoken note into clean text you can check first, keeping only the corrected version | Dictate | `dictate-v1` |
| Show English under what you said | Translate | `sarvam-translate:v1` |
| Read a lab report | Document AI | |
| Recognise food in a photo | Token Factory | `glm5.3-flash` |

The 11 languages are Telugu, Hindi, Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia and English.

## Where AI is not trusted

Some answers should not depend on a language model's mood, so plain code decides them:

- **Your form.** [MediaPipe Pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) finds your joints on the phone itself. Then `public/checker.js` measures the angles and decides what counts as a rep.
- **High or low in a lab report.** `api/report.js` compares the number with the range printed on the report. If it cannot read the range, it says so.
- **Protein and calories** of common foods, from a table in `api/_foods.js`.
- **What gets written down.** The model only suggests. `api/_agent.js` drops impossible amounts, unknown habits and changes that change nothing, and `public/agent.js` writes the rest in a way that can always be undone. The coach is then told exactly what was written, so it cannot claim more.
- **The emergency message.** It is written in advance, word for word, in every language.

## Your data

You need a Google login to use the hosted app, because every sentence and photo costs money at Sarvam. You also have to be 18 or older and open the privacy page and the terms once. The Sarvam services check Google's signature on the login each time (`api/_who.js`); without a good one they refuse.

Your notes are kept in your browser and in a Firebase database in Mumbai, so they are there on your next phone. `firestore.rules` lets each person open only their own; the maker of the app, who runs the database, could technically see them. The app keeps working without a connection, and when two phones changed something at the same time, both changes are joined (`public/merge.js`). Logging out empties the phone. "Delete my account and data" removes everything.

The camera picture never leaves your device while you exercise. Your voice, food photos and lab reports go to Sarvam to be read, and we do not store them. Live calls are the exception: Sarvam keeps their sound and words in our account, without your name, and the app says so before the first call. Sarvam's Document AI can keep a file for up to 45 days, so the app says that and asks before it sends a report.

## Set it up

You need:

- [Node.js 24](https://nodejs.org/)
- [Git](https://git-scm.com/)
- a [Sarvam API key](https://indus.sarvam.ai/), for everything that listens, speaks or reads

Get the code. It is about 140 MB, mostly drawings and the body tracker.

```
git clone https://github.com/Jayanthpasala/no-excuses.git
cd no-excuses
npm install
```

`npm install` gets one small package, `pdf-lib`, which cuts long PDFs, and turns on a check that stops you from committing a private key.

Make a file named `.env` in the folder, with your key in it:

```
SARVAM_API_KEY=your-key
```

Start it:

```
npm run dev
```

Open http://localhost:3000 in Chrome or Edge, choose a language, and allow the microphone and camera when asked.

Without a key the exercise coach, library, week plan and habits still work.

### Google login (optional)

Without this step the app on your own computer runs without a login. The hosted version refuses its paid parts.

1. Make a project in the [Firebase console](https://console.firebase.google.com/), add a web app to it, and switch on Google under Authentication.
2. Put the web app's values in `.env`: `FIREBASE_API_KEY`, `FIREBASE_PROJECT` and `FIREBASE_APP` (the app ID).
3. Create the database and its rules: `npx firebase-tools deploy --only firestore --project your-project`.
4. Under Authentication, Settings, Authorized domains, add the address where you host the app.

### Use it on your phone

A phone only opens the camera on a secure (https) page, so there is a separate command for it:

```
npm run phone
```

It prints a link. Open the whole link on a phone that is on the same Wi-Fi. The browser warns that the connection is not private, because your computer made the certificate itself. Continue past the warning. The link has a code in it, so people without the link cannot get in, and your key stays on the computer.

On this command and on localhost, the coach also saves your body points in a `recordings` folder next to the project. They are numbers, not pictures, and they let you replay a set that was counted wrong. The hosted version saves nothing.

Place the phone about knee high and stand 2 to 3 metres away, so it sees your whole body. Most exercises need a side view; the app tells you which.

### If something does not work

| What you see | What to do |
|---|---|
| "Open the full link again" on the phone | Use the complete link, including the part after `?code=`. It changes each time you start the command. |
| The phone cannot reach the page | Check both are on the same Wi-Fi, and allow Node.js in the computer's firewall. |
| The phone command stops with an openssl error | It needs `openssl`, which comes with Git on Windows and is already on most Macs and Linux computers. |
| The camera does not open | Open the page in Chrome or Safari itself, not inside another app. |
| "This computer is not on a Wi-Fi or home network" | Connect to Wi-Fi and start the command again. |
| Port 3000 is taken | Set another one, such as `PORT=3100 npm run dev`. In PowerShell: `$env:PORT=3100; npm run dev`. |

### Run the tests

```
npm test
```

They need no key and no camera. Run `npm install` once first. The form tests replay body points taken from videos of 3D figures. Real people have been tried only a little so far, mainly on squats.

### Host it yourself

It runs on [Vercel](https://vercel.com/) as it is. Add `SARVAM_API_KEY` as a sensitive environment variable in the project settings and the three `FIREBASE_` values, then set up the daily limit below, and run `vercel --prod`. Pushing to GitHub does not publish anything, because `vercel.json` turns that off.

**The daily limit.** A public link could spend all your Sarvam credits, so the web copy counts what it spends, in paise, in one place that every server shares. At ₹100 a day (`DAILY_RUPEES`) the parts that cost money stop until midnight in India; one visitor can use at most 30% of that. Without it, those parts stay off on the web. To set it up, make a secret and its fingerprint:

```
node -e "const c=require('crypto'),k=c.randomBytes(32).toString('hex');console.log('METER_KEY='+k+'\nfingerprint '+c.createHash('sha256').update(k).digest('hex'))"
```

Put `METER_KEY` in the Vercel settings as a sensitive variable, put the fingerprint into `firestore.rules` in place of ours, and run `firebase deploy --only firestore:rules`.

## Find your way in the code

It is plain JavaScript, HTML and CSS with no build step.

| Place | What is there |
|---|---|
| `api/` | Four small services that talk to Sarvam (`talk`, `photo`, `report`, `week`), and `login`, which names the Firebase project |
| `public/checker.js` | Counts reps and checks form |
| `public/coach.js` | Decides what the coach says, and when to stay quiet |
| `public/live.js` | The camera page that joins the two |
| `api/_agent.js`, `public/agent.js` | The coach that does everything: what was meant, what gets written, and undo |
| `public/plan.js`, `habits.js`, `keep.js` | The week, the habits, and the notes on food and health |
| `public/gate.js`, `api/_who.js` | Only people who logged in get in |
| `public/cloud.js`, `merge.js` | Google login, and joining the notes of two phones |
| `firestore.rules` | Who may open what in the database |
| `public/voice/` | The coach's recorded lines |
| `public/design/` | Early page designs |
| `tests/` | Tests, and the body points they replay |
| `tools/` | Scripts that made the voices, icons and drawings |

## What was made before the hackathon

81 of the 94 exercise drawings, with their form tips, were made earlier by the same maker for another app called Truth. The other 13 were made during the hackathon with the same tools. The figures start from CC0 MakeHuman models. The rest of the app was built during the hackathon.

The demo film uses a person from a Mixkit stock video (free licence). MediaPipe is used under Apache 2.0. The typeface is Anek Latin, under the SIL Open Font License.
