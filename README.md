# No Excuses

An exercise coach that talks to you in your own language. Built for the Sarvam Year-End Hackathon, track **Hit the Gym**, 25 to 29 December 2026.

## What works today

Tell it why you can't exercise. It hears you, teases the excuse, and offers something small, out loud, in 11 languages.

**Live coach** (`/live.html`, squat, push-up and knee push-up): the camera watches from the side, counts full reps and corrects you out loud in Telugu, Hindi or English. [MediaPipe Pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) (Apache 2.0, in `public/pose`) finds the body points on the device. `public/form.js` measures joint angles, counts and judges; no AI model decides your form. The picture never leaves the device. The spoken lines were recorded once with Bulbul (`tools/make-voices.mjs`), so they play instantly.

Tests: `node --test tests/form.test.mjs`. They replay body points taken from videos of 3D figures, not real people.

## How it uses Sarvam

| Step | Sarvam product |
|---|---|
| Hearing you | Saaras (`saaras:v4`) |
| Deciding what to say | Sarvam 105B (`sarvam-105b-conversations`) |
| Speaking | Bulbul (`bulbul:v4-flash`) |

## Run it yourself

You need Node 24 and a [Sarvam API key](https://indus.sarvam.ai/).

1. Copy `.env.example` to `.env` and put your key in it.
2. Run `npm install` once. It turns on the check that stops keys from being committed.
3. Run `npm run dev` and open http://localhost:3000.

The key is only used on the server, in `api/talk.js`. It is never sent to the browser.

## Exercise library

`/library.html` shows 94 exercises, each drawn move by move, as a man or a woman, from two sides. 81 of them, with their form tips, were made earlier by the same maker for the Truth app and are reused here. The other 13 (such as front raise, diamond push-up and dumbbell thruster) were made during the hackathon with the same figure tools. The figures are based on CC0 MakeHuman models. Everything else in this repo was built during the hackathon.

`tools/copy-moves.mjs` copied the first 81 in. `public/groups.js` sorts all of them by place, then body part. `public/drawing.js` unpacks and plays them.

Pick home or gym, open an exercise, and its form lines show the body and the angle of the joint that matters. The joints in `public/form` were read from the 3D figures behind the drawings, so they are exact; `public/formlines.js` draws them. The typeface is Anek Latin (SIL Open Font License, in `public/fonts`).
