import { describe, expect, it } from "vitest";
import { colorDistance, hueDistance, rgbToHsv, sampleColor } from "./color";

describe("rgbToHsv", () => {
  it.each([
    ["red", [255, 0, 0], [0, 1, 1]],
    ["yellow", [255, 255, 0], [60, 1, 1]],
    ["green", [0, 255, 0], [120, 1, 1]],
    ["blue", [0, 0, 255], [240, 1, 1]],
    ["pink-red, which wraps below 360", [255, 0, 64], [344.94, 1, 1]],
    ["dark, half-saturated teal", [64, 128, 128], [180, 0.5, 0.502]],
    ["white", [255, 255, 255], [0, 0, 1]],
    ["black", [0, 0, 0], [0, 0, 0]],
  ])("converts %s", (_name, [r, g, b], [h, s, v]) => {
    const hsv = rgbToHsv(r, g, b);
    expect(hsv.h).toBeCloseTo(h, 1);
    expect(hsv.s).toBeCloseTo(s, 2);
    expect(hsv.v).toBeCloseTo(v, 2);
  });
});

describe("hueDistance", () => {
  it("goes the short way around", () => {
    expect(hueDistance(350, 10)).toBe(20);
    expect(hueDistance(10, 350)).toBe(20);
    expect(hueDistance(0, 180)).toBe(180);
  });
});

describe("colorDistance", () => {
  const matches = (a: number[], b: number[]) =>
    colorDistance(rgbToHsv(a[0], a[1], a[2]), rgbToHsv(b[0], b[1], b[2])) <= 1;

  it("is 0 for the same color", () => {
    expect(colorDistance({ h: 20, s: 0.8, v: 0.7 }, { h: 20, s: 0.8, v: 0.7 })).toBe(0);
  });
  it("matches the same tape in slightly dimmer light", () => {
    expect(matches([170, 40, 40], [220, 50, 50])).toBe(true);
  });
  it("matches reds on both sides of hue 0", () => {
    expect(matches([220, 40, 55], [220, 55, 40])).toBe(true);
  });
  it("rejects another hue, and a washed-out version of the same hue", () => {
    expect(matches([50, 220, 50], [220, 50, 50])).toBe(false);
    expect(matches([220, 190, 190], [220, 50, 50])).toBe(false);
  });
  it("ignores hue when the sampled color is gray", () => {
    expect(matches([200, 200, 206], [206, 200, 200])).toBe(true);
  });
});

describe("sampleColor", () => {
  // 3 x 1 image: red, green, blue.
  const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
  const image = { width: 3, height: 1, data } as unknown as ImageData;

  it("averages the square around the point", () => {
    expect(sampleColor(image, 1, 0, 1)).toEqual([85, 85, 85]);
  });
  it("clips at the edges", () => {
    expect(sampleColor(image, 0, 0, 1)).toEqual([128, 128, 0]);
  });
});
