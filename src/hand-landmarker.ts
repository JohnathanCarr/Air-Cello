import { HandLandmarker } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";
import type { Hand } from "./hand-tracker";
import { config } from "./config";

/** Loads the hand model. The video is processed in the browser and never sent anywhere. */
export function loadHandLandmarker(): Promise<HandLandmarker> {
  return HandLandmarker.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    {
      baseOptions: { modelAssetPath: config.hand.modelUrl, delegate: "GPU" },
      runningMode: "VIDEO",
      // Both hands, so the left one can be recognized and left out.
      numHands: 2,
      minHandDetectionConfidence: config.hand.minDetection,
      minHandPresenceConfidence: config.hand.minPresence,
      minTrackingConfidence: config.hand.minTracking,
    },
  );
}

/** Finds hands in the current frame. The video must be unmirrored, or left and right swap. */
export function findHands(landmarker: HandLandmarker, video: HTMLVideoElement, timeMs: number): Hand[] {
  const result = landmarker.detectForVideo(video, timeMs);
  const aspect = video.videoHeight / video.videoWidth;
  return result.landmarks.map((landmarks, i) => ({
    side: result.handedness[i][0].categoryName,
    score: result.handedness[i][0].score,
    points: landmarks.map(({ x, y }) => ({ x, y: y * aspect })),
  }));
}
