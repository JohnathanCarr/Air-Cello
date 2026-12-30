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
};
