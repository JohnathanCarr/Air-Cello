import { findBlobs, pickBlob } from "./blobs";
import { colorDistance, rgbToHsv, type Hsv, type Rgb } from "./color";
import { config } from "./config";
import { bowAngle, normalizeAngle, unwrapAngle, type Point } from "./geometry";
import { OneEuro } from "./one-euro";

export type TapeName = "hand" | "far";
export const tapeNames: readonly TapeName[] = ["hand", "far"];

/** What each pixel matched, as stored in `BowTracker.labels`. 0 is neither tape. */
export const tapeLabel = { hand: 1, far: 2 } as const;

interface Tape {
  color: Hsv | null;
  /** Last known center in the shrunken, unmirrored frame. Null when lost. */
  position: Point | null;
  seenAt: number;
}

/** Follows both tapes from frame to frame and works out the bow angle. */
export class BowTracker {
  /** One entry per pixel of the last frame. */
  labels = new Uint8Array(0);
  /** Smoothed, in degrees. Null while either tape is lost. */
  angle: number | null = null;

  private readonly tapes: Record<TapeName, Tape> = {
    hand: { color: null, position: null, seenAt: 0 },
    far: { color: null, position: null, seenAt: 0 },
  };
  private readonly filter = new OneEuro(config.angleFilter);
  // The filter works on an angle that never jumps from 180 to -180.
  private unwrapped: number | null = null;

  /** `near` is where the tape was when it was sampled, if known. */
  setColor(name: TapeName, rgb: Rgb, near: Point | null, timeMs: number): void {
    this.tapes[name] = { color: rgbToHsv(...rgb), position: near, seenAt: timeMs };
    this.clearAngle();
  }

  /** Forgets positions but keeps the colors. */
  reset(): void {
    for (const name of tapeNames) this.tapes[name].position = null;
    this.clearAngle();
  }

  position(name: TapeName): Point | null {
    return this.tapes[name].position;
  }

  update(image: ImageData, timeMs: number): void {
    this.labelPixels(image);

    let bothSeen = true;
    for (const name of tapeNames) {
      const tape = this.tapes[name];
      const blob =
        tape.color &&
        pickBlob(findBlobs(this.labels, image.width, image.height, tapeLabel[name]), tape.position);
      if (blob) {
        tape.position = { x: blob.x, y: blob.y };
        tape.seenAt = timeMs;
      } else {
        bothSeen = false;
        if (timeMs - tape.seenAt > config.tracking.holdMs) tape.position = null;
      }
    }

    const hand = this.tapes.hand.position;
    const far = this.tapes.far.position;
    if (!hand || !far) {
      this.clearAngle();
    } else if (bothSeen) {
      // While one tape is only being held, keep the last angle. Mixing old and new would skew it.
      const raw = bowAngle(hand, far);
      this.unwrapped = this.unwrapped === null ? raw : unwrapAngle(raw, this.unwrapped);
      this.angle = normalizeAngle(this.filter.filter(this.unwrapped, timeMs / 1000));
    }
  }

  private clearAngle(): void {
    this.angle = null;
    this.unwrapped = null;
    this.filter.reset();
  }

  private labelPixels({ data, width, height }: ImageData): void {
    if (this.labels.length !== width * height) this.labels = new Uint8Array(width * height);
    const hand = this.tapes.hand.color;
    const far = this.tapes.far.color;
    const pixel: Hsv = { h: 0, s: 0, v: 0 };
    for (let i = 0; i < this.labels.length; i++) {
      rgbToHsv(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], pixel);
      const toHand = hand ? colorDistance(pixel, hand) : Infinity;
      const toFar = far ? colorDistance(pixel, far) : Infinity;
      // A pixel that matches both goes to the closer color.
      if (Math.min(toHand, toFar) > 1) this.labels[i] = 0;
      else this.labels[i] = toHand <= toFar ? tapeLabel.hand : tapeLabel.far;
    }
  }
}
