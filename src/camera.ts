import { config } from "./config";

/**
 * Opens a camera. Without a deviceId, the browser picks one.
 * With `orAny`, a missing camera is replaced by one the browser picks.
 */
export async function openCamera(deviceId?: string, orAny = false): Promise<MediaStream> {
  if (!navigator.mediaDevices) {
    throw new Error("The camera needs localhost or HTTPS.");
  }
  const { width, height, idealFps, minFps } = config.camera;
  const open = (frameRate: MediaTrackConstraints["frameRate"]) =>
    navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        width: { ideal: width },
        height: { ideal: height },
        frameRate,
      },
    });

  try {
    return await open({ ideal: idealFps, min: minFps });
  } catch (error) {
    if (errorName(error) !== "OverconstrainedError") throw error;
  }
  try {
    return await open({ ideal: idealFps });
  } catch (error) {
    if (!orAny || !deviceId || errorName(error) !== "OverconstrainedError") throw error;
    return openCamera();
  }
}

export function stopCamera(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

/** Names are only available once the user has allowed the camera. */
export async function listCameras(): Promise<MediaDeviceInfo[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === "videoinput");
}

export function describeCameraError(error: unknown): string {
  switch (errorName(error)) {
    case "NotAllowedError":
      return "Camera access is blocked. Allow it in Chrome's site settings and in macOS System Settings > Privacy & Security > Camera, then try again.";
    case "NotFoundError":
      return "No camera found. Connect one, then try again.";
    case "NotReadableError":
      return "The camera could not start. Close other apps that use it, then try again.";
    case "OverconstrainedError":
      return "That camera is not available. Pick another one.";
    default:
      return `Camera error: ${error instanceof Error ? error.message : String(error)}`;
  }
}

function errorName(error: unknown): string {
  // Chrome's OverconstrainedError is not always an Error instance.
  return (error as { name?: string } | null)?.name ?? "";
}
