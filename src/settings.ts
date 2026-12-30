import { config } from "./config";
import { stringNames, type Path, type Paths } from "./strings";

/** What survives a page reload. */
export interface Settings {
  cameraId?: string;
  /** In image widths. */
  bowLength: number;
  /** Swaps which strings tilt the bow up and which tilt it down. */
  flipTilt: boolean;
  /** The calibrated strings. */
  paths: Paths;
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
  const { cameraId, bowLength, flipTilt, paths } = (stored ?? {}) as Record<string, unknown>;
  const { startLength, minLength, maxLength } = config.bow;
  const settings: Settings = { bowLength: startLength, flipTilt: flipTilt === true, paths: {} };
  if (typeof cameraId === "string" && cameraId) settings.cameraId = cameraId;
  if (typeof bowLength === "number" && bowLength >= minLength && bowLength <= maxLength) {
    settings.bowLength = bowLength;
  }
  for (const name of stringNames) {
    const path = (paths as Record<string, unknown> | null | undefined)?.[name];
    if (isPath(path)) settings.paths[name] = path;
  }
  return settings;
}

function isPath(value: unknown): value is Path {
  const path = (value ?? {}) as Record<string, unknown>;
  return ["slope", "offset", "minX", "maxX"].every((key) => Number.isFinite(path[key]));
}
