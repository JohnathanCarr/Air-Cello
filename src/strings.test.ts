import { describe, expect, it } from "vitest";
import { config } from "./config";
import { canSeparate, findPathProblems, fitPath, heightAt, pickString, type Path } from "./strings";

const line = (slope: number, offset: number): Path => ({ slope, offset, minX: 0.1, maxX: 0.5 });
// Parallel paths, 0.05 apart.
const level = { A: line(0, 0.3), D: line(0, 0.35), G: line(0, 0.4), C: line(0, 0.45) };
// Paths that all meet at x = 0.5, y = 0.4, like a hand arriving at the strings.
const fan = { A: line(0.3, 0.25), D: line(0.1, 0.35), G: line(-0.1, 0.45), C: line(-0.3, 0.55) };

describe("fitPath", () => {
  const stroke = (count: number, width: number, noise = 0) =>
    Array.from({ length: count }, (_, i) => {
      const x = 0.2 + (width * i) / (count - 1);
      return { x, y: 0.5 - 0.4 * x + (i % 2 ? noise : -noise) };
    });

  it("recovers the line and the range", () => {
    const path = fitPath(stroke(100, 0.3))!;
    expect(path.slope).toBeCloseTo(-0.4);
    expect(path.offset).toBeCloseTo(0.5);
    expect(path.minX).toBeCloseTo(0.2);
    expect(path.maxX).toBeCloseTo(0.5);
  });
  it("averages out noise", () => {
    const path = fitPath(stroke(100, 0.3, 0.01))!;
    expect(heightAt(path, 0.35)).toBeCloseTo(0.36, 2);
  });
  it("refuses a stroke that is too short or has too few frames", () => {
    expect(fitPath(stroke(100, config.calibration.minWidth * 0.9))).toBeNull();
    expect(fitPath(stroke(config.calibration.minSamples - 1, 0.3))).toBeNull();
    expect(fitPath([])).toBeNull();
  });
});

describe("canSeparate", () => {
  it("is false where paths meet and beyond the point where they cross", () => {
    expect(canSeparate(fan.A, fan.D, 0.2)).toBe(true);
    expect(canSeparate(fan.A, fan.D, 0.49)).toBe(false);
    expect(canSeparate(fan.A, fan.D, 0.9)).toBe(false);
  });
});

describe("pickString", () => {
  it("starts with the nearest path", () => {
    expect(pickString(level, { x: 0.3, y: 0.41 }, null)).toBe("G");
    expect(pickString(level, { x: 0.3, y: 0.1 }, null)).toBe("A");
  });
  it("changes only after passing the midpoint by the dead zone, in both directions", () => {
    expect(pickString(level, { x: 0.3, y: 0.331 }, "A")).toBe("A");
    expect(pickString(level, { x: 0.3, y: 0.334 }, "A")).toBe("D");
    expect(pickString(level, { x: 0.3, y: 0.319 }, "D")).toBe("D");
    expect(pickString(level, { x: 0.3, y: 0.316 }, "D")).toBe("A");
  });
  it("can skip strings", () => {
    expect(pickString(level, { x: 0.3, y: 0.45 }, "A")).toBe("C");
  });
  it("follows a sloped path without changing strings", () => {
    for (let x = 0.1; x <= 0.5; x += 0.01) {
      expect(pickString(fan, { x, y: heightAt(fan.C, x) }, "C")).toBe("C");
    }
  });
  it("keeps the current string where paths are too close", () => {
    expect(pickString(fan, { x: 0.49, y: heightAt(fan.D, 0.49) }, "A")).toBe("A");
    expect(pickString(fan, { x: 0.2, y: heightAt(fan.D, 0.2) }, "A")).toBe("D");
  });
});

describe("findPathProblems", () => {
  it("accepts parallel paths, paths that meet at one end, and missing strings", () => {
    expect(findPathProblems(level)).toEqual([]);
    expect(findPathProblems(fan)).toEqual([]);
    expect(findPathProblems({ A: level.A })).toEqual([]);
  });
  it("names two paths that are too close", () => {
    const problems = findPathProblems({ ...level, G: line(0, 0.355) });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("D and G are too close");
    expect(problems[0]).toContain("100%");
  });
  it("reports paths in the wrong order, but accepts the order upside down", () => {
    expect(findPathProblems({ ...level, A: level.D, D: level.A })[0]).toContain("order");
    expect(findPathProblems({ A: level.C, D: level.G, G: level.D, C: level.A })).toEqual([]);
  });
});
