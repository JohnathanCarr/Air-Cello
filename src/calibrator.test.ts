import { expect, it } from "vitest";
import { Calibrator } from "./calibrator";
import { config } from "./config";
import type { Point } from "./geometry";
import type { Path, StringName } from "./strings";

const { readyMs, strokeMs } = config.calibration;
const frameMs = 25;

function setup() {
  const saved: [StringName, Path][] = [];
  const calibrator = new Calibrator((name, path) => saved.push([name, path]));
  let time = 0;
  /** Runs frames for a while. `hand` gets the share of the time that has passed, 0 to 1. */
  const run = (duration: number, hand: (share: number) => Point | null) => {
    for (let t = frameMs; t <= duration; t += frameMs) calibrator.update(hand(t / duration), (time += frameMs));
  };
  return { calibrator, saved, run };
}

const still = () => ({ x: 0.2, y: 0.5 });
const stroke = (share: number) => ({ x: 0.2 + 0.3 * share, y: 0.5 });

it("goes through the strings in order and saves each path", () => {
  const { calibrator, saved, run } = setup();
  calibrator.start(["A", "D"], 0);
  run(readyMs, still);
  expect(calibrator.phase).toBe("stroke");
  run(strokeMs, stroke);
  expect(calibrator.current).toBe("D");
  expect(calibrator.phase).toBe("ready");
  run(readyMs, still);
  run(strokeMs, stroke);
  expect(calibrator.current).toBeNull();
  expect(saved.map(([name]) => name)).toEqual(["A", "D"]);
  // Only the stroke counts, not the time spent getting ready.
  expect(saved[0][1].maxX).toBeCloseTo(0.5);
});

it("waits while the hand is out of view", () => {
  const { calibrator, run } = setup();
  calibrator.start(["A"], 0);
  run(readyMs - frameMs, still);
  run(readyMs * 3, () => null);
  expect(calibrator.phase).toBe("ready");
  expect(calibrator.remainingMs).toBe(readyMs);
});

it("asks again when the stroke was too short, and saves nothing", () => {
  const { calibrator, saved, run } = setup();
  calibrator.start(["G"], 0);
  run(readyMs, still);
  run(strokeMs, still);
  expect(saved).toEqual([]);
  expect(calibrator.current).toBe("G");
  expect(calibrator.retrying).toBe(true);
});

it("stops when cancelled", () => {
  const { calibrator, saved, run } = setup();
  calibrator.start(["A", "D"], 0);
  run(readyMs, still);
  calibrator.cancel();
  run(strokeMs, stroke);
  expect(calibrator.current).toBeNull();
  expect(saved).toEqual([]);
});
