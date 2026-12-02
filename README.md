# Sussmates

A webcam social-deduction party game for 3 to 8 mates (or solo practice), set in a smoky 1940s interrogation room. Everyone gets a secret case file and does the same gesture on camera at the same moment: raise a hand, hold up fingers, thumbs up or down, cover your left eye, your left ear or your mouth. One of you is **the Mole**, whose file is blank: no gesture, no question, so they have to watch everyone and fake it. Hold the pose, study the lineup and accuse the rat.

Play it at **https://workmateshq.github.io/sussmates/**, or jump into a shared room at **https://workmateshq.github.io/sussmates/mate**. It's built to run inside [Workmates](https://github.com/zakrowling/workmates) as an embedded game (`?group=<id>` puts everyone at a table in the same room).

## How to play

- **Players and the gallery**: the first 8 people in a room get a seat. Everyone after that (and anyone arriving mid-game) watches from the gallery.
- **Cameras on**: your camera is cut out of your background (the same MediaPipe selfie segmentation as Pickymates) and framed from the waist up, so raised hands and fingers stay in shot. No camera? You play as your avatar, which is very suspicious.
- **Practice (1 or 2 players)**: no Mole and no points. Your file shows the real prompt and what the Mole would have had; do the gesture on FREEZE, check your pose in the lineup (a 10-second hold the host can end early with **Done**), then see the verdict.
- **The case deck**: the host picks 5 to 8 cases, a prompt pack (*After-Hours Office Noir*, *Classic Alibis & Icebreakers*, *Hardboiled & Unhinged*, or all three) and the gestures (all six shuffled, never the same twice running, or just one).

### A case

1. **Briefing**: a 32-second how-to-play over the detective's voiceover ([`public/sound/intro-vo.mp3`](public/sound/intro-vo.mp3)), with each rule appearing as it's said (the host can skip it).
2. **Your case file (12 seconds)**: a typed sheet slides out of a manila folder with what to do on FREEZE.
   - **Detectives** get the real prompt, e.g. *Raise your hand if you've ever muted yourself just to laugh at someone.*
   - **The Mole** gets a blank file stamped THE MOLE: they don't know the gesture or the question, so they have to copy the others on FREEZE and keep a straight face. One Mole for up to 6 players, two for 7 or 8 (who know each other).
   - Press **Got it. Ready.** Once everyone has, the countdown starts.
3. **3, 2, 1, FREEZE!**: a big countdown on the host's clock, so it lands at the same instant everywhere. At FREEZE a flashbulb goes off, everyone's camera takes a sharper photo, and the cameras stop: from then on each mugshot is that player's FREEZE photo.
4. **Hold and interrogate (25 seconds)**: hold the pose under the interrogation lamp while everyone studies the lineup for late movers, wrong finger counts, mirrored left/right slip-ups and shifty eyes. Click a mugshot to stamp it **SUSPECT** (click again to take it back). Accusations show live on each tile. Once everyone's accused someone, it wraps up 3 seconds later.
5. **The verdict (20 seconds)**: the real case goes up, every mugshot is stamped **GUILTY**, **THE MOLE**, **FRAMED** or **CLEAN**. Players press **Continue** (the host moves everyone on at once).
6. **The crime board (5 seconds)**: a pop-up with the running totals and who scored what, before the next case.
7. After the last case: the **final verdict**, with the Chief Detective's podium plus **Most Wanted** (the most accused) and **Smoothest Mole** (the most escapes).

### Scoring

- **Detectives**: +100 for accusing a Mole, and +100 more each when every detective accused a Mole (a unanimous bust).
- **The Mole**: +200 for getting away (not among the most accused), and +100 for framing an innocent (one detective clearly took the most accusations).
- A Mole is busted when they're among the most accused (with two Moles, the top two), ties included.
- Everyone gets a turn as the Mole before anyone gets a second.

### The gestures

The gesture is in your case file. For the left eye and left ear, the hint while you hold reminds you: **your left is on the left of your own picture**, because your camera works like a mirror.

## How it works

There is no game server. Sussmates is peer-to-peer like the other …mates games, so it runs on GitHub Pages.

- **The host's browser runs the room** ([`public/js/engine.js`](public/js/engine.js), a `GameRoom`): a state machine through `intro` → `dossier` → `countdown` → `hold` → `reveal`, then the results. Every deadline is on the host's clock, and every client compensates for its offset from it (NTP-style pings in [`net.js`](public/js/net.js)), so the countdown and FREEZE line up across the room.
- **Inputs**: `ready`, `accuse {target}`, `next`, `skipIntro`, `rename`, and the pictures (`frame`, `snap`).
- **Secrets**: the prompts never go in the public phase updates. Each player gets their own `dossier` message (the Mole's has no prompt and no gesture), and the gesture and prompt are only broadcast at the verdict.
- **Pictures, not video**: each player sends a small cut-out frame (192×144 WebP) a few times a second, and the host relays them in batches as a `frames` event. At FREEZE each sends a sharper 360×270 photo (`snap`). Pictures never ride in the phase updates. This keeps it light enough for 8 players on one host. Live frames only run until FREEZE (your own tile is live and smooth); after that the lineup is everyone's FREEZE photo, the evidence that counts.
- **Reconnects and late joiners**: a returning player gets their dossier and the pictures so far; anyone new watches from the gallery. If the host leaves, another player takes over.
- **Black and white**: on by default (a high-contrast filter on every camera picture); the half-moon button switches to colour.
- **Voiceovers**: the briefing, plus a detective's line at every verdict: `busted-01..03` when the Mole's caught and `escaped-01..03` when they get away, each taking turns (the host picks, so the room hears the same one). None in practice.
- **Audio**: synthesised in the browser with the Web Audio API: the case file being typed as it comes out ([`typewriter.mp3`](public/sound/typewriter.mp3)), a vibraphone sting at the verdict ([`vibraphone-sting.mp3`](public/sound/vibraphone-sting.mp3)), countdown knocks, the flashbulb and shutter at FREEZE, rubber-stamp thuds, a siren for a bust and a sly bass slide for an escape. The golf clap at the end is a recording ([`public/sound/golf-clap.mp3`](public/sound/golf-clap.mp3)). One mute button.

### The case deck

[`public/js/cases.js`](public/js/cases.js) is plain JSON: `ACTIONS` (the six gestures: `raise_hand`, `count_fingers`, `thumbs_vote`, `cover_left_eye`, `cover_left_ear`, `cover_mouth`), `PACKS`, and `CASES[pack][action]`: a list of `{ prompt, decoy }`. (The decoys aren't used in play any more, since the Mole gets a blank file, but they're kept in the deck.) 109 cases (6 or 7 per pack per gesture). The tests check that every prompt is unique and every decoy differs from its prompt.

### Files

```
public/
  index.html        markup only
  404.html          GitHub Pages fallback: turns /sussmates/<room> links into ?room=<room>
  css/              base.css, lobby.css, case.css, overlays.css
  js/               config.js, cases.js, engine.js, net.js, camera.js, audio.js, client.js
  sound/            intro-vo, busted-01..03, escaped-01..03, vibraphone-sting, typewriter, golf-clap
test/               node --test suite for the engine and the deck
```

## Run locally

```
npm install
npm start
```

Open http://localhost:3000. Start on your own for solo practice, or open two more windows for a real game. An internet connection is needed for PeerJS and the camera models.

## Test

```
npm test
```

**Debug URL options** (the host's URL decides): `?debug&nointro`, `&hold=8` (seconds holding the pose), `&dossier=5`, `&min=1`.

## Deploy

Every push to `main` runs the tests and publishes `public/` to GitHub Pages ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)).

## Credits

- **Avatars**: [“Initial Face”](https://www.dicebear.com/styles/initial-face/) by [DiceBear](https://www.dicebear.com), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
- **Fonts**: [Oswald](https://fonts.google.com/specimen/Oswald), [Special Elite](https://fonts.google.com/specimen/Special+Elite) and [Courier Prime](https://fonts.google.com/specimen/Courier+Prime) from Google Fonts (SIL Open Font License / Apache).
- **Background removal**: [MediaPipe](https://developers.google.com/mediapipe) Selfie Segmenter and Face Detector.
- **Code**: built on the [Pickymates](https://github.com/workmateshq/pickymates) engine.
