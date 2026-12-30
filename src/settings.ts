import type { Rgb } from "./color";
import { tapeNames, type TapeName } from "./tracker";

/** What survives a page reload. */
export interface Settings {
  cameraId?: string;
  colors: Partial<Record<TapeName, Rgb>>;
}

const storageKey = "air-cello";

export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(storageKey) ?? "null"));
  } catch {
    return { colors: {} };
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
  const settings: Settings = { colors: {} };
  const { cameraId, colors } = (stored ?? {}) as { cameraId?: unknown; colors?: Record<string, unknown> };
  if (typeof cameraId === "string" && cameraId) settings.cameraId = cameraId;
  for (const name of tapeNames) {
    const color = colors?.[name];
    if (isRgb(color)) settings.colors[name] = color;
  }
  return settings;
}

function isRgb(value: unknown): value is Rgb {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((c) => typeof c === "number" && c >= 0 && c <= 255)
  );
}
