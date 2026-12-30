import { expect, it } from "vitest";
import { config } from "./config";
import { parseSettings } from "./settings";

const defaults = { bowLength: config.bow.startLength, flipTilt: false, paths: {} };
const path = { slope: 0.1, offset: 0.4, minX: 0.1, maxX: 0.5 };

it("keeps good data", () => {
  const settings = { cameraId: "abc", bowLength: 0.6, flipTilt: true, paths: { A: path, C: path } };
  expect(parseSettings(settings)).toEqual(settings);
});

it("drops missing or damaged data", () => {
  expect(parseSettings(null)).toEqual(defaults);
  expect(
    parseSettings({ cameraId: 5, bowLength: "long", flipTilt: "yes", paths: { A: { slope: 1 }, D: null, E: path } }),
  ).toEqual(defaults);
});

it("ignores the contact point saved by the earlier version", () => {
  expect(parseSettings({ cameraId: "abc", contact: { x: 0.5, y: 0.5 } })).toEqual({ ...defaults, cameraId: "abc" });
});
