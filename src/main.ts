import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { BowTracker, WobbleMeter, type Hand } from "./bow-tracker";
import { describeCameraError, listCameras, openCamera, stopCamera } from "./camera";
import { config } from "./config";
import { pageToImage } from "./geometry";
import { findHands, loadHandLandmarker } from "./hand-landmarker";
import { drawOverlay } from "./overlay";
import { loadSettings, saveSettings } from "./settings";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = element<HTMLCanvasElement>("view");
const startButton = element<HTMLButtonElement>("start");
const cameraPicker = element<HTMLLabelElement>("camera-picker");
const cameraSelect = element<HTMLSelectElement>("camera");
const stats = element<HTMLOutputElement>("stats");
const message = element<HTMLParagraphElement>("message");
const bowPanel = element("bow");
const bowAngleText = element("bow-angle");
const bowWobbleText = element("bow-wobble");
const knuckleAngleText = element("knuckle-angle");
const knuckleWobbleText = element("knuckle-wobble");
const trackingText = element<HTMLParagraphElement>("tracking");
const contactButton = element<HTMLButtonElement>("set-contact");
const lengthSlider = element<HTMLInputElement>("bow-length");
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
const tracker = new BowTracker();
const bowWobble = new WobbleMeter();
const knuckleWobble = new WobbleMeter();
let landmarker: HandLandmarker | null = null;
let modelState: "unloaded" | "loading" | "ready" | "failed" = "unloaded";
// While true, the next click on the video sets the contact point.
let settingContact = false;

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
    setSettingContact(!settings.contact);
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
  setSettingContact(false);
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
    applyContact();
  }
  let hands: Hand[] = [];
  if (landmarker) {
    hands = findHands(landmarker, video, now);
    tracker.update(hands, now);
  }

  // Mirror the drawing only. The video itself stays unmirrored.
  ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
  ctx.drawImage(video, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawOverlay(ctx, tracker, hands, settings.bowLength);
  updateReadout(now);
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

function updateReadout(now: number): void {
  const wobble = (value: number | null) => (value === null ? "" : `wobble ${value.toFixed(1)}°`);
  bowAngleText.textContent = formatAngle(tracker.bowAngle);
  bowWobbleText.textContent = wobble(bowWobble.update(tracker.bowAngle, now));
  knuckleAngleText.textContent = formatAngle(tracker.knuckleAngle);
  knuckleWobbleText.textContent = wobble(knuckleWobble.update(tracker.knuckleAngle, now));
  trackingText.textContent = describeTracking();
  trackingText.classList.toggle("lost", modelState === "failed" || (landmarker !== null && tracker.state === "lost"));
}

function formatAngle(angle: number | null): string {
  return angle === null ? "--" : `${angle.toFixed(1)}°`;
}

function describeTracking(): string {
  if (modelState === "failed") {
    return "Hand tracking could not load. Check your internet connection, then reload the page.";
  }
  if (!landmarker) return "Loading hand tracking...";
  const side = config.hand.side.toLowerCase();
  if (tracker.state === "lost") return `Lost your ${side} hand`;
  if (tracker.state === "near") return "Hand is at the contact point, holding the angle";
  return `Tracking your ${side} hand`;
}

function setSettingContact(on: boolean): void {
  settingContact = on;
  canvas.classList.toggle("picking", on);
  prompt.hidden = !on;
  contactButton.textContent = on && settings.contact ? "Cancel" : "Move contact point";
  // Before the first click there is nothing to move or cancel.
  contactButton.hidden = !settings.contact;
}

function onVideoClick(event: MouseEvent): void {
  if (!settingContact) return;
  const page = { x: event.clientX, y: event.clientY };
  const spot = pageToImage(page, canvas.getBoundingClientRect(), canvas);
  if (!spot) return;
  settings.contact = spot;
  saveSettings(settings);
  applyContact();
  setSettingContact(false);
}

/** Gives the tracker the contact point in its own units, image widths. */
function applyContact(): void {
  const { contact } = settings;
  if (contact) tracker.setContact({ x: contact.x, y: (contact.y * canvas.height) / canvas.width });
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
contactButton.addEventListener("click", () => setSettingContact(!settingContact));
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
