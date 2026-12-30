import { describeCameraError, listCameras, openCamera, stopCamera } from "./camera";
import { colorDistance, isGray, rgbToHsv, sampleColor } from "./color";
import { config } from "./config";
import { pageToImage } from "./geometry";
import { drawBow, drawMatches, markerCss } from "./overlay";
import { loadSettings, saveSettings } from "./settings";
import { BowTracker, tapeNames, type TapeName } from "./tracker";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = element<HTMLCanvasElement>("view");
const startButton = element<HTMLButtonElement>("start");
const cameraPicker = element<HTMLLabelElement>("camera-picker");
const cameraSelect = element<HTMLSelectElement>("camera");
const stats = element<HTMLOutputElement>("stats");
const message = element<HTMLParagraphElement>("message");
const bowPanel = element("bow");
const angleOutput = element<HTMLOutputElement>("angle");
const trackingText = element<HTMLParagraphElement>("tracking");
const showMatches = element<HTMLInputElement>("show-matches");
const colorWarning = element<HTMLParagraphElement>("color-warning");
const prompt = element<HTMLParagraphElement>("prompt");
const swatches: Record<TapeName, HTMLElement> = {
  hand: element("hand-swatch"),
  far: element("far-swatch"),
};
const sampleButtons: Record<TapeName, HTMLButtonElement> = {
  hand: element("hand-sample"),
  far: element("far-sample"),
};
const ctx = canvas.getContext("2d")!;

// Never shown. Holds the shrunken, unmirrored frame that the tracker reads.
const frameCanvas = document.createElement("canvas");
const frameCtx = frameCanvas.getContext("2d", { willReadFrequently: true })!;

// Never shown. Holds the unmirrored camera image.
const video = document.createElement("video");
video.muted = true;
video.playsInline = true;

let stream: MediaStream | null = null;
// Goes up with each start, so a slow, outdated start can tell it was replaced.
let startCount = 0;
let frameTimes: number[] = [];

const tapeTitle: Record<TapeName, string> = { hand: "hand-end", far: "far-end" };
const settings = loadSettings();
const tracker = new BowTracker();
let lastFrame: ImageData | null = null;
// The tape the next click on the video samples.
let sampling: TapeName | null = null;

/** With `orAny`, falls back to any camera when that one is not available. */
async function start(deviceId?: string, orAny = false): Promise<void> {
  const thisStart = ++startCount;
  stop();
  startButton.hidden = true;
  message.textContent = "Starting camera...";

  try {
    const opened = await openCamera(deviceId, orAny);
    if (thisStart !== startCount) {
      stopCamera(opened);
      return;
    }
    stream = opened;
    const track = opened.getVideoTracks()[0];
    track.addEventListener("ended", () => {
      if (stream === opened) fail("The camera was disconnected.");
    });
    video.srcObject = opened;
    await video.play();
    if (thisStart !== startCount) return;

    message.textContent = "";
    stats.hidden = false;
    bowPanel.hidden = false;
    setSampling(nextUnsampled());
    await refreshCameraList();
  } catch (error) {
    if (thisStart === startCount) fail(describeCameraError(error));
  }
}

function stop(): void {
  if (stream) stopCamera(stream);
  stream = null;
  video.srcObject = null;
  frameTimes = [];
  stats.hidden = true;
  bowPanel.hidden = true;
  setSampling(null);
  lastFrame = null;
  tracker.reset();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function fail(text: string): void {
  stop();
  message.textContent = text;
  startButton.hidden = false;
}

async function refreshCameraList(): Promise<void> {
  const cameras = await listCameras();
  const activeId = stream?.getVideoTracks()[0].getSettings().deviceId;
  const selectedId = activeId ?? cameraSelect.value;
  cameraSelect.replaceChildren(
    ...cameras.map((camera, i) => new Option(camera.label || `Camera ${i + 1}`, camera.deviceId)),
  );
  if (cameras.some((camera) => camera.deviceId === selectedId)) cameraSelect.value = selectedId;
  cameraPicker.hidden = cameras.length === 0;
}

function onFrame(): void {
  if (!stream || video.videoWidth === 0) return;
  const now = performance.now();
  frameTimes.push(now);

  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  lastFrame = grabFrame();
  tracker.update(lastFrame, now);

  // Mirror the drawing only. The video itself stays unmirrored.
  ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
  ctx.drawImage(video, 0, 0);
  if (showMatches.checked) drawMatches(ctx, tracker.labels, lastFrame);
  drawBow(ctx, tracker, lastFrame);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  updateReadout();
}

function grabFrame(): ImageData {
  const width = config.tracking.frameWidth;
  const height = Math.round((width * video.videoHeight) / video.videoWidth);
  if (frameCanvas.width !== width || frameCanvas.height !== height) {
    frameCanvas.width = width;
    frameCanvas.height = height;
  }
  frameCtx.drawImage(video, 0, 0, width, height);
  return frameCtx.getImageData(0, 0, width, height);
}

function updateReadout(): void {
  angleOutput.textContent = tracker.angle === null ? "--" : `${tracker.angle.toFixed(1)}°`;
  const lost = tapeNames.filter((name) => settings.colors[name] && !tracker.position(name));
  trackingText.classList.toggle("lost", lost.length > 0);
  if (lost.length === 2) trackingText.textContent = "Both tapes lost";
  else if (lost.length === 1) trackingText.textContent = `Lost the ${tapeTitle[lost[0]]} tape`;
  else trackingText.textContent = nextUnsampled() ? "Waiting for tape colors" : "Tracking both tapes";
}

function nextUnsampled(): TapeName | null {
  return tapeNames.find((name) => !settings.colors[name]) ?? null;
}

function setSampling(name: TapeName | null): void {
  sampling = name;
  canvas.classList.toggle("sampling", name !== null);
  prompt.hidden = name === null;
  if (name) prompt.textContent = `Click the ${tapeTitle[name]} tape in the video`;
  showColors();
}

function showColors(): void {
  for (const name of tapeNames) {
    const color = settings.colors[name];
    swatches[name].style.background = color ? `rgb(${color.join(" ")})` : "";
    swatches[name].style.borderColor = markerCss(name);
    const cancels = sampling === name && color;
    sampleButtons[name].textContent = cancels ? "Cancel" : color ? "Redo" : "Sample";
  }
  colorWarning.textContent = describeColorProblem();
  colorWarning.hidden = colorWarning.textContent === "";
}

function describeColorProblem(): string {
  const hand = settings.colors.hand && rgbToHsv(...settings.colors.hand);
  const far = settings.colors.far && rgbToHsv(...settings.colors.far);
  if (hand && far && colorDistance(hand, far) <= 1) {
    return "The two colors are very similar, so the ends may get mixed up.";
  }
  if ((hand && isGray(hand)) || (far && isGray(far))) {
    return "A sampled color is nearly gray, so other things may match it. Try redoing it.";
  }
  return "";
}

function onVideoClick(event: MouseEvent): void {
  if (!sampling || !lastFrame) return;
  const page = { x: event.clientX, y: event.clientY };
  const spot = pageToImage(page, canvas.getBoundingClientRect(), canvas);
  if (!spot) return;
  const x = Math.floor(spot.x * lastFrame.width);
  const y = Math.floor(spot.y * lastFrame.height);
  const color = sampleColor(lastFrame, x, y, config.tracking.sampleRadiusPx);
  settings.colors[sampling] = color;
  saveSettings(settings);
  tracker.setColor(sampling, color, { x, y }, performance.now());
  setSampling(nextUnsampled());
}

/** Calls onFrame once per new camera frame. */
function watchFrames(): void {
  if ("requestVideoFrameCallback" in HTMLVideoElement.prototype) {
    const next = () => {
      video.requestVideoFrameCallback(next);
      onFrame();
    };
    video.requestVideoFrameCallback(next);
    return;
  }
  let lastCount = 0;
  const next = () => {
    requestAnimationFrame(next);
    const count = video.getVideoPlaybackQuality().totalVideoFrames;
    if (count === lastCount) return;
    lastCount = count;
    onFrame();
  };
  requestAnimationFrame(next);
}

function updateStats(): void {
  const oldest = performance.now() - config.fps.windowMs;
  frameTimes = frameTimes.filter((time) => time >= oldest);
  const count = frameTimes.length;
  const fps = count < 2 ? 0 : ((count - 1) * 1000) / (frameTimes[count - 1] - frameTimes[0]);
  stats.textContent = `${fps.toFixed(0)} fps, ${video.videoWidth} x ${video.videoHeight}`;
}

startButton.addEventListener("click", () => {
  if (cameraSelect.value) void start(cameraSelect.value);
  else void start(settings.cameraId, true);
});
cameraSelect.addEventListener("change", () => {
  settings.cameraId = cameraSelect.value;
  saveSettings(settings);
  void start(cameraSelect.value);
});
canvas.addEventListener("click", onVideoClick);
for (const name of tapeNames) {
  const color = settings.colors[name];
  if (color) tracker.setColor(name, color, null, 0);
  // Pressing Redo a second time cancels it.
  sampleButtons[name].addEventListener("click", () => {
    setSampling(sampling === name ? nextUnsampled() : name);
  });
}
navigator.mediaDevices?.addEventListener("devicechange", () => {
  // Before the first start, camera names are not available yet.
  if (!cameraPicker.hidden) void refreshCameraList();
});
setInterval(updateStats, config.fps.refreshMs);
watchFrames();
