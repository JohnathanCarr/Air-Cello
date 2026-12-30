import { describe, expect, it } from "vitest";
import { BowTracker, WobbleMeter, handPoint, pickHand, type Hand } from "./bow-tracker";
import { config } from "./config";
import type { Point } from "./geometry";

/** A hand whose five palm points average to (x, y), with a level knuckle line. */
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
  it("never picks the other hand", () => {
    expect(pickHand([handAt(0.5, 0.5, "Left")], null)).toBeNull();
  });
  it("picks the surest hand at first, then the one nearest the last position", () => {
    const sure = handAt(0.8, 0.5, "Right", 0.95);
    const near = handAt(0.2, 0.5, "Right", 0.6);
    expect(pickHand([near, sure], null)).toBe(sure);
    expect(pickHand([sure, near], { x: 0.25, y: 0.5 })).toBe(near);
  });
});

describe("BowTracker", () => {
  const start = () => {
    const tracker = new BowTracker();
    tracker.setContact({ x: 0.6, y: 0.3 });
    tracker.update([handAt(0.4, 0.5)], 1000);
    return tracker;
  };

  it("measures the bow and knuckle lines", () => {
    const tracker = start();
    expect(tracker.state).toBe("tracking");
    expect(tracker.bowAngle).toBeCloseTo(45);
    expect(tracker.knuckleAngle).toBeCloseTo(0);
  });

  it("still tracks the hand before a contact point is set", () => {
    const tracker = new BowTracker();
    tracker.update([handAt(0.4, 0.5)], 1000);
    expect(tracker.hand).not.toBeNull();
    expect(tracker.bowAngle).toBeNull();
    expect(tracker.knuckleAngle).toBeCloseTo(0);
  });

  it("holds the angle while the hand is very close to the contact point", () => {
    const tracker = start();
    // Long enough for the smoothing to settle.
    tracker.update([handAt(0.6, 0.31)], 20000);
    tracker.update([handAt(0.6, 0.31)], 40000);
    expect(tracker.state).toBe("near");
    expect(tracker.bowAngle).toBeCloseTo(45);
    tracker.update([handAt(0.4, 0.3)], 60000);
    tracker.update([handAt(0.4, 0.3)], 80000);
    expect(tracker.state).toBe("tracking");
    expect(tracker.bowAngle).toBeCloseTo(0, 0);
  });

  it("holds the last position briefly, then loses the hand", () => {
    const tracker = start();
    tracker.update([handAt(0.9, 0.5, "Left")], 1000 + config.hand.holdMs);
    expect(tracker.hand?.x).toBeCloseTo(0.4);
    expect(tracker.bowAngle).toBeCloseTo(45);
    tracker.update([], 1001 + config.hand.holdMs);
    expect(tracker.state).toBe("lost");
    expect(tracker.hand).toBeNull();
    expect(tracker.bowAngle).toBeNull();
    expect(tracker.knuckleAngle).toBeNull();
  });

  it("starts fresh when the hand comes back", () => {
    const tracker = start();
    tracker.update([], 5000);
    tracker.update([handAt(0.2, 0.3)], 5033);
    expect(tracker.hand?.x).toBeCloseTo(0.2);
    expect(tracker.bowAngle).toBeCloseTo(0);
  });
});

describe("WobbleMeter", () => {
  const { windowMs } = config.wobble;

  it("gives the spread once the window is full, and forgets old samples", () => {
    const meter = new WobbleMeter();
    expect(meter.update(50, 0)).toBeNull();
    expect(meter.update(10, 1)).toBeNull();
    expect(meter.update(12, windowMs)).toBe(40);
    expect(meter.update(11, windowMs + 1)).toBe(2);
  });
  it("is not fooled by the jump from 180 to -180", () => {
    const meter = new WobbleMeter();
    meter.update(179, 0);
    expect(meter.update(-179, windowMs)).toBeCloseTo(2);
  });
  it("starts over when the angle goes missing", () => {
    const meter = new WobbleMeter();
    meter.update(10, 0);
    meter.update(null, 10);
    expect(meter.update(10, windowMs)).toBeNull();
  });
});
