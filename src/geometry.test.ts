import { describe, expect, it } from "vitest";
import { lineAngle, normalizeAngle, pageToImage, pointAlong, unwrapAngle } from "./geometry";

describe("lineAngle", () => {
  const from = { x: 100, y: 100 };

  it("is 0 when level and pointing to the player's left", () => {
    expect(lineAngle(from, { x: 200, y: 100 })).toBeCloseTo(0);
  });
  it("is positive when the second point is higher, negative when lower", () => {
    expect(lineAngle(from, { x: 200, y: 0 })).toBeCloseTo(45);
    expect(lineAngle(from, { x: 200, y: 200 })).toBeCloseTo(-45);
  });
  it("depends only on direction, not on distance", () => {
    expect(lineAngle(from, { x: 130, y: 90 })).toBeCloseTo(lineAngle(from, { x: 400, y: 0 }));
  });
});

describe("pointAlong", () => {
  it("goes the given distance in the direction lineAngle measures", () => {
    const from = { x: 0.3, y: 0.4 };
    const to = pointAlong(from, 30, 0.5);
    expect(lineAngle(from, to)).toBeCloseTo(30);
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeCloseTo(0.5);
  });
});

describe("unwrapAngle and normalizeAngle", () => {
  it("crosses 180 without a jump", () => {
    expect(unwrapAngle(-179, 179)).toBeCloseTo(181);
    expect(unwrapAngle(179, -179)).toBeCloseTo(-181);
  });
  it("follows more than one turn", () => {
    expect(unwrapAngle(10, 725)).toBeCloseTo(730);
  });
  it("normalizes back to one turn", () => {
    expect(normalizeAngle(181)).toBeCloseTo(-179);
    expect(normalizeAngle(-30)).toBeCloseTo(-30);
  });
});

describe("pageToImage", () => {
  const image = { width: 1280, height: 720 };

  it("undoes the mirroring", () => {
    const box = { left: 0, top: 0, width: 1280, height: 720 };
    expect(pageToImage({ x: 320, y: 180 }, box, image)).toEqual({ x: 0.75, y: 0.25 });
  });
  it("allows for the empty bars around the image", () => {
    // Fits as 640 x 360, with 140 px bars above and below.
    const box = { left: 10, top: 20, width: 640, height: 640 };
    expect(pageToImage({ x: 170, y: 20 + 140 + 90 }, box, image)).toEqual({ x: 0.75, y: 0.25 });
    expect(pageToImage({ x: 170, y: 100 }, box, image)).toBeNull();
  });
  it("returns null for an empty canvas", () => {
    expect(pageToImage({ x: 0, y: 0 }, { left: 0, top: 0, width: 0, height: 0 }, image)).toBeNull();
  });
});
