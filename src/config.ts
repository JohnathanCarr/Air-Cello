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
  },
  // One Euro filter for the hand and knuckle positions. Positions are in image widths.
  pointFilter: {
    // Lower minCutoff (Hz) means less wobble when still, but more lag.
    minCutoff: 1.2,
    // Higher beta means less lag when the hand moves fast, but more wobble.
    beta: 8,
    // Smoothing of the speed estimate, in Hz.
    dCutoff: 1,
  },
  bow: {
    // Hold the last angle while the hand is closer than this to the contact point, in image widths.
    nearContact: 0.08,
    // Bow line length until the user moves the slider, in image widths. Rough, until there is a real scale.
    startLength: 0.7,
    // Range and step of the slider.
    minLength: 0.2,
    maxLength: 1,
    lengthStep: 0.01,
  },
  wobble: {
    // The wobble readout is the spread of the angle over this much time, in ms.
    windowMs: 2000,
  },
  overlay: {
    bowColor: "white",
    handColor: "#40ff80",
    knuckleColor: "#ffd040",
    contactColor: "#ff50a0",
    otherHandColor: "#999",
    // Sizes in px of the full camera image.
    lineWidth: 4,
    markerRadius: 12,
    font: "600 28px system-ui, sans-serif",
  },
} as const;
