<div align="center">

<img src="docs/images/banner.png" alt="忍術 Ninjutsu — cast jutsu with your real hands, right in the browser" width="100%" />

### Weave hand signs. Unleash jutsu. Right in your browser.

**English** · [Bahasa Indonesia](README.id.md)

<p>
<img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" />
<img alt="three.js" src="https://img.shields.io/badge/three.js-WebGL-000000?logo=threedotjs&logoColor=white" />
<img alt="MediaPipe" src="https://img.shields.io/badge/MediaPipe-hands%20%C2%B7%20body%20%C2%B7%20face-0097a7?logo=google&logoColor=white" />
<img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white" />
<img alt="Tests" src="https://img.shields.io/badge/tests-192%20unit%20%C2%B7%2082%20E2E-2ea44f" />
<img alt="Privacy" src="https://img.shields.io/badge/camera-never%20leaves%20your%20device-5cc8ff" />
<img alt="License" src="https://img.shields.io/badge/license-MIT-blue" />
</p>

<a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FSyamayDev%2Fninjutsu&project-name=ninjutsu&repository-name=ninjutsu"><img src="https://vercel.com/button" alt="Deploy with Vercel" /></a>

</div>

<br />

<p align="center">
  <img src="docs/images/demo-rasenshuriken.gif" width="720" alt="A Rasengan forms on an open right palm, grows four wind blades into a Rasenshuriken and is thrown at the camera" />
  <br />
  <sub>Rasengan → Rasenshuriken → throw. Recorded in the built-in simulation mode: a synthetic person and synthetic hand landmarks drive the real gesture engine, compositing and effects.</sub>
</p>

**忍術 Ninjutsu** turns your webcam into a ninja training ground. Hold up your hands, form the signs, and the jutsu
appears on top of the live video, tracking your hands in real time. It is an advanced remake of
[rasenshuriken.vercel.app](https://rasenshuriken.vercel.app/): every original feature is rebuilt, then extended to
**17 jutsu plus a clone combo**, two languages, a mastery scroll, a timed exam, photo and video capture, and a full
settings panel.

- **100 % on-device.** Hand, body and face tracking run in your browser with MediaPipe (WebAssembly + WebGL). No
  server, no account, no analytics. Nothing is recorded unless you press Photo or Record, and those files go straight
  to your own device.
- **No anime assets.** Every effect is procedural (shaders, particles, geometry) and every sound is synthesized live
  with the Web Audio API.
- **Bilingual.** Bahasa Indonesia and English, switchable at any time without a reload.

## Contents

- [The jutsu](#the-jutsu)
- [More demos](#more-demos)
- [Features](#features)
- [Screenshots](#screenshots)
- [Run it locally](#run-it-locally)
- [Deploy to Vercel](#deploy-to-vercel)
- [How it works](#how-it-works)
- [Quality and testing](#quality-and-testing)
- [Project structure](#project-structure)
- [Credits](#credits)

## The jutsu

Right and left always mean **your real hands**. With the mirror on (the default for front cameras), your right hand
appears on the right side of the screen, like looking in a mirror. The app tells your hands apart by where they are
relative to your face and body and follows each hand as it moves, so raise each hand on its own side.

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-rasenshuriken.jpg" alt="Rasenshuriken spinning on an open right palm" />
<b>1 · 風遁・螺旋手裏剣</b> <sub>Rasengan → Fūton: Rasenshuriken</sub><br />
Open your <b>right</b> palm toward the camera. A Rasengan gathers, then four wind blades unfold. Tilt your hand and
the shuriken tilts with it.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-throw.jpg" alt="Rasenshuriken flying toward the camera" />
<b>2 · 風遁・螺旋手裏剣</b> <sub>Rasenshuriken throw</sub><br />
Once it is fully formed, <b>push your palm quickly toward the camera</b> or <b>flick it fast</b>. It flies at the
screen and bursts into a dome of wind.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-chidori.jpg" alt="Chidori lightning crackling around a left hand" />
<b>3 · 千鳥</b> <sub>Chidori</sub><br />
Open your <b>left</b> palm. Branching lightning crackles around your hand with the sound of a thousand birds.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-eiso.jpg" alt="A lightning spear extending from a pointing finger" />
<b>4 · 千鳥鋭槍</b> <sub>Chidori Eisō</sub><br />
<b>Point</b> with your left index finger (other fingers curled). A jagged lightning spear grows along your finger.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-kageBunshin.jpg" alt="Two shadow clones appearing in smoke beside the user" />
<b>5 · 影分身の術</b> <sub>Kage Bunshin no Jutsu</sub><br />
<b>Cross seal</b>: index and middle finger up on both hands, crossed into a +. Two clones of you appear in smoke and
move a beat behind you.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-taju.jpg" alt="Multiple shadow clones in two rows" />
<b>6 · 多重影分身の術</b> <sub>Tajū Kage Bunshin no Jutsu</sub><br />
<b>Hold the cross seal for 2.5 s.</b> Clones keep arriving in waves (up to 8) in two rows and linger after you let
go.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-kawarimi.jpg" alt="A wooden log in place of the user" />
<b>7 · 変わり身の術</b> <sub>Kawarimi no Jutsu</sub><br />
Raise <b>two fingers on both hands and bring them together</b>, pointing up — side by side (Tiger 寅) or fingertips
touching (Ram 未). You swap with a wooden log and vanish for 5 s.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-odama.jpg" alt="A large Rasengan held between two palms" />
<b>8 · 大玉螺旋丸</b> <sub>Ōdama Rasengan</sub><br />
Raise both hands together with the palms <b>facing each other</b> (turned sideways, not toward the camera), as if
holding a ball. The ball follows the distance between your hands.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-katon.jpg" alt="A great fireball bursting toward the camera" />
<b>9 · 火遁・豪火球の術</b> <sub>Katon: Gōkakyū no Jutsu</sub><br />
Raise <b>two fingers of your right hand</b>, then <b>open your mouth</b>: a great fireball pours out of your mouth for
as long as it stays open.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-chakra.jpg" alt="A golden chakra aura along the user's silhouette" />
<b>10 · 九尾チャクラモード</b> <sub>Kyūbi Chakra Mode</sub><br />
Make <b>two fists close together</b> and hold for a moment. A golden aura flows along your silhouette and powers up
your hand jutsu for 15 s.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-sharingan.jpg" alt="Red Sharingan eyes with three tomoe" />
<b>11 · 写輪眼</b> <sub>Sharingan</sub><br />
<b>Close both eyes for a second, then open them</b>: your eyes turn into the Sharingan. Keep them closed 2 s or more
for the <b>Mangekyō Sharingan</b> (万華鏡写輪眼).
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-shinraTensei.jpg" alt="A shockwave ring sweeping across the room" />
<b>12 · 神羅天征</b> <sub>Shinra Tensei</sub><br />
Show <b>both open palms to the camera at shoulder level</b>, then <b>push them forward</b>. Your eyes turn into the
Rinnegan and a shockwave sweeps across the screen, bending everything it passes.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-kamui.jpg" alt="A dimensional vortex twisting the image at a fingertip" />
<b>13 · 神威</b> <sub>Kamui</sub><br />
<b>Point with your right index finger.</b> A dimensional vortex opens at your fingertip and swallows its surroundings
while you keep pointing.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-mangekyo.jpg" alt="Mangekyō Sharingan eyes" />
<b>11 · 万華鏡写輪眼</b> <sub>Mangekyō Sharingan</sub><br />
The Sharingan's second stage: eyes closed for 2 s or more before opening (or while the Sharingan is active).
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-amaterasu.jpg" alt="Black flames rising along the bottom of the screen" />
<b>14 · 天照</b> <sub>Amaterasu</sub><br />
With the <b>Mangekyō</b> on, <b>wink one eye</b> and hold it for a moment: black flames that cannot be put out erupt
along the bottom of the screen and climb its sides.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-susanoo.jpg" alt="A violet aura and a giant glowing ribcage around the user" />
<b>15 · 須佐能乎</b> <sub>Susanoo</sub><br />
With the <b>Mangekyō</b> on, make <b>two fists close together</b>: a violet flame aura and a giant ethereal ribcage
rise around you. One hand jutsu can run inside it.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-kirin.jpg" alt="A colossal lightning bolt striking from storm clouds" />
<b>16 · 麒麟</b> <sub>Kirin</sub><br />
Form <b>Chidori</b>, then <b>raise your left hand above your head</b> and hold it: storm clouds darken the scene and a
colossal bolt strikes down in front of you.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-hachimon.jpg" alt="A green aura and steam pouring off the user" />
<b>17 · 八門遁甲</b> <sub>Hachimon Tonkō</sub><br />
<b>Thumbs up</b> with either hand for half a second: the Eight Gates burst open — a green aura, reddened skin and
steam pouring off your body.
</td>
</tr>
<tr>
<td colspan="2" valign="top">
<img src="docs/images/jutsu-combo.jpg" alt="Two clones copying the user's Rasenshuriken" width="50%" align="right" />
<b>K · 影分身・連携</b> <sub>Clone combo</sub><br />
While your Tajū clones linger (12 s by default), cast any hand jutsu: Rasenshuriken, Chidori, Eisō or Ōdama.
Every clone copies it, a beat later, from its own position.
<br clear="right" />
</td>
</tr>
</table>

> [!TIP]
> **One jutsu at a time.** While a jutsu runs, other signs wait until it ends (Chakra Mode, Susanoo, the Eight
> Gates, lingering clones and the Sharingan let one hand jutsu join them). Light your hands evenly, keep both hands and
> your upper body in frame (about an arm's length from the camera), and hold each sign calmly for a beat — a sign that
> is held keeps its jutsu alive even if tracking wobbles. Katon, the Sharingan, Amaterasu and Susanoo need your face in
> view.

## More demos

<table>
<tr>
<td width="50%"><img src="docs/images/demo-clones.gif" alt="Multi shadow clones appearing in waves" /></td>
<td width="50%"><img src="docs/images/demo-katon.gif" alt="Great fireball jutsu" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/demo-kawarimi.gif" alt="Substitution jutsu with a falling log" /></td>
<td width="50%"><img src="docs/images/demo-chakra.gif" alt="Nine-Tails chakra mode aura" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/demo-shinra.gif" alt="Shinra Tensei shockwave" /></td>
<td width="50%"><img src="docs/images/demo-kamui.gif" alt="Kamui vortex at a fingertip" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/demo-kirin.gif" alt="Kirin lightning strike from storm clouds" /></td>
<td width="50%"><img src="docs/images/demo-susanoo.gif" alt="Susanoo ribcage and violet aura" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/demo-amaterasu.gif" alt="Amaterasu black flames" /></td>
<td width="50%"><img src="docs/images/demo-hachimon.gif" alt="Eight Gates aura and steam" /></td>
</tr>
<tr>
<td colspan="2" align="center"><img src="docs/images/demo-chidori.gif" width="50%" alt="Chidori Eisō lightning spear" /></td>
</tr>
</table>

## Features

| | |
|---|---|
| 📜 **Jutsu Scroll** | All 17 jutsu and the combo with kanji, romaji, name, gesture and an illustration. Cast a jutsu 3 times to master it; track your progress toward 17/17. |
| ⏱️ **Chūnin Exam** | Five random jutsu against the clock. Ranked S (< 25 s), A (< 40 s), B (< 60 s) or C, with your best time saved. |
| 🎓 **First-run tutorial** | Right palm → left palm → cross seal → open the Scroll. Each step advances the moment the jutsu fires. |
| 📸 **Photo & video** | One-tap PNG with a small 忍術 watermark, or record up to 30 s of video with sound. On phones, the share sheet opens. |
| 🌀 **Seal HUD** | Live pose chips for each hand, a progress ring between your hands while a seal charges, and ink-style jutsu titles. |
| ⚙️ **Settings** | Language, sound and volume, graphics quality (auto/low/medium/high), front/back camera, mirror, hand skeleton, HUD, titles, reduce flashes, vibration, gesture sensitivity, swap hands, Kawarimi and clone durations, reset. |
| ♿ **Accessible** | Full keyboard support with focus traps, 44 px touch targets, WCAG AA contrast (even over a bright camera image), `prefers-reduced-motion`, and photosensitivity limits: never more than 3 full-screen flashes per second, soft fades only with "Reduce flashes". |
| 🚀 **Adaptive quality** | Starts at Medium on desktop and Low on weaker phones, then adjusts to the frame rate (down after 3 s below 26 fps, up after 10 s above 55 fps). Segmentation automatically backs off on slow CPUs. |
| 🛡️ **Robust** | Clear, bilingual error screens with "Try again" for every camera failure (blocked, missing, busy, unsupported, not HTTPS), missing WebGL and failed model downloads. WebGL context loss recovers automatically; hidden tabs pause cleanly. |

## Screenshots

<table>
<tr>
<td width="62%" valign="top"><img src="docs/images/start-desktop.jpg" alt="Start screen on desktop" /></td>
<td width="19%" valign="top"><img src="docs/images/start-phone.jpg" alt="Start screen on a phone in Indonesian" /></td>
<td width="19%" valign="top"><img src="docs/images/stage-phone.jpg" alt="Ōdama Rasengan on a phone with the HUD and action bar" /></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/images/panel-scroll.jpg" alt="Jutsu Scroll panel with mastery progress" /></td>
<td width="50%"><img src="docs/images/exam-card.jpg" alt="Chūnin Exam card during a run" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/panel-settings.jpg" alt="Settings panel" /></td>
<td width="50%"><img src="docs/images/panel-help.jpg" alt="Help panel with gesture guide" /></td>
</tr>
</table>

## Run it locally

You need **Node.js 20 or newer**, a webcam, and a recent Chrome, Edge, Firefox or Safari.

```bash
git clone https://github.com/SyamayDev/ninjutsu.git
cd ninjutsu
npm install
npm run dev
```

Open **http://localhost:5173** and click **Enable camera & begin**. The MediaPipe models (~12 MB) are part of the
repository, so nothing is downloaded from third parties at runtime.

### On your phone

Browsers only allow the camera on HTTPS (or `localhost`), so the dev server switches to a self-signed certificate
when it is exposed to your network:

```bash
npm run dev -- --host
```

Open the `https://192.168.x.x:5173` address printed in the terminal on a phone connected to the same Wi‑Fi. The
browser will warn about the certificate: choose **Advanced → Proceed**. Prop the phone up so both hands are free.

### Simulation and debug mode

You do not need a camera (or a person) to see every jutsu:

| URL | What you get |
|---|---|
| `/?sim=1` | A synthetic room, body, hands and face (instead of the camera and the MediaPipe models) drive the real gesture engine and renderer. Keys **1–0** cast jutsu 1–10, **S** / **M** Sharingan / Mangekyō, **P** Shinra Tensei, **V** Kamui, **T** Amaterasu, **U** Susanoo, **I** Kirin, **G** Hachimon, **K** the combo. |
| `/?sim=1&debug=0` | The same, without the debug panel (clean screenshots). |
| `/?debug=1` (or tap the 忍 logo 5 times) | Skeleton overlay, pose and side labels, palm normals, finger bends, FPS, frame time, per-model inference time, every jutsu's state, and a **landmark recorder** that downloads JSON fixtures for regression tests. |

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Dev server (add `-- --host` for phones over HTTPS) |
| `npm run build` / `npm run preview` | Production build into `dist/` / serve it locally |
| `npm run check` | Typecheck + ESLint + Prettier (zero warnings) + unit tests + build |
| `npm test` | Unit tests (Vitest) |
| `npm run e2e` | End-to-end tests (Playwright + Chromium with a fake camera) |
| `npm run models` | Re-download the official MediaPipe models into `public/models/` (skips existing files) |
| `npm run assets:readme` | Regenerate the README images and GIFs from simulation mode |
| `npm run profile` | Per-tier performance profile (frame time, inference time, CPU throttling) |

## Deploy to Vercel

The repository is deploy-ready: `vercel.json` pins the build and adds long-term caching for the models, the WASM
runtime and hashed assets, plus a `Permissions-Policy` that allows the camera for this site only.

1. Push the repository to GitHub.
2. On [vercel.com](https://vercel.com/new), choose **Add New → Project** and import the repository.
3. Vercel detects the settings from `vercel.json`: **Framework** Vite, **Build command** `npm run build`, **Output
   directory** `dist`. No environment variables are needed.
4. Click **Deploy**. Vercel serves the site over HTTPS, so the camera works on phones right away.

Link previews (WhatsApp, X, Discord…) need an absolute image URL: the build reads Vercel's production domain
(`VERCEL_PROJECT_PRODUCTION_URL`) automatically. On another host, set `SITE_URL=https://your.domain` before `npm run build`.

Or click the **Deploy with Vercel** button at the top of this page.

## How it works

```mermaid
flowchart LR
    cam["📷 Camera<br/>getUserMedia"] --> hand["HandLandmarker<br/>2 × 21 landmarks · GPU"]
    cam --> seg["ImageSegmenter<br/>person mask · ~5–20 fps"]
    cam --> face["FaceLandmarker<br/>mouth · irises · blinks"]
    hand --> norm["Normalize<br/>cover-crop · mirror · side · One Euro"]
    norm --> ge["GestureEngine<br/>poses → seals → state machines → arbiter"]
    face --> ge
    ge --> fx["Jutsu effects<br/>three.js · pooled particles"]
    ge --> audio["Web Audio<br/>synthesized sound"]
    seg --> comp["Composite shader<br/>video · clones · background plate · aura · haze"]
    comp --> post["HDR bloom<br/>→ screen"]
    fx --> post
```

- **One coordinate system.** A single cover-crop + mirror mapping (`src/render/coords.ts`) is shared by the video
  shader, the masks, the landmarks and the face, so effects stay glued to your hands on any screen shape.
- **Gestures that do not flicker.** Finger bend angles come from 3D world landmarks (rotation-proof), poses need to
  stay stable for 120–180 ms before they count, seals need a hold time, and every jutsu runs an `idle → charging →
  active → releasing → cooldown` state machine with exit grace, so one bad frame never kills an effect. A pure
  arbiter decides priorities (Kawarimi > Katon > two-hand seals > one-hand jutsu) and keeps **one jutsu at a time**;
  a pose that is already held stays held with looser finger limits (per-finger hysteresis).
- **Seals that never mix up.** Ram and Tiger, for example, are told apart by fingertip contact, wrist distance and
  finger angle; a confusion-matrix test proves every seal triggers only itself.
- **Clones and substitution from the video.** A ring buffer of past frames and masks gives each clone its own delay;
  a background plate learned while you move fills the space where you were when you swap with the log.
- **Selective bloom.** Effects render in HDR; only values above 1.0 bloom, so the video itself never glows.

## Quality and testing

- **192 unit tests** (Vitest): hand identity (flickering and wrong labels, crossed hands, back camera), pose classification on thousands of synthetic hands (roll ±60°, yaw ±40°, noise), per-finger hysteresis,
  the seal confusion matrix and the Ram/Tiger boundary sweep, state machines and hysteresis, arbiter priorities,
  throw detection, handedness resolution, cover-crop mapping, the One Euro filter, i18n key parity, corrupted
  storage, mastery and exam logic, the recorder, photosensitivity limits, and the build-time social URLs.
- **82 end-to-end tests** (Playwright + Chromium: a fake camera with the real MediaPipe models, plus simulation mode
  for the jutsu): every jutsu reaches
  `active` and returns to `idle` with a screenshot (Katon checked to fire from the mouth), every settings option has a measurable effect, the exam, photo,
  recording and tutorial flows, phone (390×844) and desktop (1440×900) layouts, every error screen, WebGL context
  loss, 60 s without memory growth, and a 60 s stress run of all jutsu with a flat heap and constant three.js object
  counts. Any `console.error`, page error or failed request fails the test.
- **Real-camera checklist** for what automation cannot see (lighting, distance, real devices):
  [docs/QA.md](docs/QA.md).

## Project structure

```
src/
  app/        App shell, Engine (camera → vision → gestures → render loop), settings, storage, i18n wiring
  camera/     getUserMedia wrapper (switching, constraint fallback)
  vision/     Model loader with real progress, HandTracker, Segmenter, FaceTracker, One Euro filter
  input/      HandSource interface: MediaPipe source, synthetic source, normalizer, landmark recorder
  gestures/   Pose classifier, two-hand seals, state machines, arbiter, throw detection, GestureEngine
  jutsu/      One module per jutsu + registry (effects only, no gesture logic)
  fx/         Particles, lightning, smoke, log, Rasengan, procedural textures, screen flash/shake
  render/     Renderer, composite pass, frame history, background plate, person mask, quality tiers, shaders
  audio/      Web Audio engine (all sounds synthesized)
  ui/         Start screen, bars, HUD, sheets (help, settings, scroll, exam), tutorial, toasts, errors
  modes/      Mastery and Chūnin Exam logic
  capture/    Photo and video recording
  dev/        Synthetic hands/scene/scenarios and the debug panel
  i18n/       id.ts (source of truth) and en.ts
tests/        unit/, e2e/, fixtures/
scripts/      Model download, WASM copy, font subset, icons, README assets, profiling
public/       models/ (committed), icons, manifest, og-image
docs/         QA checklist and README images
```

## Credits

- Made by **Syahril Maimubdy** ([SyamayDev](https://github.com/SyamayDev)).
- Inspired by [rasenshuriken.vercel.app](https://rasenshuriken.vercel.app/).
- Hand, body and face tracking: [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe) (Apache-2.0). Rendering:
  [three.js](https://threejs.org/) (MIT). Fonts: [Noto Serif JP](https://fonts.google.com/noto/specimen/Noto+Serif+JP)
  and [Inter](https://rsms.me/inter/) (SIL Open Font License), bundled locally.

> [!NOTE]
> Non-commercial fan project. Naruto © Masashi Kishimoto / Shueisha. Not affiliated with or endorsed by the rights
> holders. The source code is released under the [MIT License](LICENSE); names and trademarks belong to their owners.
