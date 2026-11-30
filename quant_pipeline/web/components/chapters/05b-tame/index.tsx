"use client";

// Chapter 6 (folder 05b-tame): Taming Markowitz. docs/web_chapter_tame.md
// is the brief. With no rules, the optimizer bets with borrowed money and
// its weights jump when the data changes a little. Four fixes, one at a
// time: no short selling, a cap per stock, a shrunk forecast and a shrunk
// risk table. Each fix lowers the Sharpe ratio on paper a little and makes
// the weights much steadier.

import { useCallback, useEffect, useMemo, useRef } from "react";
import { Chapter, Scrolly, Step } from "@/components/scrolly";
import { tameReport, type TameReport } from "@/lib/portfolio";
import { useStore } from "@/lib/store";
import { dollars, num, pct } from "@/lib/theme";
import { biggestMove, PRESETS, presetOfStep, sameSettings } from "./helpers";
import { TamePane, type TameModel } from "./TamePane";

const minus = (s: string) => s.replace("-", "−");

export default function TameChapter() {
  const { stats, tame, setTame, riskFree, tradingDays } = useStore();
  const section = useRef<HTMLDivElement>(null);

  const ladder = useMemo<TameReport[] | null>(() => {
    if (!stats) return null;
    try {
      return PRESETS.map((p) => tameReport(stats.aligned.rows, p.settings, { riskFree, tradingDays }));
    } catch {
      return null;
    }
  }, [stats, riskFree, tradingDays]);

  const model = useMemo<TameModel | null>(() => {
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

  // A new step sets the controls, but only while the chapter is on the
  // screen. A jump past the chapter (a menu link) does not change them.
  // The Scrolly reports only a change of step, so the chapter also sets
  // the controls of the active step when it comes into view.
  const active = useRef(0);
  const onStepChange = useCallback(
    (s: number) => {
      active.current = s;
      const el = section.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      if (box.bottom <= 0 || box.top >= window.innerHeight) return;
      setTame(PRESETS[presetOfStep(s)].settings);
    },
    [setTame],
  );
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    let seen = false;
    const io = new IntersectionObserver((entries) => {
      const on = entries.some((e) => e.isIntersecting);
      if (on && !seen) setTame(PRESETS[presetOfStep(active.current)].settings);
      seen = on;
    });
    io.observe(el);
    return () => io.disconnect();
  }, [setTame]);

  // The numbers of the text come from the presets, so the text does not
  // change when the reader moves a control.
  const t = useMemo(() => {
    if (!model) return null;
    const [free, long, capped, trusted, shrunk] = model.ladder;
    const shorts = free.weights.filter((w) => w < -0.005).length;
    const move = biggestMove(model.tickers, free.weights, free.shaken);
    const returns = stats ? stats.annualReturn : [];
    return {
      n: model.tickers.length,
      gross: dollars(free.gross, 2),
      shorts,
      months: Math.max(1, Math.round(model.days / 21)),
      move,
      j: model.ladder.map((r) => num(r.jumpiness, 2)),
      s: model.ladder.map((r) => num(r.performance.sharpe, 2)),
      long,
      capped,
      trusted,
      shrunk,
      delta: num(shrunk.delta, 2),
      perStock: Math.round(model.days / model.tickers.length),
      retLo: minus(pct(Math.min(...returns), 0)),
      retHi: pct(Math.max(...returns), 0),
    };
  }, [model, stats]);

  return (
    <div ref={section}>
      <Chapter
        id="ch-tame"
        number={6}
        title={
          <>
            Taming <em>Markowitz</em>
          </>
        }
        intro="Every dart of chapter 5 obeyed a rule we did not mention: no bets against a stock. Now a real optimizer takes over. Take the rules away and watch it break. Then add them back, one at a time."
      >
        <Scrolly paneLabel="The optimizer with and without rules" onStepChange={onStepChange} pane={(step) => <TamePane step={step} model={model} />}>
          <Step label="Off the leash">
            <p>
              With no rules, the optimizer may <em>sell stocks it does not own</em> (a short sale) and use that cash
              to buy more of the others.
              {t
                ? t.shorts > 0
                  ? ` Here it shorts ${t.shorts} of your ${t.n} stocks and bets ${t.gross} for each dollar you have.`
                  : ` For this basket it happens to keep every weight above zero, but nothing stops it from borrowing.`
                : null}
            </p>
            <p>On paper, this is the best mix of all. Its Sharpe ratio is {t ? t.s[0] : "…"}.</p>
          </Step>
          <Step label="Shake the data">
            <p>
              Now press <strong>shake the data</strong>. It removes the last month of {t ? t.months : "…"} and asks
              again. The dashed outlines show the answer without that month.
            </p>
            {t && t.move ? (
              <p>
                {t.move.ticker} goes from {minus(pct(t.move.from, 0))} to {minus(pct(t.move.to, 0))}. The jumpiness is{" "}
                {t.j[0]}: that much of the portfolio changes for one month of news.
              </p>
            ) : null}
            <p>
              The optimizer does not find the best stocks. It finds the largest errors in our guesses and bets on them.
              Researchers call it an <em>error maximizer</em>.
            </p>
          </Step>
          <Step label="Rule 1: no short selling">
            <p>
              Turn short selling off. This is a bumper in a bowling lane. It does not aim the ball. It stops the worst
              throws.
            </p>
            <p>
              Jumpiness falls from {t ? t.j[0] : "…"} to {t ? t.j[1] : "…"}. Researchers later found that this one rule
              acts like a correction of the risk table. The cloud of chapter 5 had this rule all along.
            </p>
          </Step>
          <Step label="Rule 2: a cap per stock">
            <p>
              No stock gets more than a quarter of the money. A high forecast is often part noise. A cap limits the
              damage from one bad guess.
            </p>
            <p>
              Jumpiness: {t ? t.j[2] : "…"}. Drag the cap and watch the outlines and the number. A result that holds
              only at one exact cap is not a result.
            </p>
          </Step>
          <Step label="Fix the inputs: the forecast">
            <p>
              A player hits .600 in their first 10 at-bats. A scout does not believe it, and pulls the estimate toward
              the league average.
            </p>
            <p>
              Do the same with the forecasts. Your stocks were picked <em>because</em> they went up: their past returns
              run from {t ? t.retLo : "…"} to {t ? t.retHi : "…"} a year. Part of that is luck. At 50% trust, each
              forecast moves halfway to the average. At 0%, every stock gets the same forecast, and the optimizer looks
              only at risk.
            </p>
            <p>Jumpiness: {t ? t.j[3] : "…"}.</p>
          </Step>
          <Step label="A small fix: the risk table">
            <p>
              The same idea works on the risk table: pull each estimate toward a simple, boring target, here the same
              correlation for every pair. The data picks how hard to pull: {t ? t.delta : "…"} of the way.
            </p>
            <p>
              With about {t ? t.perStock : "…"} days of data for each stock, the risk table is already good, so the bars
              move only a little. That is the point: <em>risk is easier to measure than return.</em>
            </p>
          </Step>
          <Step label="The price of taming">
            <p>
              Each rule made the score on paper a little worse, from {t ? t.s[0] : "…"} to {t ? t.s[4] : "…"}. Each rule
              made the plan much steadier, from {t ? t.j[0] : "…"} to {t ? t.j[4] : "…"}. On new data, a steady plan
              usually does better than a plan fitted to noise.
            </p>
            <p>
              This project tested a tamed optimizer on 85 periods. It beat equal weight in about 60% of them, but the
              margin was within luck, and the momentum effect explained about 40% of it. The project&rsquo;s own
              version lowers each forecast by its uncertainty: a stricter scout for the stocks that swing the most.
            </p>
            <p>
              Press <strong>use this mix</strong> to take the tamed mix into the next chapter.
            </p>
          </Step>
        </Scrolly>
      </Chapter>
    </div>
  );
}
