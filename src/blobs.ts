import { config } from "./config";
import type { Point } from "./geometry";

export interface Blob extends Point {
  /** Number of pixels. x and y are their average position. */
  area: number;
}

/** Finds groups of touching pixels (diagonals count) whose label equals `value`. */
export function findBlobs(labels: Uint8Array, width: number, height: number, value: number): Blob[] {
  const blobs: Blob[] = [];
  const visited = new Uint8Array(labels.length);
  const stack: number[] = [];

  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== value || visited[start]) continue;
    visited[start] = 1;
    stack.push(start);
    let area = 0;
    let sumX = 0;
    let sumY = 0;
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      area++;
      sumX += x;
      sumY += y;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const n = ny * width + nx;
          if (labels[n] !== value || visited[n]) continue;
          visited[n] = 1;
          stack.push(n);
        }
      }
    }
    blobs.push({ x: sumX / area, y: sumY / area, area });
  }
  return blobs;
}

/** Picks the blob most likely to be the tape: big enough, and near the last known position. */
export function pickBlob(blobs: Blob[], last: Point | null): Blob | null {
  const { minBlobPx, fullCreditBlobPx, nearDistancePx } = config.tracking;
  let best: Blob | null = null;
  let bestScore = 0;
  for (const blob of blobs) {
    if (blob.area < minBlobPx) continue;
    let score = blob.area;
    if (last) {
      const distance = Math.hypot(blob.x - last.x, blob.y - last.y);
      score = Math.min(blob.area, fullCreditBlobPx) / (1 + (distance / nearDistancePx) ** 2);
    }
    if (score > bestScore) {
      best = blob;
      bestScore = score;
    }
  }
  return best;
}
