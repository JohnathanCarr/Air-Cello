export interface Point {
  x: number;
  y: number;
}

/**
 * Angle from the hand-end tape to the far-end tape, in degrees, in unmirrored camera coordinates.
 * 0 is level with the far end toward the player's left. Raising the far end makes it positive.
 */
export function bowAngle(hand: Point, far: Point): number {
  // Image y points down, so flip it.
  return (Math.atan2(hand.y - far.y, far.x - hand.x) * 180) / Math.PI;
}

/** Adds full turns so the angle lands within 180 degrees of the reference. */
export function unwrapAngle(angle: number, reference: number): number {
  return angle + 360 * Math.round((reference - angle) / 360);
}

/** Brings an angle back to between -180 and 180. */
export function normalizeAngle(angle: number): number {
  return unwrapAngle(angle, 0);
}

/**
 * Turns a point on the page into a position in the unmirrored camera image, from 0 to 1 on each axis.
 * The canvas shows the image mirrored, scaled to fit and centered. Returns null outside the image.
 */
export function pageToImage(
  page: Point,
  box: { left: number; top: number; width: number; height: number },
  image: { width: number; height: number },
): Point | null {
  const scale = Math.min(box.width / image.width, box.height / image.height);
  const x = (page.x - box.left - box.width / 2) / (image.width * scale) + 0.5;
  const y = (page.y - box.top - box.height / 2) / (image.height * scale) + 0.5;
  // Written so that NaN, from an empty canvas, also gives null.
  if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) return null;
  return { x: 1 - x, y };
}
