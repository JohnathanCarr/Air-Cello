import { describe, expect, it } from "vitest";
import { config } from "./config";
import type { Point } from "./geometry";
import { HandTracker, handPoint, pickHand, type Hand } from "./hand-tracker";

/** A hand whose five palm points average to (x, y). */
function handAt(x: number, y: number, side = "Right", score = 0.9): Hand {
  const points: Point[] = Array.from({ length: 21 }, () => ({ x: 9, y: 9 }));
  points[0] = { x, y: y + 0.08 };
  points[5] = { x: x + 0.03, y: y - 0.02 };
  points[9] = { x: x + 0.01, y: y - 0.02 };
  points[13] = { x: x - 0.01, y: y - 0.02 };
  points[17] = { x: x - 0.03, y: y - 0.02 };
  return { side, score, points };
}

describe("handPoint", () => {
  it("averages the wrist and four knuckles, and ignores the fingers", () => {
    const point = handPoint(handAt(0.4, 0.5).points);
    expect(point.x).toBeCloseTo(0.4);
    expect(point.y).toBeCloseTo(0.5);
  });
});

describe("pickHand", () => {
  it("uses the label when there is no last position", () => {
    const right = handAt(0.2, 0.5, "Right", 0.6);
    expect(pickHand([handAt(0.5, 0.5, "Left", 0.99)], null)).toBeNull();
    expect(pickHand([handAt(0.5, 0.5, "Left", 0.99), right], null)).toBe(right);
  });
  it("then follows the nearest hand, whatever its label", () => {
    const flipped = handAt(0.21, 0.5, "Left");
    const other = handAt(0.3, 0.5, "Right");
    expect(pickHand([other, flipped], { x: 0.2, y: 0.5 })).toBe(flipped);
  });
  it("does not jump to a hand that is too far away", () => {
    expect(pickHand([handAt(0.8, 0.5)], { x: 0.2, y: 0.5 })).toBeNull();
  });
});

describe("HandTracker", () => {
  it("keeps following when the label flips", () => {
    const tracker = new HandTracker();
    // The far hand always claims to be the right one. The bow hand's label flips every third frame.
    for (let i = 0; i < 60; i++) {
      const bowHand = handAt(0.2 + i * 0.005, 0.5, i % 3 === 2 ? "Left" : "Right", 0.95);
      tracker.update([handAt(0.8, 0.5, "Right", 0.9), bowHand], 1000 + i * 33);
    }
    expect(tracker.position?.x).toBeGreaterThan(0.4);
    expect(tracker.position?.x).toBeLessThan(0.5);
  });

  it("holds the position briefly, then loses it and needs the label again", () => {
    const tracker = new HandTracker();
    tracker.update([handAt(0.2, 0.5)], 1000);
    const other = handAt(0.8, 0.5, "Left");

    tracker.update([other], 1000 + config.hand.holdMs);
    expect(tracker.seen).toBeNull();
    expect(tracker.position?.x).toBeCloseTo(0.2);

    tracker.update([other], 1001 + config.hand.holdMs);
    expect(tracker.position).toBeNull();

    tracker.update([other, handAt(0.5, 0.4)], 1300);
    expect(tracker.position?.x).toBeCloseTo(0.5);
  });
});
