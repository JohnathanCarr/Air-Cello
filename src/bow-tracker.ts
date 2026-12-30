import { config } from "./config";
import { lineAngle, unwrapAngle, type Point } from "./geometry";
import { OneEuro } from "./one-euro";

/**
 * One hand found in a frame. All positions here are unmirrored and in image widths on both axes,
 * so x runs from 0 to 1 and angles are not stretched by the shape of the image.
 */
export interface Hand {
  /** The player's own left or right, as the model sees it. */
  side: string;
  /** How sure the model is about the side, 0 to 1. */
  score: number;
  /** The 21 hand landmarks. */
  points: Point[];
}

export type BowState = "tracking" | "near" | "lost";

const wrist = 0;
const indexKnuckle = 5;
const pinkyKnuckle = 17;
const palm = [wrist, indexKnuckle, 9, 13, pinkyKnuckle];

/** Average of the wrist and the four finger knuckles. */
export function handPoint(points: Point[]): Point {
  let x = 0;
  let y = 0;
  for (const i of palm) {
    x += points[i].x / palm.length;
    y += points[i].y / palm.length;
  }
  return { x, y };
}

/** Picks the bow hand. If two hands claim to be it, takes the one nearest the last position. */
export function pickHand(hands: Hand[], last: Point | null): Hand | null {
  const cost = (hand: Hand) => {
    if (!last) return -hand.score;
    const point = handPoint(hand.points);
    return Math.hypot(point.x - last.x, point.y - last.y);
  };
  return hands
    .filter((hand) => hand.side === config.hand.side)
    .reduce<Hand | null>((best, hand) => (best && cost(best) <= cost(hand) ? best : hand), null);
}

/** Smooths a point with one filter per axis. */
class PointFilter {
  private readonly x = new OneEuro(config.pointFilter);
  private readonly y = new OneEuro(config.pointFilter);

  filter(point: Point, timeSeconds: number): Point {
    return { x: this.x.filter(point.x, timeSeconds), y: this.y.filter(point.y, timeSeconds) };
  }

  reset(): void {
    this.x.reset();
    this.y.reset();
  }
}

/** Follows the bow hand from frame to frame and works out both angles. */
export class BowTracker {
  /** Where the bow crosses the strings. Null until the user sets it. */
  contact: Point | null = null;
  state: BowState = "lost";
  /** Smoothed hand point. Null when lost. */
  hand: Point | null = null;
  /** Smoothed index and pinky knuckles. Null when lost. */
  knuckles: { index: Point; pinky: Point } | null = null;
  /** From the hand through the contact point, in degrees. */
  bowAngle: number | null = null;
  /** From the pinky to the index knuckle, so it points the same way as the bow, in degrees. */
  knuckleAngle: number | null = null;
  /** The hand used in the last frame, or null if it was not seen. */
  seen: Hand | null = null;

  private seenAt = 0;
  // All three use the same smoothing, so the two angles can be compared fairly.
  private readonly handFilter = new PointFilter();
  private readonly indexFilter = new PointFilter();
  private readonly pinkyFilter = new PointFilter();

  setContact(contact: Point): void {
    this.contact = contact;
    this.bowAngle = null;
  }

  reset(): void {
    this.state = "lost";
    this.seen = null;
    this.hand = null;
    this.knuckles = null;
    this.bowAngle = null;
    this.knuckleAngle = null;
    this.handFilter.reset();
    this.indexFilter.reset();
    this.pinkyFilter.reset();
  }

  update(hands: Hand[], timeMs: number): void {
    this.seen = pickHand(hands, this.hand);
    if (!this.seen) {
      if (timeMs - this.seenAt > config.hand.holdMs) this.reset();
      return;
    }
    this.seenAt = timeMs;
    const seconds = timeMs / 1000;
    const { points } = this.seen;
    this.hand = this.handFilter.filter(handPoint(points), seconds);
    const index = this.indexFilter.filter(points[indexKnuckle], seconds);
    const pinky = this.pinkyFilter.filter(points[pinkyKnuckle], seconds);
    this.knuckles = { index, pinky };
    this.knuckleAngle = lineAngle(pinky, index);

    this.state = "tracking";
    if (!this.contact) return;
    const distance = Math.hypot(this.hand.x - this.contact.x, this.hand.y - this.contact.y);
    // Up close, a tiny hand movement swings the line a long way, so keep the last angle.
    if (distance < config.bow.nearContact) this.state = "near";
    else this.bowAngle = lineAngle(this.hand, this.contact);
  }
}

/** Measures how much an angle has spread over the last moments, in degrees. */
export class WobbleMeter {
  private samples: { time: number; angle: number }[] = [];

  /** Returns null until there is a full window of samples. A missing angle starts over. */
  update(angle: number | null, timeMs: number): number | null {
    if (angle === null) {
      this.samples = [];
      return null;
    }
    const last = this.samples.at(-1);
    this.samples.push({ time: timeMs, angle: last ? unwrapAngle(angle, last.angle) : angle });
    const start = timeMs - config.wobble.windowMs;
    // Keep one sample from before the window, which shows that the window is full.
    while (this.samples.length > 1 && this.samples[1].time <= start) this.samples.shift();
    if (this.samples[0].time > start) return null;
    const angles = this.samples.map((sample) => sample.angle);
    return Math.max(...angles) - Math.min(...angles);
  }
}
