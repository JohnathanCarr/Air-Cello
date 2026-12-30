export interface Point {
  x: number;
  y: number;
}

/**
 * Angle of the line from one point to another, in degrees, in unmirrored camera coordinates.
 * 0 is level and points to the player's left. It grows as the second point rises.
 */
export function lineAngle(from: Point, to: Point): number {
  // Image y points down, so flip it.
  return (Math.atan2(from.y - to.y, to.x - from.x) * 180) / Math.PI;
}

/** The point at a distance from the start, in the direction given by lineAngle. */
export function pointAlong(from: Point, angle: number, distance: number): Point {
  const radians = (angle * Math.PI) / 180;
  return { x: from.x + Math.cos(radians) * distance, y: from.y - Math.sin(radians) * distance };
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
