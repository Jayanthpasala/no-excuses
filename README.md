# No Excuses

Everyone knows they should exercise. The hard part is the moment you decide not to.

No Excuses is an exercise coach for that moment. You tell it why you can't today, in Telugu, Hindi, English or eight other Indian languages. It argues back, offers something smaller, and then watches through your phone camera while you do it. It counts the full reps, and tells you to go lower on the half ones.

Built for the Sarvam Year-End Hackathon, 25 to 29 December 2026, in the "Hit the Gym" track.

![Six screens: today's plan, the camera coach, an argument in Telugu, the week plan, the food plate and the weekly report](docs/screens.png)

*Example data. In the camera screen, a drawn figure stands in for a person.*

The app is still changing every day. The [live link](https://no-excuses-green.vercel.app) shows an early version, with only the argument. To see what is described here, [run it on your computer](#set-it-up).

## What you can do with it

**Exercise with the camera.** Stand the phone against something and start. The coach counts out loud, corrects you during the rep, rests you, and moves on to the next exercise, so you never touch the screen. The camera can judge 27 exercises. For the rest, the coach counts along with you. The coach's voice during exercise is in Telugu, Hindi or English.

**Argue.** Press "I have an excuse" and speak. If you say you are tired, you might get told to do three chair squats. If you say something that sounds like an emergency, it stops joking and gives you 112.

**Say what you did.** "I drank two glasses of water and ate idli with sambar" is enough. It finds the habit or the food, writes it down, and lets you undo it.

**Plan your week.** Choose push, pull, legs, upper body, whole body or rest for each day. The exercises follow from that, your level, and what you have at home. There are 94 of them in the library, each with a moving figure and the muscles it works.

**Keep habits.** One missed day is forgiven. Two in a row end the streak.

**Fill your plate.** Take a photo or say what you ate, and a thali fills up. It shows what is missing, usually protein. Amounts are estimates.

**Understand a lab report.** Each result is shown against its normal range, with a short explanation you can listen to and questions to ask your doctor. It does not diagnose. The app has a made-up report to try it with.

**Hear your week.** What you did, which excuse you used most, and one change for next week.

## Where Sarvam is used

| Job | Sarvam product | Model |
|---|---|---|
| Hear speech in 11 languages, also mixed with English | Speech to text | `saaras:v4` |
| Decide if it was food, a habit, an excuse or an emergency | Prism | `sarvam-prism` |
| Pull out the details, argue, explain reports, tell the week | Sarvam 105B | `sarvam-105b-conversations` |
| Speak, both live and in the recorded coach lines | Text to speech | `bulbul:v4-flash` |
| Show English under what you said | Translate | `sarvam-translate:v1` |
| Read a lab report | Document AI | |
| Recognise food in a photo | Token Factory | `glm5.3-flash` |

The 11 languages are Telugu, Hindi, Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia and English.

## Where AI is not trusted

Some answers should not depend on a language model's mood, so plain code decides them:

- **Your form.** [MediaPipe Pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) finds your joints on the phone itself. Then `public/checker.js` measures the angles and decides what counts as a rep.
- **High or low in a lab report.** `api/report.js` compares the number with the range printed on the report. If it cannot read the range, it says so.
- **Protein and calories** of common foods, from a table in `api/_foods.js`.
- **The emergency message.** It is written in advance, word for word, in every language.

## Your data

There is no account. Habits, meals, health numbers and excuses stay in your browser.

The camera picture never leaves your device while you exercise. Your voice, food photos and lab reports go to Sarvam to be read, and we do not store them. Sarvam's Document AI can keep a file for up to 45 days, so the app says that and asks before it sends a report.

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

There are no packages to download. `npm install` only turns on a check that stops you from committing a private key.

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

They need no key and no camera. The form tests replay body points taken from videos of 3D figures. Real people have been tried only a little so far, mainly on squats.

### Host it yourself

It runs on [Vercel](https://vercel.com/) as it is. Add `SARVAM_API_KEY` as a sensitive environment variable in the project settings, then run `vercel --prod`. Pushing to GitHub does not publish anything, because `vercel.json` turns that off.

## Find your way in the code

It is plain JavaScript, HTML and CSS with no build step.

| Place | What is there |
|---|---|
| `api/` | Four small services that talk to Sarvam: `talk`, `photo`, `report`, `week` |
| `public/checker.js` | Counts reps and checks form |
| `public/coach.js` | Decides what the coach says, and when to stay quiet |
| `public/live.js` | The camera page that joins the two |
| `public/plan.js`, `habits.js`, `keep.js` | The week, the habits, and the notes on food and health |
| `public/voice/` | The coach's recorded lines |
| `public/design/` | Early page designs |
| `tests/` | Tests, and the body points they replay |
| `tools/` | Scripts that made the voices, icons and drawings |

## What was made before the hackathon

81 of the 94 exercise drawings, with their form tips, were made earlier by the same maker for another app called Truth. The other 13 were made during the hackathon with the same tools. The figures start from CC0 MakeHuman models. The rest of the app was built during the hackathon.

MediaPipe is used under Apache 2.0. The typeface is Anek Latin, under the SIL Open Font License.
