import { config } from "./config";
import type { Point } from "./geometry";

/** What survives a page reload. */
export interface Settings {
  cameraId?: string;
  /** From 0 to 1 on each axis of the unmirrored image. */
  contact?: Point;
  /** In image widths. */
  bowLength: number;
}

const storageKey = "air-cello";

export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(storageKey) ?? "null"));
  } catch {
    return parseSettings(null);
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings));
  } catch {
    // Storage is blocked or full. The app still works, it just forgets on reload.
  }
}

/** Keeps only the parts that look right, in case the stored data is old or damaged. */
export function parseSettings(stored: unknown): Settings {
  const { cameraId, contact, bowLength } = (stored ?? {}) as Record<string, unknown>;
  const { startLength, minLength, maxLength } = config.bow;
  const settings: Settings = { bowLength: startLength };
  if (typeof cameraId === "string" && cameraId) settings.cameraId = cameraId;
  if (isWithin(bowLength, minLength, maxLength)) settings.bowLength = bowLength;
  const { x, y } = (contact ?? {}) as Record<string, unknown>;
  if (isWithin(x, 0, 1) && isWithin(y, 0, 1)) settings.contact = { x, y };
  return settings;
}

function isWithin(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && value >= min && value <= max;
}
