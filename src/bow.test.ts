import { expect, it } from "vitest";
import { bowTilt, easeToward } from "./bow";
import { config } from "./config";
import { pointAlong } from "./geometry";
import { stringNames } from "./strings";

it("spreads the tilts evenly from A to C, and flips them", () => {
  const { tiltSpread, tiltCenter } = config.bow;
  const tilts = stringNames.map((name) => bowTilt(name, false) - tiltCenter);
  [1 / 2, 1 / 6, -1 / 6, -1 / 2].forEach((share, i) => expect(tilts[i]).toBeCloseTo(share * tiltSpread));
  expect(bowTilt("A", true)).toBeCloseTo(bowTilt("C", false));
  expect(bowTilt("D", true)).toBeCloseTo(bowTilt("G", false));
});

it("eases by the same amount at any frame rate", () => {
  const oneStep = easeToward(0, 10, 60, 80);
  const twoSteps = easeToward(easeToward(0, 10, 30, 80), 10, 30, 80);
  expect(oneStep).toBeCloseTo(twoSteps);
  expect(oneStep).toBeGreaterThan(0);
  expect(easeToward(0, 10, 5000, 80)).toBeCloseTo(10);
});

it("points the bow to the player's left, and up for a positive tilt", () => {
  const tip = pointAlong({ x: 0.3, y: 0.5 }, 30, 0.4);
  expect(tip.x).toBeCloseTo(0.3 + 0.4 * Math.cos(Math.PI / 6));
  expect(tip.y).toBeCloseTo(0.3);
});
