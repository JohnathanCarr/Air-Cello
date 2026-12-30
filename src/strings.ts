import { config } from "./config";
import type { Point } from "./geometry";

export const stringNames = ["A", "D", "G", "C"] as const;
export type StringName = (typeof stringNames)[number];

/** The line the hand follows during a stroke: y = slope * x + offset, in image widths. */
export interface Path {
  slope: number;
  offset: number;
  /** The part of the line that the calibration stroke covered. */
  minX: number;
  maxX: number;
}

export type Paths = Partial<Record<StringName, Path>>;

/** Least squares fit of height against horizontal position. Null if the stroke is too short. */
export function fitPath(points: Point[]): Path | null {
  if (points.length < config.calibration.minSamples) return null;
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  if (maxX - minX < config.calibration.minWidth) return null;

  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  let sumXX = 0;
  let sumXY = 0;
  for (const { x, y } of points) {
    sumXX += (x - meanX) ** 2;
    sumXY += (x - meanX) * (y - meanY);
  }
  const slope = sumXY / sumXX;
  return { slope, offset: meanY - slope * meanX, minX, maxX };
}

export function heightAt(path: Path, x: number): number {
  return path.slope * x + path.offset;
}

/** The stretch both strokes covered. If they did not overlap, everything either one covered. */
function sharedRange(a: Path, b: Path): [from: number, to: number] {
  const from = Math.max(a.minX, b.minX);
  const to = Math.min(a.maxX, b.maxX);
  return from < to ? [from, to] : [Math.min(a.minX, b.minX), Math.max(a.maxX, b.maxX)];
}

/**
 * Whether two paths can be told apart at x. Paths come together near the strings, and past a point
 * where they cross their order is wrong, so that side counts as too close as well.
 */
export function canSeparate(a: Path, b: Path, x: number): boolean {
  const gapAt = (at: number) => heightAt(b, at) - heightAt(a, at);
  const [from, to] = sharedRange(a, b);
  const widest = Math.abs(gapAt(from)) > Math.abs(gapAt(to)) ? gapAt(from) : gapAt(to);
  return gapAt(x) * Math.sign(widest) >= config.strings.minGap;
}

/** The four paths, or null until every string is calibrated. */
export function completePaths(paths: Paths): Record<StringName, Path> | null {
  const { A, D, G, C } = paths;
  return A && D && G && C ? { A, D, G, C } : null;
}

/** Picks the string whose path is nearest the hand, but only leaves the current one on clear evidence. */
export function pickString(
  paths: Record<StringName, Path>,
  hand: Point,
  current: StringName | null,
): StringName {
  const distance = (name: StringName) => Math.abs(hand.y - heightAt(paths[name], hand.x));
  const nearest = stringNames.reduce((best, name) => (distance(name) < distance(best) ? name : best));
  if (current === null || nearest === current) return nearest;
  if (!canSeparate(paths[current], paths[nearest], hand.x)) return current;

  // 0 is on the current path, 1 is on the nearest one, and 0.5 is the midpoint.
  const from = heightAt(paths[current], hand.x);
  const progress = (hand.y - from) / (heightAt(paths[nearest], hand.x) - from);
  return progress > 0.5 + config.strings.deadZone ? nearest : current;
}

/** Explains what is wrong with a calibration, one sentence per problem. */
export function findPathProblems(paths: Paths): string[] {
  const problems: string[] = [];
  const steps = 50;
  stringNames.forEach((first, i) => {
    for (const second of stringNames.slice(i + 1)) {
      const a = paths[first];
      const b = paths[second];
      if (!a || !b) continue;
      const [from, to] = sharedRange(a, b);
      let close = 0;
      for (let step = 0; step <= steps; step++) {
        if (!canSeparate(a, b, from + ((to - from) * step) / steps)) close++;
      }
      const share = close / (steps + 1);
      if (share > config.strings.maxCloseShare) {
        const percent = Math.round(share * 100);
        problems.push(`${first} and ${second} are too close to tell apart over ${percent}% of the stroke. Redo one of them.`);
      }
    }
  });

  const all = completePaths(paths);
  if (all && problems.length === 0) {
    const list = stringNames.map((name) => all[name]);
    const middle = list.reduce((sum, path) => sum + (path.minX + path.maxX) / 2, 0) / list.length;
    const heights = list.map((path) => heightAt(path, middle));
    const steps = heights.slice(1).map((height, i) => Math.sign(height - heights[i]));
    if (new Set(steps).size > 1) {
      problems.push("The paths are not in the order A, D, G, C. Redo the one that looks out of place.");
    }
  }
  return problems;
}
