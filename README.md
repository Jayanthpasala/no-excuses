# No Excuses

**An exercise coach that argues with your excuse, then watches you do it anyway.**

You say "I am tired" in Telugu, Hindi, English or eight other Indian languages. The coach talks back, offers something smaller, and counts you through your phone camera. Half reps do not count.

[![A coach who answers back: the 77 second film](docs/film.webp)](https://no-excuses-green.vercel.app/v/full-ce881bcdc9.mp4)

- **[Watch the film](https://no-excuses-green.vercel.app/v/full-ce881bcdc9.mp4)** (77 seconds), or **[in Telugu](https://no-excuses-green.vercel.app/v/telugu-e4783ed599.mp4)**, dubbed with the coach's own Sarvam voice
- **[Try it without a login](https://no-excuses-green.vercel.app/tour)**: an example week, the real coach
- **[Start your own](https://no-excuses-green.vercel.app)** with Google

Made for the Sarvam Year-End Hackathon, 25 to 29 December 2026, track "Hit the Gym".

## Try this in three minutes

1. On the [front page](https://no-excuses-green.vercel.app), tap an excuse. The coach answers. Switch it to Hindi or Telugu.
2. Tap "Count me" and do five squats in front of the camera. Do one only half way: it will not count.
3. [Look around without a login](https://no-excuses-green.vercel.app/tour), open Speak, and tap "Call the coach". Say why you cannot exercise today, and cut in while it talks. When you hang up, the exercise you agreed on is waiting.

## The problem

Most fitness apps start when you start. The hard part comes before that, when you decide not to. No Excuses is built for that minute: it answers in your own language, makes the task smaller, and has the camera ready before you change your mind.

![Eight screens: today's plan, the camera coach, an excuse in Telugu, notes made from one sentence, the week plan, food and protein, a lab report explained and the weekly report](docs/screens.webp)

*Example data. The person in the camera screen is from a stock video; the count is real. The lab report is made up.*

## What it does

- **Watches and counts.** 27 exercises judged by the camera, 94 in the library. It corrects you during the rep, out loud.
- **Goes on the TV.** Open `/tv` on a TV or laptop and scan the code. The phone is the camera, the big screen shows the count and a model that moves with you. Or follow along with no camera at all.
- **Argues.** Refuse, and it offers a different exercise, and fewer of them. If you are ill or hurt, it stops joking and never pushes.
- **Answers the phone.** A live two-minute call where either side can cut in.
- **Does it for you.** "I had two idlis, drank four glasses of water, and move leg day to Friday" becomes three notes, each with an undo.
- **Uses your voice, or your mother's.** Read a few lines and the coach speaks like that.
- **Joins it up.** The exercise agreed on the call opens in the camera coach. The camera's last correction is known on the next call. After a short night it offers half sets.
- **Goes outside.** Walks, runs and rides, measured on the phone.
- **Reads a lab report** against its normal ranges, and suggests what to ask your doctor.

[Everything it does, in full](docs/FEATURES.md)

## Where Sarvam is used

| Job | Sarvam product | Model |
|---|---|---|
| Hear speech in 11 languages, also mixed with English | Speech to text | `saaras:v4` |
| Sort one sentence into eleven kinds of things, from food to a new exercise day to an emergency | Prism | `sarvam-prism` |
| Pull out the details, answer back, explain reports, tell the week | Sarvam 105B | `sarvam-105b-conversations` |
| Speak, both live and in the recorded coach lines | Text to speech | `bulbul:v4-flash` |
| Read four weeks of counts and suggest next week, then correct itself when our rules refuse the plan | Cowork, through Managed Agents | `sarvam-105b` |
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
- **Next week's plan.** The planner agent only suggests. `api/plan.js` refuses a plan that touches a day that works, adds days, or gives a reason with a number the person never had. The agent gets one try to correct itself, and nothing changes until the person says so.
- **The emergency message.** It is written in advance, word for word, in every language.

## Your data

You can look around with an example week and no login. Your own notes need a Google login, and you have to be 18 or older. The services check Google's signature on the login each time (`api/_who.js`). Every sentence costs money at Sarvam, so all use is counted against one daily limit (`api/_meter.js`), and people without a login get a small part of it.

Your notes are kept in your browser and in a Firebase database in Mumbai, so they are there on your next phone. `firestore.rules` lets each person open only their own; the maker of the app, who runs the database, could technically see them. The app keeps working without a connection, and when two phones changed something at the same time, both changes are joined (`public/merge.js`). Logging out empties the phone. "Delete my account and data" removes everything.

The camera picture never leaves your device while you exercise. A connected big screen gets only the count, the coach's words and how far you are into each movement. Your voice, food photos and lab reports go to Sarvam to be read, and we do not store them. Live calls are the exception: Sarvam keeps their sound and words in our account, without your name, and the app says so before the first call. The weekly planner gets only counts and kinds of days, and its session at Sarvam is deleted once the plan arrives. Sarvam's Document AI can keep a file for up to 45 days, so the app says that and asks before it sends a report.

## Set it up

You need [Node.js 24](https://nodejs.org/) and a [Sarvam API key](https://indus.sarvam.ai/).

```
git clone https://github.com/Jayanthpasala/no-excuses.git
cd no-excuses
npm install
```

Put your key in a file named `.env`, as `SARVAM_API_KEY=your-key`, then run `npm run dev` and open http://localhost:3000.

[The full guide](docs/SETUP.md) covers using it on a phone, Google login, the daily limit, tests, and what to do when something does not work.

## Find your way in the code

It is plain JavaScript, HTML and CSS with no build step.

| Place | What is there |
|---|---|
| `api/` | Small services that talk to Sarvam (`talk`, `call`, `note`, `photo`, `report`, `week`, `plan`, `voice`), and `login`, which names the Firebase project |
| `public/checker.js` | Counts reps and checks form |
| `public/coach.js` | Decides what the coach says, and when to stay quiet |
| `public/live.js` | The camera page that joins the two |
| `public/tv.js`, `screen.js`, `solo.js` | The big screen, the device that is its camera, and following along without one. `api/tv.js` and `api/_rooms.js` bring the two together |
| `api/_agent.js`, `public/agent.js` | The coach that does everything: what was meant, what gets written, and undo |
| `public/plan.js`, `habits.js`, `keep.js` | The week, the habits, and the notes on food and health |
| `api/plan.js`, `public/planner.js` | The planner agent for next week, the rules it has to pass, and undo. `tools/make-planner.mjs` holds its instructions |
| `public/gate.js`, `api/_who.js` | Who gets in, and to which part |
| `public/tour.js` | The example week for people without a login |
| `public/cloud.js`, `merge.js` | Google login, and joining the notes of two phones |
| `firestore.rules` | Who may open what in the database |
| `public/voice/` | The coach's recorded lines |
| `public/design/` | Early page designs |
| `tests/` | Tests, and the body points they replay |
| `tools/` | Scripts that made the voices, icons and drawings |

## What was made before the hackathon

81 of the 94 exercise drawings, with their form tips, were made earlier by the same maker for another app called Truth. The other 13 were made during the hackathon with the same tools. The figures start from CC0 MakeHuman models. The rest of the app was built during the hackathon.

The demo film uses a person from a Mixkit stock video (free licence). MediaPipe is used under Apache 2.0. The typeface is Anek Latin, under the SIL Open Font License.
