# Nail photo booth — Townhouse, Powered by Fishbelly

The booth runs as **Townhouse** (the salon partner) with a small "Powered by Fishbelly" credit on the welcome and completion screens. The original FISHBELLY ★ NAIL CLUB look is still available as a second theme (Admin › Partner brand).

A touchscreen, landscape kiosk app for salons. A customer picks one or two hands and a pose, matches their hands to a dotted outline under an overhead camera, gets an automatic 3-second countdown, decorates the photo on a credit-card-sized collectible (54 × 85.6 mm), and prints it.

React 19 + TypeScript + Tailwind v4 (Vite), MediaPipe Hand Landmarker (`@mediapipe/tasks-vision`), Konva for the editor and the print render, plus a small dependency-free Node print service that talks to CUPS.

## Run it

```bash
pnpm install
pnpm booth:dev            # http://localhost:5173 (the dev server proxies /api to the print service)
```

Kiosk / production (one process serves the app and does the printing):

```bash
pnpm booth:build
pnpm booth:kiosk          # http://127.0.0.1:4545
```

Then open it full screen in a kiosk browser, for example:

```bash
chromium --kiosk --noerrdialogs --disable-pinch --overscroll-history-navigation=0 --autoplay-policy=no-user-gesture-required http://127.0.0.1:4545
```

Everything is bundled locally: the MediaPipe wasm (copied into `public/mediapipe` by `scripts/copy-mediapipe.mjs` before `dev`/`build`), the hand model (`public/models/hand_landmarker.task`), the fonts and the pose photos. After the first install it needs no network connection.

The camera needs a secure context: `localhost`/`127.0.0.1` works, and anything else needs HTTPS.

## Staff access

| What | How |
| --- | --- |
| Admin panel | Hold the top-left corner for 3 seconds (or press Ctrl+Shift+A), then enter the PIN |
| Default PIN | **2468**. Change it under *Sound, branding, PIN* |
| Retry a failed print | The customer sees *Retry print*; a team member PIN is required (configurable) |

Admin covers camera choice, resolution, rotation, mirroring and zoom/pan calibration (with a live overlay); detection sensitivity, forgiveness, hold, stability and cancel thresholds; per-pose show/hide, tolerances and replacement reference photos; overlay colours; countdown, retakes, studio time and idle timeouts; the printer (mode, printer, media, test print); card size, DPI, bleed, safe area and corners; frames and stickers (including uploads); sound; salon name; and session reset, error log and anonymous counts.

Settings are stored in the browser's `localStorage` on the kiosk.

## Printing

`Admin → Printer → Mode`:

- **Print service** (recommended for kiosks): the card is rendered to a PNG/JPEG at the configured DPI, including bleed, and POSTed to `/api/print`. The service runs `lp` with the card's media size and polls `lpstat` until CUPS reports the job completed. Only then does the customer see *You've been collected*. A job that fails, is cancelled, disappears or times out is reported as a failure, and the design is kept. The same card can't be submitted twice: a retry needs a higher attempt number, which only the authorised retry produces.
- **Browser print dialog**: uses the system print dialog with an `@page` rule sized to the card. The browser can't tell whether paper came out, so the customer is asked *Did your card come out?*
- **Download file**: exports the print file and asks the same question. This is a fallback for testing.

Set up the printer in CUPS first (`lpstat -p` should list it) and choose it in admin. Card printers often need their own driver and a custom media size. Use *Test print* in admin.

## Development mode

Open `http://localhost:5173/?dev=1`, or turn on *Development mode* in admin. A striped **DEVELOPMENT MODE · simulations** panel appears at the bottom right; it is never shown to customers unless dev mode is on. It offers:

- use an uploaded photo, or the selected pose's reference photo, as the camera
- force a pose match, show detected/reference landmarks, complete the countdown
- *Pose lab*: all 8 overlays on their reference photos, mirrored versions, and detection run on each reference or on an upload
- jump the studio timer to 35 s or 5 s left
- printer outcome: configured printer, simulated failure, or simulated success. A simulated success is labelled *DEV SIMULATION · nothing was printed* and is not counted as a print.
- export the card as PNG or JPEG

## Partner themes

Everything brand-specific lives in `src/brands/`: one folder per salon partner, listed in `src/brands/index.ts`. A theme (`BrandTheme` in `src/brands/types.ts`) sets:

- logo files and placeholder text;
- the attribution line;
- colours, fonts and button style (as CSS variables);
- calm or playful motion;
- all customer-facing copy;
- frames, stickers and swatches;
- pose-outline colours;
- the card ID prefix and the captured photo's aspect.

Screens, the card renderer and the print path only read the active theme. To add a salon, copy `src/brands/townhouse/`, change it, and add it to `BRANDS`. Staff choose the brand in Admin › Partner brand.

Townhouse (`src/brands/townhouse/`):

- **Theme values** come from `theme.json`, out of the Townhouse × Fishbelly asset kit. The kit's documents are in `docs/brands/townhouse/`.
- **12 frames** (`frames.ts`) are vector recreations of `docs/brands/townhouse/FRAME_OVERVIEW.jpg`, drawn on a 638 × 1011 grid and scaled to the card:
  - each has its own photo window (rectangle, oval or quatrefoil);
  - the Townhouse logo, date and card number sit on a locked layer above the customer's stickers and text.
- **49 approved PNG stickers** (`public/brands/townhouse/sticker-library/`, listed in `sticker-manifest.json` and the generated `stickers.ts`):
  - the supplied files, **byte for byte** (each copy is checked against the original's SHA-256; only the file name changes, to the sticker id). `scripts/import_stickers.py SOURCE_DIR` re-imports them; the brief's id / name / category list is at its top;
  - filters in the studio: All (default), Everyday (15), Decorate (16), Occasions (18);
  - drawn from the full-resolution PNG in the editor, thumbnails and print, with high-quality smoothing and no borders, shadows, masks or filters added;
  - sized by their **visible artwork**, not their PNG canvas: the import measures the box around pixels with alpha ≥ 16 (some files carry wide transparent margins). The whole PNG is still drawn, unclipped. On the card every sticker covers about the same area (~14 mm square), sparse shapes such as the chrome sparkle a little more, and the wordmark is capped at 26 mm wide. New stickers start at a photo corner, inside the card.
- **Photos are captured in portrait** (4:5).

**Missing approved assets** (also listed in Admin › Partner brand):

- The approved Townhouse logo is missing. The kit has no logo files, so a clearly labelled "LOGO PLACEHOLDER" is shown instead.
  - Real prints are **blocked** while the placeholder is in use. The customer sees a "We couldn't print your card" screen; staff see the reason.
  - Dev-mode simulations still work. Admin › Partner brand › "Print with placeholder logo" allows internal test prints.
  - To install the logo: put `logo-dark.svg` (for light backgrounds) and `logo-light.svg` (for dark backgrounds) in `public/brands/townhouse/`. In `src/brands/townhouse/theme.json`, set `logo.dark` / `logo.light` to `/brands/townhouse/logo-dark.svg` / `/brands/townhouse/logo-light.svg` and set `approvedAssetsMissing` to `false`.
- Licensed Townhouse fonts are missing; the kit's Georgia / Arial are used.
- The palette, frames, stickers and copy are all provisional until Townhouse approves them.
- No artwork was supplied for three stickers on the approved list: Tortoiseshell hair clip, White lily and Bridal bouquet. They are left out.

## Phones and tablets

The same app adapts to the screen it is opened on (`useViewport()` in `src/lib/hooks.ts`):

- **Kiosk / landscape screens** keep the original side-by-side layouts, unchanged.
- **Phones and tablets held upright** (any portrait window under 1000 px wide) get stacked layouts:
  the card or camera on top, the controls below, full-width buttons, and room for the notch and
  home indicator. In the studio, the card sits above the Frames / Stickers / Text tabs, the
  selected sticker's tools scroll in one row, and the card shrinks while the keyboard is open.
- **Phones held sideways** see a "Turn your phone upright" notice; the session carries on when
  they turn it back.
- On a phone the camera opens the **back camera** (when none is set in Admin), at up to 1920×1080.
- Printing, the logo guard, timers and the staff PIN work the same way on every screen.

Not yet tried on real phones: camera permission prompts and hand detection speed on iOS Safari
and Android Chrome. The browser checks used Chromium's phone emulation with a fake camera.

## How it works

| Path | What |
| --- | --- |
| `src/state/machine.ts` | The session state machine (a pure reducer): welcome → hands → pose → camera → review → studio → preview → printing → done. Retake limits, the deadline-based studio timer (going back never extends it), print states, and a reset that is refused while a print is active. |
| `src/poses/` | The 8 poses: reference photos, MediaPipe landmarks, dotted outlines (`poseData.ts`, generated) and per-pose tolerances. One-hand poses have mirrored versions. |
| `src/vision/` | Hand tracking (with padded re-detection for hands that fill the frame), pose matching and feedback messages, and the auto-capture controller (hold steady → countdown → cancel if hands move away → capture). |
| `src/studio/` | Card design model with undo/redo, frame and sticker drawing (the Fishbelly theme's 15 frames and vector stickers), and the Konva `CardStage` used for editing, previews and the print render. |
| `src/print/`, `print-service/` | Print client and the local print service. |
| `src/admin/` | Admin panel, dev panel, pose lab. |
| `scripts/detect_landmarks.py`, `scripts/segment_outlines.py` | Regenerate `src/poses/poseData.ts` from `public/poses/*.jpg` (Python, `mediapipe`, `opencv-python`). |

The preview, hand detection and captured photo all go through the same transform (`drawFrame`: rotation, mirror, zoom/pan, crop to the card's photo shape). The photo therefore matches the preview, and the overlay and UI are never part of it.

Photos stay in memory as object URLs, are released when the session resets, and the camera is stopped when the customer leaves the camera screen.

## What has been verified, and what has not

Verified here:

- `pnpm test`: unit tests for pose matching (every pose matches its own reference and none of the others, feedback directions, forgiveness, mirroring) and for the auto-capture and state-machine rules (countdown, cancel, glitch tolerance, slow detectors, retakes, timer, print authorisation, reset during printing).
- Headless Chromium with a fake camera fed by the reference photos, for one-hand and two-hand poses: hand detection → auto countdown → capture → review → studio (frames, stickers, 15-character text with the on-screen keyboard) → preview → simulated print failure → PIN-authorised retry → done. Also: timer warning and expiry lock, the browser-print confirmation path, export at 673 × 1046 px (54 × 85.6 mm + 1.5 mm bleed at 300 DPI), auto reset, and the admin panel.
- The print service serves the app and refuses to print without CUPS.

Not verified (no hardware here):

- A real overhead camera and real hands. The detection sensitivity, forgiveness and per-pose tolerances will need tuning on site, through admin.
- Detection speed on the kiosk's GPU. On the reference photos, *Cross My Heart* reliably finds only one of the two crossed hands; *Close Up* needs low sensitivity.
- A physical card printer through CUPS, and the browser print dialog on the kiosk OS.
- Touch hardware: multi-touch pinch/rotate on stickers was written for touch, but has only been driven with a mouse.
