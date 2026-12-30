import { config } from "./config";
import type { Point } from "./geometry";
import { tapeLabel, tapeNames, type BowTracker, type TapeName } from "./tracker";

const markerRgb: Record<TapeName, readonly number[]> = {
  hand: config.overlay.handRgb,
  far: config.overlay.farRgb,
};

export const markerCss = (name: TapeName) => `rgb(${markerRgb[name].join(" ")})`;

// Holds the highlight at the size of the shrunken frame, before it is scaled up.
const matchCanvas = document.createElement("canvas");
const matchCtx = matchCanvas.getContext("2d")!;

/** Darkens the image, except for pixels that match a tape, which get that tape's marker color. */
export function drawMatches(
  ctx: CanvasRenderingContext2D,
  labels: Uint8Array,
  frame: { width: number; height: number },
): void {
  if (matchCanvas.width !== frame.width || matchCanvas.height !== frame.height) {
    matchCanvas.width = frame.width;
    matchCanvas.height = frame.height;
  }
  const image = matchCtx.createImageData(frame.width, frame.height);
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === 0) {
      image.data[i * 4 + 3] = config.overlay.dimAlpha;
      continue;
    }
    const rgb = labels[i] === tapeLabel.hand ? markerRgb.hand : markerRgb.far;
    image.data[i * 4] = rgb[0];
    image.data[i * 4 + 1] = rgb[1];
    image.data[i * 4 + 2] = rgb[2];
    image.data[i * 4 + 3] = 255;
  }
  matchCtx.putImageData(image, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(matchCanvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

/** Circles each tape that was found and joins them with a line. */
export function drawBow(
  ctx: CanvasRenderingContext2D,
  tracker: BowTracker,
  frame: { width: number; height: number },
): void {
  // Tape centers are averages of pixel indexes, so add half a pixel to land in the middle.
  const toView = (point: Point): Point => ({
    x: ((point.x + 0.5) * ctx.canvas.width) / frame.width,
    y: ((point.y + 0.5) * ctx.canvas.height) / frame.height,
  });
  const hand = tracker.position("hand");
  const far = tracker.position("far");
  ctx.lineWidth = config.overlay.lineWidth;
  if (hand && far) {
    const from = toView(hand);
    const to = toView(far);
    ctx.strokeStyle = "white";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  for (const name of tapeNames) {
    const position = tracker.position(name);
    if (!position) continue;
    const { x, y } = toView(position);
    ctx.strokeStyle = markerCss(name);
    ctx.beginPath();
    ctx.arc(x, y, config.overlay.markerRadius, 0, 2 * Math.PI);
    ctx.stroke();
  }
}
