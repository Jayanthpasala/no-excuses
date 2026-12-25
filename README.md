# No Excuses

An exercise coach that watches, counts, corrects you out loud, and does not accept excuses. In 11 Indian languages. Built for the Sarvam Year-End Hackathon, track **Hit the Gym**, 25 to 29 December 2026.

## What it does

- **Home** tells you the one thing to do now: today's exercise, a habit, food, or sleep.
- **Coach** (`/live.html`): put the phone up and exercise. It counts full reps only, says "lower" or "keep your back straight" while you move, and leads you through the whole day hands-free. 27 exercises are checked by the camera, the others are counted along. Voice in Telugu, Hindi and English.
- **Speak** (`/talk.html`): say what you did, what you ate, or why you cannot exercise. It writes the first two down and argues with the third.
- **Exercise**: your own week (push, pull, legs and more), with exercises that fit your place and what you have at home.
- **Library**: 94 exercises, each with a moving figure, how to do it and the muscles it works.
- **Habits**: a register with a pen. One missed day is forgiven, two in a row end the streak.
- **Food**: a thali that fills up as you eat, by voice or photo. Amounts are estimates.
- **Health**: a lab report explained in simple words, and heard in your language. It explains; it does not diagnose.
- **My report**: your week as a story, what stopped you, and one change for next week.

## How it uses Sarvam

| What | Sarvam product |
|---|---|
| Hears you in 11 languages | Saaras speech to text |
| Decides what you meant, and spots an emergency | Prism |
| Understands food and habits, argues, explains, tells your week | Sarvam 105B |
| Speaks | Sarvam's latest text-to-speech model |
| Shows an English line under your words | Sarvam Translate |
| Reads a lab report | Document AI |
| Reads a photo of a plate | An open vision model on Token Factory |

## What is not left to AI

- Form is judged by `public/checker.js`, which measures joint angles. [MediaPipe Pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) (Apache 2.0, in `public/pose`) finds the body points on the device. The picture never leaves it.
- Lab results are compared with the printed range by `api/report.js`. When the range is not clear, the app says so.
- Protein and calories of common foods come from a table of typical values in `api/_foods.js`.
- A possible emergency always gets the same fixed words and the number 112.

## Your data

Habits, food, numbers and excuses are kept on your device only. Speech, food photos and lab reports go to Sarvam to be read; we store none of them. Sarvam's Document AI keeps files for up to 45 days, and the app tells you this before it sends one.

## Run it yourself

You need Node 24 and a [Sarvam API key](https://indus.sarvam.ai/).

1. Copy `.env.example` to `.env` and put your key in it.
2. Run `npm install` once. It turns on the check that stops keys from being committed.
3. Run `npm run dev` and open http://localhost:3000.

The key is only used on the server, in `api/`. It is never sent to the browser.

## Exercise library

`/library.html` shows 94 exercises, each drawn move by move, as a man or a woman, from two sides. 81 of them, with their form tips, were made earlier by the same maker for the Truth app and are reused here. The other 13 (such as front raise, diamond push-up and dumbbell thruster) were made during the hackathon with the same figure tools. The figures are based on CC0 MakeHuman models. Everything else in this repo was built during the hackathon.

Tests: `node --test tests/*.mjs`. The form tests replay body points taken from videos of 3D figures, not real people.

`tools/copy-moves.mjs` copied the first 81 in. `public/groups.js` sorts all of them by place, then body part. `public/drawing.js` unpacks and plays them.

Pick home or gym, open an exercise, and its form lines show the body and the angle of the joint that matters. The joints in `public/form` were read from the 3D figures behind the drawings, so they are exact; `public/formlines.js` draws them. The typeface is Anek Latin (SIL Open Font License, in `public/fonts`).
