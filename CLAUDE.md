# Air Cello

A browser app that lets a seated player bow a virtual cello in front of a webcam. Four cello strings appear at a fixed place in front of the player. The app follows the player's right hand and draws a full-length bow from it. Each string has its own calibrated hand path, and the path nearest the hand decides which open string sounds.

The user is a cellist. Trust their judgment on how the instrument should look, feel and sound, and ask them when playing technique matters.

## Working rules

- Build one stage at a time. Do not start the next stage until the user says the current one passed.
- You cannot see the webcam. After each change, tell the user exactly what to try and what to report back. Never claim that tracking works because the code runs.
- Read a file before editing it.
- Show code changes in chat as from/to.
- Keep PR descriptions and messages short. No emoji.
- Use one branch per stage. Ask before pushing or opening a PR.
- Put every threshold and tunable number in `src/config.ts` with a short comment.
- Numbers marked "start" below are first guesses. Tune them with the user.

## Version 1 scope

In:
- Cello strings locked in place, each its own color
- Bow drawn from the right hand, at a fixed tilt per string
- Four open strings chosen by the nearest calibrated hand path
- Volume from bow speed

Out (do not build or prepare for these unless asked):
- Left-hand notes, vibrato, two strings at once, bow pressure
- Accounts, backend, saved recordings, mobile layout

## Stack

- Vite, TypeScript, no UI framework
- Canvas 2D for drawing
- Web Audio for sound
- `@mediapipe/tasks-vision` Hand Landmarker for the bow hand, on every frame
- `@mediapipe/tasks-vision` Pose Landmarker, used only during cello placement
- Vitest for the pure math (paths, string picking, tilt, scale, bow speed)
- Everything runs in the browser. Video never leaves the device. The hand model (about 8 MB) is fetched from Google at startup, and MediaPipe sends Google usage and performance metrics, but no video.
- Chrome on macOS is the main target. The camera needs `localhost` or HTTPS.

## Measurements

| Item | Value |
|---|---|
| String length, bridge to nut | 690 mm |
| Outer strings apart, at the nut | 22 mm |
| Outer strings apart, at the bridge | 47 mm |
| Bow length | 715 mm |
| Open strings | A3 220.00 Hz, D3 146.83 Hz, G2 98.00 Hz, C2 65.41 Hz |

At true scale, neighboring strings are only about 4 px apart at the nut on a 720p feed. Keep the true length, but multiply the spacing by a `stringSpread` factor (start: 2.5).

## Coordinates

- Do all tracking math in unmirrored camera coordinates. Mirror only when drawing.
- In the mirrored view, the strings run **A, D, G, C from left to right**. C is on the player's right, the bow-arm side. Confirm this with the user on screen.
- Tracking positions are in image widths on both axes, so slopes are not stretched by the shape of the image.
- Bow tilt 0 is level and points to the player's left. Positive raises the far end.
- Hand Landmarker's "Left" and "Right" mean the player's own hands only if the image is unmirrored. A mirrored image swaps them.

## Known problem: the bow angle cannot be measured directly

Tried on the user's webcam and dropped. Do not bring these back without asking:
- Colored tape on a stick (branch `stage-1-bow-test`): the tapes got lost even during slow angle changes.
- Angle from the hand to a fixed contact point: on a level stroke it swung from -87 to -25 degrees as the hand passed above the point.
- Angle of the knuckle line: too noisy.

Hand position does track well. So:
- Pick the string from where the hand is, compared with calibrated paths. Never hardcode string positions.
- The drawn bow tilt is only for looks. It follows the picked string and never decides it.
- Hand paths come together near the strings, so the strings are hardest to tell apart when the hand is close to them.
- The camera must not move after calibration. It should sit near knee height or lower, tilted up, with the knees, shoulders and the bow hand's whole stroke in view.

## How it works

Setup, once:
1. The user plays one slow full stroke on A, D, G, then C. Fit a line to each stroke (hand height against horizontal position) and save it. One string can be redone.
2. Set the scale in px per mm. There is no measured object in view, so **stage 2 needs a new way to measure it: decide with the user**. Until then, bow length is a rough slider.
3. Pose Landmarker finds shoulders and knees. Place the cello, let the user nudge it, lock it, then stop pose tracking.

Every camera frame:
1. Find the hands with Hand Landmarker and follow the bow hand.
2. Hand point = average of the wrist and the four finger knuckles. Smooth it with a One Euro filter.
3. Pick the string whose path is nearest the hand.
4. Ease the drawn bow toward that string's tilt.
5. Compute bow speed.
6. Draw, and update the sound.

### Tracking details
- Use `requestVideoFrameCallback`, with a fallback to `requestAnimationFrame`.
- Ask the camera for 60 fps ideal and 24 fps minimum. Some webcams otherwise choose an HD mode at 10 fps. Fall back if the camera refuses.
- Look for two hands. Use the left/right label only to find the bow hand at first or after a real loss, because it sometimes flips.
- Once found, follow the nearest hand whatever its label. Ignore hands too far from the last position (start: 0.15 image widths).
- If the hand is lost, hold the last position briefly (start: 150 ms), then mark the bow as lost and fade the sound.

### Calibration
- It is timed, so the user does not have to click between strings (start: 4 s to get ready, 5 s to play). The countdown waits while the hand is out of view.
- If a stroke is too short or has too few frames, ask for the same string again.
- Warn if two paths are too close to tell apart over more than half the stroke, or if they are not in the order A, D, G, C (either direction).

### Picking the string
- Compare the hand's height with each path at the hand's horizontal position. The nearest path wins.
- Add a dead zone: change strings only once the hand passes the midpoint between two paths by a margin (start: 15% of the gap).
- Where the current and nearest paths are too close to separate (start: 0.012 image widths), or past the point where they cross, keep the current string.

### Placing the cello
- The bridge starts near the midpoint between the knees, slightly above it.
- The strings run up toward the player's left shoulder and pass to the left of the head.
- The lean shortens the visible length. Start with a simple length factor the user can adjust.
- Once locked, the cello never follows the body.

### Bow line and speed
- The bow starts at the hand point and runs 715 mm (scaled) toward the player's left.
- Its tilt is fixed per string: A, D, G, C spread evenly over 25 degrees (start). The user can flip the direction. It eases between tilts.
- Speed is the hand's movement along the current string's path, in mm/s. Movement across it does not count.
- Start: silent below 30 mm/s, full volume at 800 mm/s.
- Sound plays only while the bow line crosses the strings in the bowing area above the bridge.

### Sound
- Use recordings, not synthesis.
- Trim the silence, loop the steady middle of each note, and crossfade so the loop cannot be heard.
- Volume follows bow speed smoothly. A stopped bow means silence.
- Changing strings crossfades quickly. A new stroke after a pause starts from the beginning of the recording.
- Browsers need a click before audio can start.

## Stages and pass tests

**0. Setup.** Vite project, webcam on a canvas, mirrored view, fps counter.
Pass: smooth video on localhost.

**1. Bow test.** Right-hand tracking, four-string path calibration, string picking, bow drawn at the string's tilt, large on-screen string name.
Also build:
- A string call test: the app calls 40 random strings, gives two seconds each, and scores them.
- A replay mode that runs the tracker on a recorded video file, so tuning is repeatable.

Pass: 38 of 40 correct, including while bowing back and forth.

**2. Cello.** Scale, pose placement, nudge controls, lock, four colored strings with labels.
Pass: the user says it looks cello-sized, and it stays put when they move.

**3. Bow.** Full-length bow line. The active string lights up and vibrates while bowed.
Pass: it looks right on camera with the sound off.

**4. Sound.** Four looping open strings driven by bow speed.
Pass: a long note has no audible loop, and stopping the bow stops the sound.

**5. Finish.** Styling, a short start guide, a delay check, a GitHub Pages deploy (set Vite's `base`), a README.
Pass: someone else can open the link and play.

## If stage 1 fails

See "Known problem" for what was already tried. If hand paths fail too, report which strings get mixed up, and where in the stroke. Then try these in order, one at a time:
1. Lower the camera and tilt it up, so the paths spread further apart. Improve the lighting, since dim light means more motion blur.
2. Fit a curve instead of a line, if the strokes are clearly bent.
3. Use a phone as the bow and read its motion sensors.

Stages 2 to 5 stay mostly the same with any of these.

## Sources

Code we may copy, keeping the license notice in `THIRD_PARTY_NOTICES.md`:
- One Euro filter, MIT: https://github.com/pokejaysim/air-strings (`js/one-euro.js`)

Reference only. These have no license, so read for ideas and write our own code. Do not copy:
- Invisible Cello: https://github.com/yoda-3x3/invisible-cello (calibration steps, hand-height string picking)
- LivePlay: https://github.com/paras-gd/liveplay (`src/instruments/violin/bow.js` for speed to volume, `src/audio/sustain.js` for looping)

Docs:
- Hand Landmarker for web: https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker/web_js
- Pose Landmarker for web: https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js
- One Euro tuning: https://cristal.univ-lille.fr/~casiez/1euro

Sound: University of Iowa Musical Instrument Samples, free for any project. Credit them in the README.
- Page: https://theremin.music.uiowa.edu/MIS-Pitches-2012/MISCello2012.html
- Loud (ff) open strings: `Cello.arco.ff.sulA.A3`, `Cello.arco.ff.sulD.D3`, `Cello.arco.ff.sulG.G2`, `Cello.arco.ff.sulC.C2`
- Softer takes (pp, mf) are only in multi-note files at https://theremin.music.uiowa.edu/MIScello2012.html. Cut out the first note if a soft layer is needed.
- The files are AIFF. Convert to mono MP3 or WAV with ffmpeg, since Chrome may not decode AIFF.
- They were recorded in an echo-free room, so add a little reverb.
