"use client";

// Chapter 2: the best mix. First the covariance matrix (how the stocks move
// together), then the cloud of 10,000 random mixes, its efficient frontier
// and the maximum Sharpe star.

import { Chapter, Scrolly, Step } from "@/components/scrolly";
import { HeatmapPane } from "../04-together/HeatmapPane";
import { FrontierPane } from "../05-frontier/FrontierPane";

// The steps of the old frontier chapter that each new step shows.
const FRONTIER_STEPS = [2, 3, 4];

export function MixChapter() {
  return (
    <Chapter
      id="ch-02"
      number={2}
      title={
        <>
          The best <em>mix</em>
        </>
      }
      intro="Markowitz's idea: for any level of risk, there is one mix of your stocks with the highest expected return. The key is how the stocks move together."
    >
      <Scrolly paneLabel="Correlation and covariance matrix" pane={(step) => <HeatmapPane step={step} />}>
        <Step label="Every pair">
          <p>
            Each cell is one pair of your stocks. <em>Clay</em>: the two rise and fall together. <em>Green</em>: when one
            falls, the other often does not. Pale: no link.
          </p>
          <p>Mixing stocks that do not move together is how a portfolio gets calmer than its parts.</p>
        </Step>
        <Step label="Twins">
          <p>
            The outlined cell is your <strong>most alike pair</strong>. Holding both is close to holding one stock twice.
          </p>
        </Step>
        <Step label="Opposites">
          <p>
            The second outline is your <strong>least alike pair</strong>. Most of the calm in your mix comes from pairs
            like this one.
          </p>
        </Step>
        <Step label="Covariance">
          <p>
            The optimizer uses the <em>covariance</em>: the correlation times the two volatilities. It holds both how much
            each stock swings and how the swings line up. This table is the part of Markowitz that the data measures well.
          </p>
        </Step>
      </Scrolly>

      <Scrolly paneLabel="Monte Carlo portfolio cloud" pane={(s) => <FrontierPane step={FRONTIER_STEPS[s] ?? 4} />}>
        <Step label="Ten thousand darts">
          <p>
            Give each stock a random share of the money and plot the mix: risk across, expected return up. Do it 10,000
            times. Darker green means more return for each unit of risk (the Sharpe ratio).
          </p>
        </Step>
        <Step label="The edge">
          <p>
            The cloud has a hard upper-left edge: the <em>efficient frontier</em>. No mix beats it. Below the edge, you take
            risk for nothing.
          </p>
        </Step>
        <Step label="The star">
          <p>
            ★ is the <strong>maximum Sharpe</strong> mix: the most return for each unit of risk. ▲ is the calmest mix, ■
            puts the same amount in each stock. Click any marker or dot to see its weights.
          </p>
          <p>
            This is the optimal mix <em>if your forecasts are right</em>. The next chapter asks what happens when they are a
            little wrong.
          </p>
        </Step>
      </Scrolly>
    </Chapter>
  );
}
