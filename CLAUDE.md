# Air Cello

A browser app that lets a seated player bow a virtual cello in front of a webcam. Four cello strings appear at a fixed place in front of the player. The app follows the player's right hand and draws a full-length bow line from it through a fixed contact point on the strings. The bow's angle decides which open string sounds.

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
- Bow line from the right hand through a contact point
- Four open strings chosen by bow angle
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
- Vitest for the pure math (angle, zones, scale, bow speed)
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
- Tracking positions are in image widths on both axes, so angles are not stretched by the shape of the image.
- Bow angle runs from the hand point to the contact point. 0 is level and points to the player's left. Raising the contact end makes it positive.
- Hand Landmarker's "Left" and "Right" mean the player's own hands only if the image is unmirrored. A mirrored image swaps them.

## Known problem: the bow angle looks smaller than it is

Neighboring strings are roughly 13 degrees of bow tilt apart on a real cello. The bow pivots around the strings, so from a level front camera much of that turns into depth. Rough estimates, assuming the strings lean about 60 degrees from the floor:

- Level camera: about 6 to 7 degrees between strings
- Low camera tilted up about 20 degrees: about 10 degrees

So:
- Never hardcode string angles. Always use the calibrated ones.
- The camera should sit near knee height or lower, tilted up, with the knees, shoulders and whole stick in view.

## How it works

Setup, once:
1. The user clicks the video once to set the contact point, where the bow crosses the strings. It is remembered after a reload.
2. Set the scale in px per mm. The tape used to give this, so **stage 2 needs a new way to measure it: decide with the user**. Until then, bow length is a rough slider.
3. Pose Landmarker finds shoulders and knees. Place the cello, let the user nudge it, lock it, then stop pose tracking.
4. The user holds the bow on A, D, G and C for about one second each. Store the median angle of each.

Every camera frame:
1. Find the hands with Hand Landmarker and pick the right one.
2. Hand point = average of the wrist and the four finger knuckles. Smooth it with a One Euro filter.
3. Compute the angle from the hand point through the contact point.
4. Pick the string from the angle.
5. Compute bow speed.
6. Draw, and update the sound.

### Tracking details
- Use `requestVideoFrameCallback`, with a fallback to `requestAnimationFrame`.
- Ask the camera for 60 fps ideal and 24 fps minimum. Some webcams otherwise choose an HD mode at 10 fps. Fall back if the camera refuses.
- Look for two hands, so the left one can be recognized and ignored. Label both on screen.
- If two hands are labeled right, use the one nearest the last position.
- If the hand is lost, hold the last position briefly (start: 150 ms), then mark the bow as lost and fade the sound.
- When the hand is very close to the contact point (start: 0.08 image widths), hold the last angle. Up close, a tiny movement swings the line a long way.
- Stage 1 also shows the angle of the knuckle line, pinky to index so it points the same way as the bow. It gets the same smoothing, so the user can compare which is steadier. Keep only the better one afterwards.

### Picking the string
- The cutoffs are the midpoints between neighboring calibrated angles.
- Add a dead zone: change strings only once the angle passes a cutoff by a margin (start: 15% of the gap between those two strings).
- If the four calibrated angles are not in order A, D, G, C (either direction), or two are too close to separate, say so on screen and ask for a new calibration.

### Placing the cello
- The bridge starts near the midpoint between the knees, slightly above it.
- The strings run up toward the player's left shoulder and pass to the left of the head.
- The lean shortens the visible length. Start with a simple length factor the user can adjust.
- Once locked, the cello never follows the body.

### Bow line and speed
- The line starts at the hand point and runs 715 mm (scaled) through the contact point.
- Speed is the hand's movement along the bow line, in mm/s. Movement across it does not count.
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

**1. Bow test.** Click-to-set contact point, right-hand tracking, live angle readout, four-string calibration, on-screen string name.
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

Tape tracking was tried first (branch `stage-1-bow-test`) and dropped: on the user's webcam the tapes got lost even during slow angle changes.

If hand tracking fails too, report the measured angle for each string and how much each one wobbles. Then try these in order, one at a time:
1. Lower the camera and tilt it up. Improve the lighting, since dim light means more motion blur.
2. Pick the string by hand height instead of bow angle.
3. Use the knuckle-line angle, if the comparison showed it is steadier.
4. Use a phone as the bow and read its motion sensors.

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
