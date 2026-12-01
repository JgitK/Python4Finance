"use client";

// Chapters 3 and 4 of the page.
//   3 "It's fragile": the optimizer with no rules, and the shake of the data.
//   4 "Tame it": no short selling, a cap per stock, and a pull of each
//     forecast toward the average by its own uncertainty.
// Both chapters show TamePane. Their steps run on as one list (helpers.ts):
// chapter 3 has the steps 0 and 1, chapter 4 the steps 2 to 5.

import { useMemo, useRef } from "react";
import { Chapter, Scrolly, Step } from "@/components/scrolly";
import { useStore } from "@/lib/store";
import { dollars, num, pct } from "@/lib/theme";
import { biggestMove } from "./helpers";
import { useStepSync, useTameModel } from "./model";
import { TamePane } from "./TamePane";

const minus = (s: string) => s.replace("-", "−");

/** The numbers of the text. They come from the presets, so the text does not move with the controls. */
function useText() {
  const model = useTameModel();
  const { stats } = useStore();
  return useMemo(() => {
    if (!model) return null;
    const [free, , , pulled] = model.ladder;
    const keep = pulled.keep ?? [];
    let lo = 0;
    let hi = 0;
    keep.forEach((k, i) => {
      if (k < keep[lo]) lo = i;
      if (k > keep[hi]) hi = i;
    });
    const returns = stats ? stats.annualReturn : [];
    return {
      n: model.tickers.length,
      gross: dollars(free.gross, 2),
      shorts: free.weights.filter((w) => w < -0.005).length,
      move: biggestMove(model.tickers, free.weights, free.shaken),
      months: Math.max(1, Math.round(model.days / 21)),
      j: model.ladder.map((r) => num(r.jumpiness, 2)),
      s: model.ladder.map((r) => num(r.performance.sharpe, 2)),
      retLo: minus(pct(Math.min(...returns), 0)),
      retHi: pct(Math.max(...returns), 0),
      unsure: keep.length ? { ticker: model.tickers[lo], keep: pct(keep[lo], 0) } : null,
      sure: keep.length ? { ticker: model.tickers[hi], keep: pct(keep[hi], 0) } : null,
    };
  }, [model, stats]);
}

export function FragileChapter() {
  const section = useRef<HTMLDivElement>(null);
  const onStepChange = useStepSync(section, 0);
  const model = useTameModel();
  const t = useText();
  const dots = "…";
  return (
    <div ref={section}>
      <Chapter
        id="ch-03"
        number={3}
        title={
          <>
            It&rsquo;s <em>fragile</em>
          </>
        }
        intro="Every dart of chapter 2 had one hidden rule: no bets against a stock. Now a real optimizer takes over, with no rules at all."
      >
        <Scrolly paneLabel="The optimizer with no rules" onStepChange={onStepChange} pane={(step) => <TamePane step={step} model={model} />}>
          <Step label="Off the leash">
            <p>
              With no rules, the optimizer may <em>sell stocks it does not own</em> (a short sale) and use that cash to buy
              more of the others.
              {t
                ? t.shorts > 0
                  ? ` Here it shorts ${t.shorts} of your ${t.n} stocks and bets ${t.gross} for each dollar you have.`
                  : " For this basket it keeps every weight above zero, but nothing stops it from borrowing."
                : null}
            </p>
            <p>On paper this is the best mix of all: a Sharpe ratio of {t ? t.s[0] : dots}.</p>
          </Step>
          <Step label="Shake the data">
            <p>
              Press <strong>shake the data</strong>. It removes the last month of {t ? t.months : dots} and asks again. The
              dashed outlines show the answer without that month.
            </p>
            {t && t.move ? (
              <p>
                {t.move.ticker} goes from {minus(pct(t.move.from, 0))} to {minus(pct(t.move.to, 0))}. The{" "}
                <em>jumpiness</em> is {t.j[0]}: that much of the portfolio changes for one month of news.
              </p>
            ) : null}
            <p>
              The optimizer believes every number you give it. A lucky past return looks like a great stock, so it bets
              big on the luck.
            </p>
          </Step>
        </Scrolly>
      </Chapter>
    </div>
  );
}

export function TameChapter() {
  const section = useRef<HTMLDivElement>(null);
  const onStepChange = useStepSync(section, 2);
  const model = useTameModel();
  const t = useText();
  const dots = "…";
  return (
    <div ref={section}>
      <Chapter
        id="ch-04"
        number={4}
        title={
          <>
            Tame <em>it</em>
          </>
        }
        intro="Two limits on the weights, and one fix to the forecasts. Each one makes the plan a little worse on paper and much steadier."
      >
        <Scrolly paneLabel="The optimizer with rules" onStepChange={onStepChange} pane={(step) => <TamePane step={step + 2} model={model} />}>
          <Step label="Limit 1: no borrowing">
            <p>
              Short selling goes off. You can only spend the money you have. Like bumpers in a bowling lane, the rule does
              not aim the ball. It stops the worst throws.
            </p>
            <p>
              Jumpiness falls from {t ? t.j[0] : dots} to {t ? t.j[1] : dots}.
            </p>
          </Step>
          <Step label="Limit 2: a cap per stock">
            <p>
              No stock gets more than a quarter of the money. A high forecast is partly noise, so a cap limits the damage of
              one bad guess. Drag the cap and watch the jumpiness ({t ? t.j[2] : dots} at 25%).
            </p>
          </Step>
          <Step label="Pull to the mean">
            <p>
              Your stocks were picked <em>because</em> they went up: their past returns run from {t ? t.retLo : dots} to{" "}
              {t ? t.retHi : dots} a year. Part of that is luck. So each forecast moves toward the average of the group.
            </p>
            <p>
              The less sure we are about a stock, the harder we pull. A stock that swings a lot has a very uncertain
              average.
              {t && t.unsure && t.sure
                ? ` Here ${t.unsure.ticker} keeps only ${t.unsure.keep} of its lead, and the steadier ${t.sure.ticker} keeps ${t.sure.keep}.`
                : null}
            </p>
            <p>
              The <strong>forecast trust</strong> slider sets how hard. At 0%, every stock gets the same forecast. At 100%,
              the past returns are taken as facts.
            </p>
          </Step>
          <Step label="The price of taming">
            <p>
              The score on paper fell a little, from {t ? t.s[0] : dots} to {t ? t.s[3] : dots}. The jumpiness fell a lot,
              from {t ? t.j[0] : dots} to {t ? t.j[3] : dots}. A plan that does not change with every month of news is a
              plan you can actually follow.
            </p>
            <p>
              Press <strong>use this mix</strong> to take it to chapter 5.
            </p>
          </Step>
        </Scrolly>
      </Chapter>
    </div>
  );
}
