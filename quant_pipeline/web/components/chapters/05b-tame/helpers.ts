// Pure helpers of chapters 3 and 4 ("It's fragile" and "Tame it").
// No React and no DOM, so Vitest can test them.

import type { TameSettings } from "@/lib/portfolio";

export interface Preset {
  /** A short name for the ladder axis. */
  short: string;
  /** A longer name for the readout. */
  label: string;
  settings: TameSettings;
}

/**
 * The four states of chapters 3 and 4. Each adds one fix to the state
 * before it. The last one pulls each forecast toward the average by its own
 * uncertainty, at a trust of 30%. On 21 test baskets, 30% never left the
 * weights jumpier than the cap alone, and 50% did so on 9 of them
 * (docs/web_chapter_tame.md). The Ledoit-Wolf covariance stays in lib/portfolio.ts, but it
 * is not on the page: on real baskets it changed almost nothing.
 */
export const PRESETS: Preset[] = [
  { short: "none", label: "No rules", settings: { shorts: true, cap: null, shrinkCov: false, trust: 1, uncertainty: true } },
  { short: "long", label: "No short selling", settings: { shorts: false, cap: null, shrinkCov: false, trust: 1, uncertainty: true } },
  { short: "cap", label: "Cap of 25%", settings: { shorts: false, cap: 0.25, shrinkCov: false, trust: 1, uncertainty: true } },
  { short: "pull", label: "Pull to the mean", settings: { shorts: false, cap: 0.25, shrinkCov: false, trust: 0.3, uncertainty: true } },
];

/**
 * The preset of each text step. The steps run on through two chapters:
 * steps 0 and 1 are chapter 3 (it's fragile), steps 2 to 5 are chapter 4
 * (tame it). Step 1 (the shake) and step 5 (the price) keep the preset
 * before them.
 */
const STEP_PRESET = [0, 0, 1, 2, 3, 3];
export const STEP_COUNT = STEP_PRESET.length;
export const LAST_STEP = STEP_COUNT - 1;

export function presetOfStep(step: number): number {
  if (step <= 0) return 0;
  return STEP_PRESET[Math.min(step, STEP_PRESET.length - 1)];
}

export function sameSettings(a: TameSettings, b: TameSettings): boolean {
  return (
    a.shorts === b.shorts &&
    a.cap === b.cap &&
    a.shrinkCov === b.shrinkCov &&
    a.trust === b.trust &&
    !!a.uncertainty === !!b.uncertainty
  );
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
