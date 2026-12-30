import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { bowTilt, easeToward } from "./bow";
import { Calibrator } from "./calibrator";
import { describeCameraError, listCameras, openCamera, stopCamera } from "./camera";
import { config } from "./config";
import { findHands, loadHandLandmarker } from "./hand-landmarker";
import { HandTracker, type Hand } from "./hand-tracker";
import { drawOverlay } from "./overlay";
import { loadSettings, saveSettings } from "./settings";
import { completePaths, findPathProblems, pickString, stringNames, type StringName } from "./strings";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = element<HTMLCanvasElement>("view");
const startButton = element<HTMLButtonElement>("start");
const cameraPicker = element<HTMLLabelElement>("camera-picker");
const cameraSelect = element<HTMLSelectElement>("camera");
const stats = element<HTMLOutputElement>("stats");
const message = element<HTMLParagraphElement>("message");
const bowPanel = element("bow");
const trackingText = element<HTMLParagraphElement>("tracking");
const calibrateButton = element<HTMLButtonElement>("calibrate");
const redoButtons = element("redo");
const pathWarning = element("path-warning");
const flipCheckbox = element<HTMLInputElement>("flip-tilt");
const lengthSlider = element<HTMLInputElement>("bow-length");
const stringText = element<HTMLOutputElement>("string");
const prompt = element<HTMLParagraphElement>("prompt");
const ctx = canvas.getContext("2d")!;

// Never shown. Holds the unmirrored camera image.
const video = document.createElement("video");
video.muted = true;
video.playsInline = true;

let stream: MediaStream | null = null;
// Goes up with each start, so a slow, outdated start can tell it was replaced.
let startCount = 0;
let frameTimes: number[] = [];

const settings = loadSettings();
const tracker = new HandTracker();
const calibrator = new Calibrator((name, path) => {
  settings.paths[name] = path;
  saveSettings(settings);
  currentString = null;
  showCalibration();
});
let currentString: StringName | null = null;
// The tilt the bow is drawn at now. It trails behind the current string's tilt. Null when not drawn.
let drawnTilt: number | null = null;
let lastFrameTime = 0;
let landmarker: HandLandmarker | null = null;
let modelState: "unloaded" | "loading" | "ready" | "failed" = "unloaded";
/** With `orAny`, falls back to any camera when that one is not available. */
async function start(deviceId?: string, orAny = false): Promise<void> {
  const thisStart = ++startCount;
  stop();
  startButton.hidden = true;
  message.textContent = "Starting camera...";
  void loadModel();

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
  calibrator.cancel();
  tracker.reset();
  currentString = null;
  drawnTilt = null;
  stringText.textContent = "";
  prompt.hidden = true;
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
  let hands: Hand[] = [];
  if (landmarker) {
    hands = findHands(landmarker, video, now);
    tracker.update(hands, now);
    // Only frames where the hand was really seen count toward a path.
    calibrator.update(tracker.seen && tracker.position, now);
  }
  updateString(now);

  // Mirror the drawing only. The video itself stays unmirrored.
  ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
  ctx.drawImage(video, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const { paths, bowLength } = settings;
  drawOverlay(ctx, { hands, tracker, paths, bowTilt: drawnTilt, bowLength });
  updateReadout();
}

function updateString(now: number): void {
  const elapsed = now - lastFrameTime;
  lastFrameTime = now;
  const paths = completePaths(settings.paths);
  if (!paths || !tracker.position || calibrator.current) {
    currentString = null;
    drawnTilt = null;
    return;
  }
  currentString = pickString(paths, tracker.position, currentString);
  const target = bowTilt(currentString, settings.flipTilt);
  drawnTilt = drawnTilt === null ? target : easeToward(drawnTilt, target, elapsed, config.bow.tiltEaseMs);
}

async function loadModel(): Promise<void> {
  if (modelState === "loading" || modelState === "ready") return;
  modelState = "loading";
  try {
    landmarker = await loadHandLandmarker();
    modelState = "ready";
  } catch (error) {
    console.error(error);
    modelState = "failed";
  }
}

function updateReadout(): void {
  const shown = calibrator.current ?? currentString;
  stringText.textContent = shown ?? "";
  stringText.style.color = shown ? config.overlay.stringColors[shown] : "";
  prompt.textContent = describeStep();
  prompt.hidden = prompt.textContent === "";
  calibrateButton.textContent = calibrator.current ? "Cancel calibration" : "Calibrate all strings";
  calibrateButton.disabled = !landmarker;
  for (const button of redoButtons.querySelectorAll("button")) {
    button.disabled = !landmarker || calibrator.current !== null;
  }
  trackingText.textContent = describeTracking();
  trackingText.classList.toggle("lost", modelState === "failed" || (landmarker !== null && !tracker.position));
}

function describeStep(): string {
  if (!landmarker) return "";
  if (!calibrator.current) {
    return completePaths(settings.paths) ? "" : "Calibrate all four strings to begin";
  }
  if (calibrator.phase === "ready" && !tracker.position) return "Show your bow hand to continue";
  const seconds = Math.ceil(calibrator.remainingMs / 1000);
  if (calibrator.phase === "stroke") return `Play one slow full stroke now: ${seconds}`;
  const problem = calibrator.retrying ? "That stroke was too short or the hand was lost. " : "";
  return `${problem}Get ready on the ${calibrator.current} string: ${seconds}`;
}

/** Updates the parts of the panel that depend on the saved paths. */
function showCalibration(): void {
  for (const button of redoButtons.querySelectorAll("button")) {
    const name = button.dataset.string as StringName;
    button.classList.toggle("done", settings.paths[name] !== undefined);
  }
  pathWarning.textContent = findPathProblems(settings.paths).join(" ");
  pathWarning.hidden = pathWarning.textContent === "";
}

function describeTracking(): string {
  if (modelState === "failed") {
    return "Hand tracking could not load. Check your internet connection, then reload the page.";
  }
  if (!landmarker) return "Loading hand tracking...";
  if (tracker.position) return "Tracking your bow hand";
  return `Lost your bow hand. Show your ${config.hand.side.toLowerCase()} hand.`;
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
calibrateButton.addEventListener("click", () => {
  if (calibrator.current) calibrator.cancel();
  else calibrator.start(stringNames, performance.now());
});
for (const name of stringNames) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = name;
  button.dataset.string = name;
  button.style.color = config.overlay.stringColors[name];
  button.addEventListener("click", () => calibrator.start([name], performance.now()));
  redoButtons.append(button);
}
showCalibration();
flipCheckbox.checked = settings.flipTilt;
flipCheckbox.addEventListener("change", () => {
  settings.flipTilt = flipCheckbox.checked;
  saveSettings(settings);
});
lengthSlider.min = String(config.bow.minLength);
lengthSlider.max = String(config.bow.maxLength);
lengthSlider.step = String(config.bow.lengthStep);
lengthSlider.value = String(settings.bowLength);
lengthSlider.addEventListener("input", () => {
  settings.bowLength = lengthSlider.valueAsNumber;
  saveSettings(settings);
});
navigator.mediaDevices?.addEventListener("devicechange", () => {
  // Before the first start, camera names are not available yet.
  if (!cameraPicker.hidden) void refreshCameraList();
});
setInterval(updateStats, config.fps.refreshMs);
watchFrames();
