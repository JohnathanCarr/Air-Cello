import { config } from "./config";
import { pointAlong, type Point } from "./geometry";
import { handPoint, type Hand, type HandTracker } from "./hand-tracker";
import { heightAt, stringNames, type Paths } from "./strings";

type Context = CanvasRenderingContext2D;

const { overlay } = config;

export interface Scene {
  hands: Hand[];
  tracker: HandTracker;
  paths: Paths;
  /** In degrees. Null draws no bow. */
  bowTilt: number | null;
  /** In image widths. */
  bowLength: number;
}

/** Draws the paths, hands and bow, mirrored to match the video. */
export function drawOverlay(ctx: Context, scene: Scene): void {
  const { hands, tracker, paths, bowTilt, bowLength } = scene;
  const { width } = ctx.canvas;
  // Mirrors each point instead of the canvas, so that text stays readable.
  const toView = (point: Point): Point => ({ x: (1 - point.x) * width, y: point.y * width });

  ctx.font = overlay.font;
  ctx.textAlign = "center";

  ctx.globalAlpha = overlay.pathOpacity;
  for (const name of stringNames) {
    const path = paths[name];
    if (!path) continue;
    const from = toView({ x: path.minX, y: heightAt(path, path.minX) });
    const to = toView({ x: path.maxX, y: heightAt(path, path.maxX) });
    line(ctx, from, to, overlay.stringColors[name]);
    label(ctx, name, { x: from.x + 24, y: from.y + 10 }, overlay.stringColors[name]);
  }
  ctx.globalAlpha = 1;

  for (const hand of hands) {
    const used = hand === tracker.seen;
    const color = used ? overlay.handColor : overlay.otherHandColor;
    for (const point of hand.points) dot(ctx, toView(point), 4, color);
    const lowest = Math.max(...hand.points.map((point) => point.y));
    const below = toView({ x: handPoint(hand.points).x, y: lowest });
    // Shows the model's label too, so that a flip can be seen.
    const text = used ? `Bow hand (${hand.side})` : `Ignored (${hand.side})`;
    label(ctx, text, { x: below.x, y: below.y + 40 }, color);
  }

  if (!tracker.position) return;
  if (bowTilt !== null) {
    const tip = pointAlong(tracker.position, bowTilt, bowLength);
    line(ctx, toView(tracker.position), toView(tip), overlay.bowColor);
  }
  dot(ctx, toView(tracker.position), overlay.markerRadius, overlay.handColor);
}

function label(ctx: Context, text: string, { x, y }: Point, color: string): void {
  // A dark outline keeps the label readable on any background.
  ctx.strokeStyle = "black";
  ctx.lineWidth = overlay.lineWidth * 2;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function dot(ctx: Context, { x, y }: Point, radius: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
}

function line(ctx: Context, from: Point, to: Point, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = overlay.lineWidth;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}
