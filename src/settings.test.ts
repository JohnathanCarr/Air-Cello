import { expect, it } from "vitest";
import { config } from "./config";
import { parseSettings } from "./settings";

const defaults = { bowLength: config.bow.startLength };

it("keeps good data", () => {
  const settings = { cameraId: "abc", contact: { x: 0.4, y: 0.6 }, bowLength: 0.7 };
  expect(parseSettings(settings)).toEqual(settings);
});

it("drops missing or damaged data", () => {
  expect(parseSettings(null)).toEqual(defaults);
  expect(parseSettings({ cameraId: 5, contact: { x: 2, y: 0.5 }, bowLength: "long" })).toEqual(defaults);
});

it("ignores tape colors saved by the earlier version", () => {
  expect(parseSettings({ cameraId: "abc", colors: { hand: [1, 2, 3] } })).toEqual({ ...defaults, cameraId: "abc" });
});
