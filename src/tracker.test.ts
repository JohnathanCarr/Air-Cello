import { describe, expect, it } from "vitest";
import { findBlobs, pickBlob } from "./blobs";
import { config } from "./config";
import { parseSettings } from "./settings";
import { BowTracker } from "./tracker";

const red = [220, 40, 40] as const;
const blue = [40, 80, 220] as const;

/** A gray 100 x 60 frame with 6 x 6 px squares of color, given by their top left corner. */
function frame(...squares: { x: number; y: number; rgb: readonly number[] }[]): ImageData {
  const width = 100;
  const height = 60;
  const data = new Uint8ClampedArray(width * height * 4).fill(128);
  for (const { x, y, rgb } of squares) {
    for (let i = 0; i < 36; i++) data.set(rgb, ((y + Math.floor(i / 6)) * width + x + (i % 6)) * 4);
  }
  return { width, height, data } as unknown as ImageData;
}

function trackerWithColors(): BowTracker {
  const tracker = new BowTracker();
  tracker.setColor("hand", red, null, 0);
  tracker.setColor("far", blue, null, 0);
  return tracker;
}

describe("blobs", () => {
  it("joins diagonal pixels, separates others and finds centers", () => {
    // prettier-ignore
    const labels = new Uint8Array([
      1, 0, 0, 2,
      0, 1, 0, 0,
      0, 0, 0, 1,
    ]);
    expect(findBlobs(labels, 4, 3, 1)).toEqual([
      { x: 0.5, y: 0.5, area: 2 },
      { x: 3, y: 2, area: 1 },
    ]);
  });
  it("ignores small blobs, and otherwise takes the biggest", () => {
    const small = { x: 0, y: 0, area: config.tracking.minBlobPx - 1 };
    const medium = { x: 50, y: 0, area: 30 };
    const big = { x: 400, y: 0, area: 5000 };
    expect(pickBlob([small], null)).toBeNull();
    expect(pickBlob([small, medium, big], null)).toBe(big);
  });
  it("prefers a small blob near the last position over a huge one far away", () => {
    const tape = { x: 50, y: 0, area: 30 };
    const shirt = { x: 400, y: 0, area: 5000 };
    expect(pickBlob([shirt, tape], { x: 45, y: 0 })).toBe(tape);
  });
});

describe("BowTracker", () => {
  it("finds both tapes and the angle between them", () => {
    const tracker = trackerWithColors();
    tracker.update(frame({ x: 10, y: 40, rgb: red }, { x: 40, y: 10, rgb: blue }), 0);
    expect(tracker.position("hand")).toEqual({ x: 12.5, y: 42.5 });
    expect(tracker.position("far")).toEqual({ x: 42.5, y: 12.5 });
    expect(tracker.angle).toBeCloseTo(45);
  });

  it("holds the last angle briefly, then loses only the missing tape", () => {
    const tracker = trackerWithColors();
    tracker.update(frame({ x: 10, y: 40, rgb: red }, { x: 40, y: 10, rgb: blue }), 0);
    const onlyHand = frame({ x: 10, y: 20, rgb: red });

    tracker.update(onlyHand, config.tracking.holdMs);
    expect(tracker.angle).toBeCloseTo(45);
    expect(tracker.position("far")).not.toBeNull();

    tracker.update(onlyHand, config.tracking.holdMs + 1);
    expect(tracker.angle).toBeNull();
    expect(tracker.position("far")).toBeNull();
    expect(tracker.position("hand")).not.toBeNull();
  });

  it("starts fresh when the tape comes back, with no drift from the old angle", () => {
    const tracker = trackerWithColors();
    tracker.update(frame({ x: 10, y: 40, rgb: red }, { x: 40, y: 10, rgb: blue }), 0);
    tracker.update(frame(), 1000);
    tracker.update(frame({ x: 10, y: 20, rgb: red }, { x: 60, y: 20, rgb: blue }), 1033);
    expect(tracker.angle).toBeCloseTo(0);
  });
});

describe("parseSettings", () => {
  it("keeps good data", () => {
    const settings = { cameraId: "abc", colors: { hand: [1, 2, 3], far: [4, 5, 6] } };
    expect(parseSettings(settings)).toEqual(settings);
  });
  it("drops missing or damaged data", () => {
    expect(parseSettings(null)).toEqual({ colors: {} });
    expect(parseSettings({ cameraId: 5, colors: { hand: [1, 2], far: ["a", 0, 0] } })).toEqual({ colors: {} });
  });
});
