"use client";

// The shared logic of chapters 3 ("It's fragile") and 4 ("Tame it"). Both
// chapters show the same pane (TamePane) and run on one list of steps: steps
// 0 and 1 are chapter 3, steps 2 to 5 are chapter 4 (helpers.ts).

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import { tameReport, type TameReport } from "@/lib/portfolio";
import { useStore, type BasketStats } from "@/lib/store";
import { PRESETS, presetOfStep, sameSettings } from "./helpers";
import type { TameModel } from "./TamePane";

// One ladder per basket: both chapters read the same reports.
const ladders = new WeakMap<BasketStats, { key: string; ladder: TameReport[] | null }>();

function ladderOf(stats: BasketStats, riskFree: number, tradingDays: number): TameReport[] | null {
  const key = `${riskFree}|${tradingDays}`;
  const hit = ladders.get(stats);
  if (hit && hit.key === key) return hit.ladder;
  let ladder: TameReport[] | null;
  try {
    ladder = PRESETS.map((p) => tameReport(stats.aligned.rows, p.settings, { riskFree, tradingDays }));
  } catch {
    ladder = null;
  }
  ladders.set(stats, { key, ladder });
  return ladder;
}

/** The reports of the presets and of the current controls. null while loading. */
export function useTameModel(): TameModel | null {
  const { stats, tame, riskFree, tradingDays } = useStore();
  const ladder = useMemo(() => (stats ? ladderOf(stats, riskFree, tradingDays) : null), [stats, riskFree, tradingDays]);
  return useMemo<TameModel | null>(() => {
    if (!stats || !ladder) return null;
    const k = PRESETS.findIndex((p) => sameSettings(p.settings, tame));
    let current: TameReport;
    try {
      current = k >= 0 ? ladder[k] : tameReport(stats.aligned.rows, tame, { riskFree, tradingDays });
    } catch {
      return null;
    }
    return { tickers: stats.tickers, sectors: stats.sectors, days: stats.aligned.rows.length, ladder, current };
  }, [stats, ladder, tame, riskFree, tradingDays]);
}

/**
 * Set the controls to the preset of the active step, but only while the
 * chapter is on the screen. A jump past the chapter (a menu link) changes
 * nothing. The Scrolly reports only a change of step, so the chapter also
 * sets the controls of its active step when it comes into view.
 *
 * `offset` is the global step of the first step of this chapter.
 * Returns the onStepChange handler for the Scrolly.
 */
export function useStepSync(section: RefObject<HTMLElement | null>, offset: number): (s: number) => void {
  const { setTame } = useStore();
  const active = useRef(0);
  const apply = useCallback((s: number) => setTame(PRESETS[presetOfStep(s + offset)].settings), [setTame, offset]);
  const onStepChange = useCallback(
    (s: number) => {
      active.current = s;
      const el = section.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      if (box.bottom <= 0 || box.top >= window.innerHeight) return;
      apply(s);
    },
    [apply, section],
  );
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    let seen = false;
    const io = new IntersectionObserver((entries) => {
      const on = entries.some((e) => e.isIntersecting);
      if (on && !seen) apply(active.current);
      seen = on;
    });
    io.observe(el);
    return () => io.disconnect();
  }, [apply, section]);
  return onStepChange;
}
