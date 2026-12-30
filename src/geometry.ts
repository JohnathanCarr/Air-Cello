export interface Point {
  x: number;
  y: number;
}

/**
 * The point at a distance from the start, in unmirrored camera coordinates.
 * Angle 0 is level and points to the player's left. Positive angles go up.
 */
export function pointAlong(from: Point, angleDegrees: number, distance: number): Point {
  const radians = (angleDegrees * Math.PI) / 180;
  // Image y points down.
  return { x: from.x + Math.cos(radians) * distance, y: from.y - Math.sin(radians) * distance };
}
