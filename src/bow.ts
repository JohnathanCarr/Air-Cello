import { config } from "./config";
import { stringNames, type StringName } from "./strings";

/** The tilt the bow is drawn at on a string, in degrees. Flipping swaps which end of the range A gets. */
export function bowTilt(name: StringName, flipped: boolean): number {
  const { tiltSpread, tiltCenter } = config.bow;
  // From 0.5 for A down to -0.5 for C.
  const place = 0.5 - stringNames.indexOf(name) / (stringNames.length - 1);
  return tiltCenter + (flipped ? -place : place) * tiltSpread;
}

/** Moves a value part of the way to its target. The result does not depend on the frame rate. */
export function easeToward(value: number, target: number, elapsedMs: number, easeMs: number): number {
  return target + (value - target) * Math.exp(-elapsedMs / easeMs);
}
