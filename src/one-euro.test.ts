import { expect, it } from "vitest";
import { OneEuro } from "./one-euro";

const options = { minCutoff: 1.2, beta: 0.05, dCutoff: 1 };

it("passes the first value through, and again after a reset", () => {
  const filter = new OneEuro(options);
  expect(filter.filter(10, 0)).toBe(10);
  expect(filter.filter(20, 0.03)).toBeLessThan(20);
  filter.reset();
  expect(filter.filter(50, 0.06)).toBe(50);
});

it("shrinks wobble while still", () => {
  const filter = new OneEuro(options);
  let largest = 0;
  for (let i = 0; i < 90; i++) {
    const smooth = filter.filter(i % 2 ? 1 : -1, i / 30);
    if (i > 30) largest = Math.max(largest, Math.abs(smooth));
  }
  expect(largest).toBeLessThan(0.5);
});

it("settles on a new value after a quick change", () => {
  const filter = new OneEuro(options);
  let smooth = 0;
  for (let i = 0; i < 60; i++) smooth = filter.filter(i < 10 ? 0 : 13, i / 30);
  expect(smooth).toBeCloseTo(13, 0);
});

it("lags less with a higher beta", () => {
  const ramp = (beta: number) => {
    const filter = new OneEuro({ ...options, beta });
    let smooth = 0;
    for (let i = 0; i < 15; i++) smooth = filter.filter(i * 4, i / 30);
    return smooth;
  };
  expect(ramp(0.05)).toBeGreaterThan(ramp(0));
});
