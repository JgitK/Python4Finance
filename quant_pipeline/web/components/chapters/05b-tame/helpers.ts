// Pure helpers of chapter 6, "Taming Markowitz" (docs/web_chapter_tame.md).
// No React and no DOM, so Vitest can test them.

import type { TameSettings } from "@/lib/portfolio";

export interface Preset {
  /** A short name for the ladder axis. */
  short: string;
  /** A longer name for the readout. */
  label: string;
  settings: TameSettings;
}

/** The five states of the chapter. Each adds one fix to the state before it. */
export const PRESETS: Preset[] = [
  { short: "none", label: "No rules", settings: { shorts: true, cap: null, shrinkCov: false, trust: 1 } },
  { short: "long", label: "No short selling", settings: { shorts: false, cap: null, shrinkCov: false, trust: 1 } },
  { short: "cap", label: "Cap of 25%", settings: { shorts: false, cap: 0.25, shrinkCov: false, trust: 1 } },
  { short: "trust", label: "Forecast trust 50%", settings: { shorts: false, cap: 0.25, shrinkCov: false, trust: 0.5 } },
  { short: "risk", label: "Shrunk risk table", settings: { shorts: false, cap: 0.25, shrinkCov: true, trust: 0.5 } },
];

/** The preset of each of the 7 text steps. Steps 1 (shake) and 6 (the price) keep the preset before them. */
const STEP_PRESET = [0, 0, 1, 2, 3, 4, 4];
export const STEP_COUNT = STEP_PRESET.length;

export function presetOfStep(step: number): number {
  if (step <= 0) return 0;
  return STEP_PRESET[Math.min(step, STEP_PRESET.length - 1)];
}

export function sameSettings(a: TameSettings, b: TameSettings): boolean {
  return a.shorts === b.shorts && a.cap === b.cap && a.shrinkCov === b.shrinkCov && a.trust === b.trust;
}

/** The lowest cap of the slider: 10%, or 1/n rounded up to the next 5% when that is higher. */
export function capFloor(n: number): number {
  const raw = Math.ceil((100 / Math.max(1, n)) / 5 - 1e-9) * 5;
  return Math.max(10, raw) / 100;
}

/** The stock whose weight changes most between `a` and `b`. */
export function biggestMove(tickers: string[], a: number[], b: number[]): { ticker: string; from: number; to: number } | null {
  if (tickers.length === 0 || a.length !== tickers.length || b.length !== tickers.length) return null;
  let k = 0;
  for (let i = 1; i < tickers.length; i++) if (Math.abs(a[i] - b[i]) > Math.abs(a[k] - b[k])) k = i;
  return { ticker: tickers[k], from: a[k], to: b[k] };
}
