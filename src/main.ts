import { describeCameraError, listCameras, openCamera, stopCamera } from "./camera";
import { config } from "./config";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = element<HTMLCanvasElement>("view");
const startButton = element<HTMLButtonElement>("start");
const cameraPicker = element<HTMLLabelElement>("camera-picker");
const cameraSelect = element<HTMLSelectElement>("camera");
const stats = element<HTMLOutputElement>("stats");
const message = element<HTMLParagraphElement>("message");
const ctx = canvas.getContext("2d")!;

// Never shown. Holds the unmirrored camera image.
const video = document.createElement("video");
video.muted = true;
video.playsInline = true;

let stream: MediaStream | null = null;
// Goes up with each start, so a slow, outdated start can tell it was replaced.
let startCount = 0;
let frameTimes: number[] = [];

async function start(deviceId?: string): Promise<void> {
  const thisStart = ++startCount;
  stop();
  startButton.hidden = true;
  message.textContent = "Starting camera...";

  try {
    const opened = await openCamera(deviceId);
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
  frameTimes.push(performance.now());

  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  // Mirror the drawing only. The video itself stays unmirrored.
  ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
  ctx.drawImage(video, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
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

startButton.addEventListener("click", () => void start(cameraSelect.value || undefined));
cameraSelect.addEventListener("change", () => void start(cameraSelect.value));
navigator.mediaDevices?.addEventListener("devicechange", () => {
  // Before the first start, camera names are not available yet.
  if (!cameraPicker.hidden) void refreshCameraList();
});
setInterval(updateStats, config.fps.refreshMs);
watchFrames();
