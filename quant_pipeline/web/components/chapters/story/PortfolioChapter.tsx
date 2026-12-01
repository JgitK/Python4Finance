"use client";

// Chapter 5: your portfolio. The tamed mix as weights, dollars or shares,
// with whole or fractional shares, and a short honest ending.

import { Chapter, Scrolly, Step } from "@/components/scrolly";
import { useStore } from "@/lib/store";
import { dollars, num } from "@/lib/theme";
import { AllocationPane } from "../06-money/AllocationPane";

// The steps of the old money chapter that each new step shows.
const MONEY_STEPS = [0, 3, 4, 4];

export function PortfolioChapter() {
  const { amount, data } = useStore();
  const card = data?.scorecard;
  const row = (name: string) => card?.rows.find((r) => r.name === name)?.meanSharpe ?? null;
  const opt = row("Optimizer");
  const eq = row("Equal weight");
  const spy = row("SPY");
  return (
    <Chapter
      id="ch-05"
      number={5}
      title={
        <>
          Your <em>portfolio</em>
        </>
      }
      intro="The tamed mix of your stocks, turned into something a broker can take."
    >
      <Scrolly pane={(s) => <AllocationPane step={MONEY_STEPS[s] ?? 4} />} paneLabel="Allocation of the money">
        <Step label="The weights">
          <p>
            Here is the tamed mix of chapter 4. Each bar is one stock, coloured by sector. The switch above the bars also
            shows max Sharpe, the calmest mix and equal weight, to compare.
          </p>
        </Step>
        <Step label="Dollars and shares">
          <p>
            Use the switch at the top of the pane for <strong>weights</strong>, <strong>dollars</strong> or{" "}
            <strong>shares</strong> of your {dollars(amount)}.
          </p>
          <p>
            With <em>whole shares</em>, some cash is left over, and a stock whose one share costs more than its target drops
            out. Tick <strong>fractional shares</strong> to buy any slice instead.
          </p>
        </Step>
        <Step label="The plan">
          <p>
            The same plan as a table, with a button to copy it as CSV. It is a plan, not an order: prices move before you
            trade.
          </p>
        </Step>
        <Step label="How much to trust it">
          <p>
            This is the best mix <em>for your guesses</em>, built so it does not fall apart when they are a little wrong. It
            is not a promise to beat the market.
          </p>
          {opt != null && eq != null && spy != null ? (
            <p>
              The project tested its optimizer on {card?.windows} periods of {card?.holdDays} days. Mean Sharpe ratio: the
              optimizer {num(opt, 2)}, an equal split of the same stocks {num(eq, 2)}, and SPY {num(spy, 2)}. A tamed
              version did better than the equal split in about 60% of the periods, but the gap was within luck.
            </p>
          ) : null}
          <p>
            So: trust the risk side of Markowitz, doubt the forecasts, spread across sectors, and treat equal weight as the
            bar to beat.
          </p>
        </Step>
      </Scrolly>
    </Chapter>
  );
}
