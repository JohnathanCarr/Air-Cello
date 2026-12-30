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
  tracking: {
    // Frames are shrunk to this width before looking for tape, in px. Sizes below are in these px.
    frameWidth: 480,
    // A click samples a square reaching this far from its center. 1 means 3 x 3 px.
    sampleRadiusPx: 1,
    // Smaller blobs are ignored as noise.
    minBlobPx: 10,
    // Blobs bigger than this get no extra credit, so a wall or shirt cannot win on size alone.
    fullCreditBlobPx: 150,
    // A blob this far from the last known position counts half as much as one right on it.
    nearDistancePx: 60,
    // Keep the last value this long after a tape disappears, then call it lost, in ms.
    holdMs: 150,
  },
  color: {
    // How far a pixel may be from the sampled color and still match.
    // Hue is in degrees (0 to 180 apart). Saturation and brightness run from 0 to 1.
    hueTolerance: 15,
    saturationTolerance: 0.3,
    valueTolerance: 0.35,
    // Below this saturation a sampled color is nearly gray and its hue means nothing, so hue is ignored.
    graySaturation: 0.2,
  },
  angleFilter: {
    // One Euro filter. Lower minCutoff (Hz) means less wobble when still, but more lag.
    minCutoff: 1.2,
    // Higher beta means less lag when the angle changes fast, but more wobble.
    beta: 0.05,
    // Smoothing of the speed estimate, in Hz.
    dCutoff: 1,
  },
  overlay: {
    // Marker and highlight colors, as red, green, blue.
    handRgb: [255, 0, 255],
    farRgb: [0, 255, 255],
    // How much the highlight view darkens pixels that match nothing, 0 to 255.
    dimAlpha: 150,
    // Sizes in px of the full camera image.
    lineWidth: 4,
    markerRadius: 26,
  },
} as const;
