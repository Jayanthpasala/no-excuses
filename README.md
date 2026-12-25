# No Excuses

An exercise coach that talks to you in your own language. Built for the Sarvam Year-End Hackathon, track **Hit the Gym**, 25 to 29 December 2026.

## What works today

Tell it why you can't exercise. It hears you, teases the excuse, and offers something small, out loud, in 11 languages.

## Coming next

The phone camera watches your squats and push-ups, counts them, and corrects your form by voice.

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

`/library.html` shows 81 exercises, each drawn move by move, as a man or a woman, from two sides. The drawings and form tips were made earlier by the same maker for the Truth app and are reused here. The figures are based on CC0 MakeHuman models. Everything else in this repo was built during the hackathon.

`tools/copy-moves.mjs` copied them in. `public/drawing.js` unpacks and plays them.
