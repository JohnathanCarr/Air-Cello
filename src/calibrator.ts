import { config } from "./config";
import type { Point } from "./geometry";
import { fitPath, type Path, type StringName } from "./strings";

/** Leads the player through one timed stroke per string, so no clicks are needed in between. */
export class Calibrator {
  /** The string being calibrated, or null when not running. */
  current: StringName | null = null;
  phase: "ready" | "stroke" = "ready";
  /** Time left in this phase, in ms. */
  remainingMs = 0;
  /** True when the last stroke could not be used and is being asked for again. */
  retrying = false;

  private queue: StringName[] = [];
  private samples: Point[] = [];
  private lastTime = 0;

  constructor(private readonly onPath: (name: StringName, path: Path) => void) {}

  start(names: readonly StringName[], timeMs: number): void {
    this.queue = [...names];
    this.lastTime = timeMs;
    this.next();
  }

  cancel(): void {
    this.queue = [];
    this.next();
  }

  /** Call once per frame. `hand` is null when the hand was not seen in this frame. */
  update(hand: Point | null, timeMs: number): void {
    const elapsed = timeMs - this.lastTime;
    this.lastTime = timeMs;
    if (!this.current) return;

    if (this.phase === "ready" && !hand) {
      this.remainingMs = config.calibration.readyMs;
      return;
    }
    this.remainingMs -= elapsed;
    if (this.phase === "stroke" && hand) this.samples.push(hand);
    if (this.remainingMs > 0) return;

    if (this.phase === "ready") {
      this.phase = "stroke";
      this.remainingMs = config.calibration.strokeMs;
      this.samples = [];
      return;
    }
    const path = fitPath(this.samples);
    if (path) {
      this.onPath(this.current, path);
      this.next();
    } else {
      this.getReady();
      this.retrying = true;
    }
  }

  private next(): void {
    this.current = this.queue.shift() ?? null;
    this.getReady();
  }

  private getReady(): void {
    this.phase = "ready";
    this.remainingMs = config.calibration.readyMs;
    this.retrying = false;
  }
}
