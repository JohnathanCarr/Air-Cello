export const config = {
  camera: {
    // Resolution to ask for, in px. The camera may pick something else.
    width: 1280,
    height: 720,
    // Frame rate we would like.
    idealFps: 60,
    // Refuse slower modes, since some webcams choose HD at 10 fps. Dropped if the camera refuses.
    minFps: 24,
  },
  fps: {
    // The counter averages over this much time, in ms.
    windowMs: 1000,
    // How often the readout changes, in ms.
    refreshMs: 250,
  },
  hand: {
    // Which hand holds the bow, as the player's own left or right.
    side: "Right",
    // Google's hosted model, about 8 MB. The browser fetches it when the camera starts.
    modelUrl:
      "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    // How sure the model must be to find a hand, and to keep following it. 0 to 1.
    minDetection: 0.5,
    minPresence: 0.5,
    minTracking: 0.5,
    // Keep the last position this long after the hand disappears, then call it lost, in ms.
    holdMs: 150,
    // A hand this far from the last position, in image widths, is treated as a different hand.
    maxJump: 0.15,
  },
  // One Euro filter for the hand position, which is in image widths.
  pointFilter: {
    // Lower minCutoff (Hz) means less wobble when still, but more lag.
    minCutoff: 1.2,
    // Higher beta means less lag when the hand moves fast, but more wobble.
    beta: 8,
    // Smoothing of the speed estimate, in Hz.
    dCutoff: 1,
  },
  calibration: {
    // Time to get ready before each stroke, in ms. It waits while the hand is not visible.
    readyMs: 4000,
    // Time to play one slow full stroke, in ms.
    strokeMs: 5000,
    // A stroke must cover at least this much width, in image widths, or it is asked for again.
    minWidth: 0.1,
    // A stroke needs at least this many frames with the hand in view.
    minSamples: 20,
  },
  strings: {
    // Paths closer than this in height, in image widths, cannot be told apart there.
    minGap: 0.012,
    // Warn if two paths are too close over more than this share of the stroke, 0 to 1.
    maxCloseShare: 0.5,
    // How far past the midpoint the hand must go to change strings, as a share of the gap.
    deadZone: 0.15,
  },
  bow: {
    // Tilt between the A and C bows, in degrees. D and G are spread evenly between them.
    tiltSpread: 25,
    // Tilt halfway between the D and G bows, in degrees. 0 is level. Positive raises the far end.
    tiltCenter: 0,
    // How quickly the bow swings to a new string's tilt, in ms. About 95% done after 3 times this.
    tiltEaseMs: 80,
    // Bow line length until the user moves the slider, in image widths. Rough, until there is a real scale.
    startLength: 0.7,
    // Range and step of the slider.
    minLength: 0.2,
    maxLength: 1,
    lengthStep: 0.01,
  },
  overlay: {
    stringColors: { A: "#ff6b6b", D: "#ffd43b", G: "#51cf66", C: "#4dabf7" },
    // How strongly the calibrated paths show, 0 to 1.
    pathOpacity: 0.45,
    bowColor: "white",
    handColor: "#40ff80",
    otherHandColor: "#bbb",
    // Sizes in px of the full camera image.
    lineWidth: 4,
    markerRadius: 12,
    font: "600 28px system-ui, sans-serif",
  },
} as const;
