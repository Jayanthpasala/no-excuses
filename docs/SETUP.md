# Set it up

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

For "Plan my next week", run `node tools/make-planner.mjs` once. It makes the planner agent in your Sarvam account and prints a `PLANNER_AGENT=` line for `.env`. Run it again after you change the agent's instructions.

Without a key the exercise coach, library, week plan and habits still work.

## Google login (optional)

Without this step the app on your own computer runs without a login. The hosted version refuses its paid parts.

1. Make a project in the [Firebase console](https://console.firebase.google.com/), add a web app to it, and switch on Google under Authentication.
2. Put the web app's values in `.env`: `FIREBASE_API_KEY`, `FIREBASE_PROJECT` and `FIREBASE_APP` (the app ID).
3. Create the database and its rules: `npx firebase-tools deploy --only firestore --project your-project`.
4. Under Authentication, Settings, Authorized domains, add the address where you host the app.

## Use it on your phone

A phone only opens the camera on a secure (https) page, so there is a separate command for it:

```
npm run phone
```

It prints a link. Open the whole link on a phone that is on the same Wi-Fi. The browser warns that the connection is not private, because your computer made the certificate itself. Continue past the warning. The link has a code in it, so people without the link cannot get in, and your key stays on the computer.

On this command and on localhost, the coach also saves your body points in a `recordings` folder next to the project. They are numbers, not pictures, and they let you replay a set that was counted wrong. The hosted version saves nothing.

Place the phone about knee high and stand 2 to 3 metres away, so it sees your whole body. Most exercises need a side view; the app tells you which.

## If something does not work

| What you see | What to do |
|---|---|
| "Open the full link again" on the phone | Use the complete link, including the part after `?code=`. It changes each time you start the command. |
| The phone cannot reach the page | Check both are on the same Wi-Fi, and allow Node.js in the computer's firewall. |
| The phone command stops with an openssl error | It needs `openssl`, which comes with Git on Windows and is already on most Macs and Linux computers. |
| The camera does not open | Open the page in Chrome or Safari itself, not inside another app. |
| "This computer is not on a Wi-Fi or home network" | Connect to Wi-Fi and start the command again. |
| Port 3000 is taken | Set another one, such as `PORT=3100 npm run dev`. In PowerShell: `$env:PORT=3100; npm run dev`. |

## Run the tests

```
npm test
```

They need no key and no camera. Run `npm install` once first. The form tests replay body points taken from videos of 3D figures. Real people have been tried only a little so far, mainly on squats.

## Host it yourself

It runs on [Vercel](https://vercel.com/) as it is. Add `SARVAM_API_KEY` as a sensitive environment variable in the project settings and the three `FIREBASE_` values, then set up the daily limit below, and run `vercel --prod`. Pushing to GitHub does not publish anything, because `vercel.json` turns that off.

**The daily limit.** A public link could spend all your Sarvam credits, so the web copy counts what it spends, in paise, in one place that every server shares. At ₹100 a day (`DAILY_RUPEES`) the parts that cost money stop until midnight in India; one person can use at most 30% of that. People without a login get at most 12% each and 40% together, counted under a code made from their internet address. Without it, those parts stay off on the web. To set it up, make a secret and its fingerprint:

```
node -e "const c=require('crypto'),k=c.randomBytes(32).toString('hex');console.log('METER_KEY='+k+'\nfingerprint '+c.createHash('sha256').update(k).digest('hex'))"
```

`METER_KEY` also hides the short notes a TV and a phone use to find each other (`/tv`).

Put `METER_KEY` in the Vercel settings as a sensitive variable, put the fingerprint into `firestore.rules` in place of ours, and run `firebase deploy --only firestore:rules`.
