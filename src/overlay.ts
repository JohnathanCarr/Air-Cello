import { handPoint, type BowTracker, type Hand } from "./bow-tracker";
import { config } from "./config";
import { pointAlong, type Point } from "./geometry";

type Context = CanvasRenderingContext2D;

const { overlay } = config;

/** Draws the hands, contact point and bow line, mirrored to match the video. */
export function drawOverlay(ctx: Context, tracker: BowTracker, hands: Hand[], bowLength: number): void {
  const { width } = ctx.canvas;
  // Mirrors each point instead of the canvas, so that text stays readable.
  const toView = (point: Point): Point => ({ x: (1 - point.x) * width, y: point.y * width });

  ctx.font = overlay.font;
  ctx.textAlign = "center";

  for (const hand of hands) {
    const used = hand === tracker.seen;
    const color = used ? overlay.handColor : overlay.otherHandColor;
    for (const point of hand.points) dot(ctx, toView(point), 4, color);
    const lowest = Math.max(...hand.points.map((point) => point.y));
    const label = toView({ x: handPoint(hand.points).x, y: lowest });
    const text = `${hand.side} hand${used ? "" : " (ignored)"}`;
    // A dark outline keeps the label readable on any background.
    ctx.strokeStyle = "black";
    ctx.lineWidth = overlay.lineWidth * 2;
    ctx.strokeText(text, label.x, label.y + 40);
    ctx.fillStyle = color;
    ctx.fillText(text, label.x, label.y + 40);
  }

  if (tracker.knuckles) {
    line(ctx, toView(tracker.knuckles.pinky), toView(tracker.knuckles.index), overlay.knuckleColor);
  }
  if (tracker.hand && tracker.bowAngle !== null) {
    const end = pointAlong(tracker.hand, tracker.bowAngle, bowLength);
    line(ctx, toView(tracker.hand), toView(end), overlay.bowColor);
  }
  if (tracker.hand) dot(ctx, toView(tracker.hand), overlay.markerRadius, overlay.handColor);
  if (tracker.contact) {
    const { x, y } = toView(tracker.contact);
    ctx.strokeStyle = overlay.contactColor;
    ctx.lineWidth = overlay.lineWidth;
    ctx.beginPath();
    ctx.arc(x, y, overlay.markerRadius, 0, 2 * Math.PI);
    ctx.stroke();
  }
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
