import { config } from "./config";

export type Rgb = readonly [red: number, green: number, blue: number];

export interface Hsv {
  /** Degrees, 0 to 360. */
  h: number;
  /** 0 to 1. */
  s: number;
  /** 0 to 1. */
  v: number;
}

/** RGB channels are 0 to 255. Pass `out` to reuse one object for many pixels. */
export function rgbToHsv(r: number, g: number, b: number, out: Hsv = { h: 0, s: 0, v: 0 }): Hsv {
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  let h = 0;
  if (range > 0) {
    if (max === r) h = ((g - b) / range) * 60;
    else if (max === g) h = ((b - r) / range) * 60 + 120;
    else h = ((r - g) / range) * 60 + 240;
    if (h < 0) h += 360;
  }
  out.h = h;
  out.s = max === 0 ? 0 : range / max;
  out.v = max / 255;
  return out;
}

/** Degrees between two hues, going the short way around. 0 to 180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export function isGray(color: Hsv): boolean {
  return color.s < config.color.graySaturation;
}

/** How far a color is from the target. 0 is identical, and 1 or less is a match. */
export function colorDistance(color: Hsv, target: Hsv): number {
  const { hueTolerance, saturationTolerance, valueTolerance } = config.color;
  return Math.max(
    isGray(target) ? 0 : hueDistance(color.h, target.h) / hueTolerance,
    Math.abs(color.s - target.s) / saturationTolerance,
    Math.abs(color.v - target.v) / valueTolerance,
  );
}

/** Average color of a square around (x, y), clipped to the image. */
export function sampleColor(image: ImageData, x: number, y: number, radius: number): Rgb {
  const sum = [0, 0, 0];
  let count = 0;
  for (let row = Math.max(0, y - radius); row <= Math.min(image.height - 1, y + radius); row++) {
    for (let col = Math.max(0, x - radius); col <= Math.min(image.width - 1, x + radius); col++) {
      const i = (row * image.width + col) * 4;
      for (let c = 0; c < 3; c++) sum[c] += image.data[i + c];
      count++;
    }
  }
  return [Math.round(sum[0] / count), Math.round(sum[1] / count), Math.round(sum[2] / count)];
}
