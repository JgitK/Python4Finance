"use client";

// The pane of chapter 6: weights.svg. The controls work at every step.
// A new step sets the controls to the preset of that step (index.tsx).
//
// The ghost (dashed outline) shows:
//   step 1          the weights without the last month (the shake)
//   while shaking   the weights with the full data
//   other steps     the weights before the last change of the controls

import { useEffect, useMemo, useRef, useState } from "react";
import { Pane, SCROLLY_BREAKPOINT } from "@/components/scrolly";
import type { TameReport, TameSettings } from "@/lib/portfolio";
import { useStore } from "@/lib/store";
import { dollars, num, pct } from "@/lib/theme";
import { usePaneGate } from "../03-risk/kit";
import coreStyles from "../03-risk/core.module.css";
import { capFloor, LAST_STEP, PRESETS, presetOfStep, sameSettings } from "./helpers";
import { Ladder } from "./Ladder";
import { WeightsChart } from "./WeightsChart";
import styles from "./tame.module.css";

/** The slider position of "no cap". */
const NO_CAP = 55;
const SHAKE_MS = 1500;

export interface TameModel {
  tickers: string[];
  sectors: string[];
  days: number;
  ladder: TameReport[];
  current: TameReport;
}

const JUMPINESS_HELP =
  "The turnover that one month of new data causes: the sum of the weight changes when the last 21 trading days are removed. 0 is no change. 2 is a new portfolio.";

function Controls({ tame, setTame, n, shaking, onShake }: {
  tame: TameSettings;
  setTame: (s: TameSettings) => void;
  n: number;
  shaking: boolean;
  onShake: () => void;
}) {
  const floor = Math.round(capFloor(n) * 100);
  const capPos = tame.cap == null ? NO_CAP : Math.max(floor, Math.round(tame.cap * 100));
  return (
    <div className={styles.controls}>
      <div className={styles.chips}>
        <button
          type="button"
          className={`chip-btn${tame.shorts ? " on" : ""}`}
          aria-pressed={tame.shorts}
          onClick={() => setTame({ ...tame, shorts: !tame.shorts })}
          title="Allow the optimizer to sell stocks it does not own"
        >
          short selling {tame.shorts ? "on" : "off"}
        </button>
        <button type="button" className={`pane-btn ${styles.push}`} onClick={onShake} disabled={shaking}>
          {shaking ? "shaking…" : "shake the data"}
        </button>
      </div>
      <label className={styles.slider}>
        <span>cap per stock</span>
        <input
          type="range"
          min={floor}
          max={NO_CAP}
          step={5}
          value={capPos}
          aria-valuetext={tame.cap == null ? "no cap" : `${capPos}%`}
          onChange={(e) => {
            const v = Number(e.target.value);
            setTame({ ...tame, cap: v >= NO_CAP ? null : v / 100 });
          }}
        />
        <span className={styles.sliderValue}>{tame.cap == null ? "none" : `${capPos}%`}</span>
      </label>
      <label className={styles.slider}>
        <span>forecast trust</span>
        <input
          type="range"
          min={0}
          max={100}
          step={10}
          value={Math.round(tame.trust * 100)}
          aria-valuetext={tame.trust === 0 ? "0%, risk only" : `${Math.round(tame.trust * 100)}%`}
          onChange={(e) => setTame({ ...tame, trust: Number(e.target.value) / 100 })}
        />
        <span className={styles.sliderValue}>{tame.trust === 0 ? "0% risk" : `${Math.round(tame.trust * 100)}%`}</span>
      </label>
    </div>
  );
}

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${SCROLLY_BREAKPOINT}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

export function TamePane({ step, model }: { step: number; model: TameModel | null }) {
  const narrow = useNarrow();
  const { tame, setTame, tamedSettings, selectedPortfolio, keepTamedMix, data } = useStore();
  const gate = usePaneGate();
  const [shaking, setShaking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const onShake = () => {
    setShaking(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShaking(false), SHAKE_MS);
  };

  // The weights before the last change of the controls.
  const current = model?.current ?? null;
  const key = model ? `${model.tickers.join(",")}|${JSON.stringify(tame)}` : "";
  const [trail, setTrail] = useState<{ key: string; tickers: string; weights: number[]; prev: number[] | null } | null>(null);
  useEffect(() => {
    if (!model || !current) return;
    const tickers = model.tickers.join(",");
    setTrail((t) => {
      if (t && t.key === key) return t;
      const prev = t && t.tickers === tickers ? t.weights : null;
      return { key, tickers, weights: current.weights, prev };
    });
  }, [key, model, current]);

  const view = useMemo(() => {
    if (!current) return null;
    if (shaking) return { weights: current.shaken, ghost: current.weights, ghostLabel: "full data" };
    if (step === 1) return { weights: current.weights, ghost: current.shaken, ghostLabel: "without the last month" };
    const prev = trail && trail.key === key ? trail.prev : null;
    return { weights: current.weights, ghost: prev, ghostLabel: "before the last change" };
  }, [current, shaking, step, trail, key]);

  const kept = selectedPortfolio === "tamed" && sameSettings(tamedSettings, { ...tame, shorts: false });

  const footer = (
    <div className={styles.foot}>
      {view?.ghost ? (
        <span className={styles.key}>
          <span className={styles.keyGhost} aria-hidden="true" /> {view.ghostLabel}
        </span>
      ) : null}
      {tame.cap != null ? (
        <span className={`${styles.key} ${styles.wide}`}>
          <span className={styles.keyCap} aria-hidden="true" /> cap
        </span>
      ) : null}
      {current && current.weights.some((w) => w < -0.0005) ? (
        <span className={styles.key}>
          <span className={styles.keyShort} aria-hidden="true" /> short (−)
        </span>
      ) : null}
      <span className={styles.push}>
        {kept ? <span className={styles.done}>✓ chapter 5 uses this mix</span> : null}
        <button
          type="button"
          className={narrow ? "pane-btn" : "mac-btn"}
          disabled={tame.shorts || !current || kept}
          title={tame.shorts ? "Turn off short selling first: the money plan buys shares only." : "Use these settings in chapter 5"}
          onClick={keepTamedMix}
        >
          use this mix
        </button>
      </span>
    </div>
  );

  let body;
  if (gate) body = <div className={coreStyles.fill} style={{ display: "flex" }}>{gate}</div>;
  else if (!model || !current || !view) body = <p className={coreStyles.message}>Calculating…</p>;
  else {
    const preset = presetOfStep(step);
    const shown = step >= LAST_STEP ? PRESETS.length : preset + 1;
    // On a phone the pane is short: the ladder takes the place of the bars at the last step only.
    const ladderOnly = narrow && step >= LAST_STEP;
    // The pull of each stock: the most and the least certain forecast.
    let pull: string | null = null;
    if (current.keep && tame.trust < 1) {
      let lo = 0;
      let hi = 0;
      current.keep.forEach((k, i) => {
        if (k < current.keep![lo]) lo = i;
        if (k > current.keep![hi]) hi = i;
      });
      pull = `${model.tickers[lo]} keeps ${pct(current.keep[lo], 0)} of its lead (least certain) · ${model.tickers[hi]} keeps ${pct(current.keep[hi], 0)}`;
    }
    const showBars = !ladderOnly;
    const showLadder = !narrow || ladderOnly;
    body = (
      <div className={styles.body}>
        <Controls tame={tame} setTame={setTame} n={model.tickers.length} shaking={shaking} onShake={onShake} />
        {showBars ? (
        <WeightsChart
          tickers={model.tickers}
          sectors={model.sectors}
          allSectors={data?.meta.sectors ?? []}
          weights={view.weights}
          ghost={view.ghost}
          cap={current.cap}
          shorts={tame.shorts}
          ariaLabel={`Weights of ${model.tickers.length} stocks: ${model.tickers.map((t, i) => `${t} ${pct(view.weights[i], 0)}`).join(", ")}.`}
        />
        ) : null}
        <div className={styles.readout} aria-live="polite">
          <span>
            Sharpe on paper <strong>{num(current.performance.sharpe, 2)}</strong>
          </span>
          <span>
            bets <strong>{dollars(current.gross, 2)}</strong> per $1
          </span>
          <span>
            max <strong>{pct(current.maxWeight, 0)}</strong>
          </span>
          <span>
            <abbr title={JUMPINESS_HELP}>jumpiness</abbr> <strong>{num(current.jumpiness, 2)}</strong>
          </span>
        </div>
        {pull ? <p className={styles.note}><b>Pull to the mean:</b> {pull}</p> : null}
        {current.fallback ? (
          <p className={styles.note}>
            <b>No mix earns more than cash</b> with these forecasts, so the optimizer gives the calmest mix (minimum
            variance).
          </p>
        ) : null}
        {showLadder ? (
          <Ladder
            points={model.ladder.map((r) => ({ sharpe: r.performance.sharpe, jumpiness: r.jumpiness }))}
            shown={shown}
            active={preset}
            fill={ladderOnly}
          />
        ) : null}
      </div>
    );
  }

  return (
    <Pane title="weights.svg" footer={footer} ariaLabel="weights.svg: the optimizer with and without rules">
      {body}
    </Pane>
  );
}
