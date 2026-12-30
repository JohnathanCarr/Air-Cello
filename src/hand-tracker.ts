import { config } from "./config";
import type { Point } from "./geometry";
import { OneEuro } from "./one-euro";

/**
 * One hand found in a frame. All positions here are unmirrored and in image widths on both axes,
 * so x runs from 0 to 1 and slopes are not stretched by the shape of the image.
 */
export interface Hand {
  /** The player's own left or right, as the model sees it. It sometimes flips. */
  side: string;
  /** How sure the model is about the side, 0 to 1. */
  score: number;
  /** The 21 hand landmarks. */
  points: Point[];
}

// The wrist and the knuckles of the four fingers.
const palm = [0, 5, 9, 13, 17];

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

/**
 * Picks the bow hand. With a last position, takes the nearest hand whatever its label, unless it is
 * too far away to be the same one. Without one, takes the surest hand with the right label.
 */
export function pickHand(hands: Hand[], last: Point | null): Hand | null {
  let best: Hand | null = null;
  let bestCost = last ? config.hand.maxJump : Infinity;
  for (const hand of hands) {
    if (!last && hand.side !== config.hand.side) continue;
    const point = handPoint(hand.points);
    const cost = last ? Math.hypot(point.x - last.x, point.y - last.y) : -hand.score;
    if (cost <= bestCost) {
      best = hand;
      bestCost = cost;
    }
  }
  return best;
}

/** Follows the bow hand from frame to frame. */
export class HandTracker {
  /** Smoothed hand point. Held for a moment when the hand disappears, then null. */
  position: Point | null = null;
  /** The hand used in the last frame, or null if it was not seen. */
  seen: Hand | null = null;

  // Not smoothed, because the smoothed position trails behind a fast hand.
  private lastRaw: Point | null = null;
  private seenAt = 0;
  private readonly xFilter = new OneEuro(config.pointFilter);
  private readonly yFilter = new OneEuro(config.pointFilter);

  reset(): void {
    this.position = null;
    this.seen = null;
    this.lastRaw = null;
    this.xFilter.reset();
    this.yFilter.reset();
  }

  update(hands: Hand[], timeMs: number): void {
    // After a real loss, forget the old position first, so the label decides again.
    if (this.lastRaw && timeMs - this.seenAt > config.hand.holdMs) this.reset();
    this.seen = pickHand(hands, this.lastRaw);
    if (!this.seen) return;
    this.seenAt = timeMs;
    this.lastRaw = handPoint(this.seen.points);
    this.position = {
      x: this.xFilter.filter(this.lastRaw.x, timeMs / 1000),
      y: this.yFilter.filter(this.lastRaw.y, timeMs / 1000),
    };
  }
}
