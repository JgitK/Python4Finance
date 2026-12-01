"use client";

// Chapter 1: find the candidates. Momentum picks what to buy: the stocks
// with the highest return over a window, the best few of each sector. The
// Ichimoku chart is a second look at the timing. It never removes a stock
// (D27).

import { Chapter, Scrolly, Step } from "@/components/scrolly";
import { PickPane } from "../01-pick";
import { IchimokuPane } from "../02-ichimoku";

// The steps of the old chapters that each new step shows.
const PICK_STEPS = [1, 2, 4];
const ICHIMOKU_STEPS = [1, 2, 4];

export function FindChapter() {
  return (
    <Chapter
      id="ch-01"
      number={1}
      title={
        <>
          Find the <em>candidates</em>
        </>
      }
      intro="Markowitz needs an idea first: a list of stocks you think will do well. Here the idea is momentum. Stocks that went up for months tend to keep going for a while."
    >
      <Scrolly pane={(s) => <PickPane step={PICK_STEPS[s] ?? 4} />} paneLabel="Leaders chart">
        <Step label="What went up">
          <p>
            Each row is a sector. Each dot is one of its five best stocks, placed by how much it went up over the window.
          </p>
          <p>
            Change the window at the top of the pane: 1 month, 6 months, 1 year or 2 years. Every window is calculated again
            each trading day. From 6 months to a year, winners tend to keep winning (momentum). Over one month, or over two
            years, they tend to fall back.
          </p>
        </Step>
        <Step label="Luck or skill?">
          <p>
            A big return can be partly luck. The thin line is the range the true return probably sits in. It is wide. Keep
            this in mind: chapter 4 deals with it.
          </p>
        </Step>
        <Step label="Your turn">
          <p>
            Click 6 to 12 stocks, spread across the sectors. Not sure? Press <em>Pick for me</em> for the best stock of each
            sector. A dashed ring marks a stock that led its sector on both 6 months and 1 year.
          </p>
        </Step>
      </Scrolly>

      <Scrolly pane={(s) => <IchimokuPane step={ICHIMOKU_STEPS[s] ?? 4} />} paneLabel="Ichimoku chart">
        <Step label="Is now a good time?">
          <p>
            A good stock can still be a bad moment to buy. The Ichimoku chart reads the trend of one pick. Use the tabs to
            switch stocks.
          </p>
          <p>
            The <strong>fast line</strong> (9 days) and the <strong>slow line</strong> (26 days): fast above slow means the
            trend is up.
          </p>
        </Step>
        <Step label="The cloud">
          <p>
            The cloud is drawn 26 days ahead. Price above the cloud: the trend is up, and the cloud is a floor. Price below:
            the cloud is a ceiling.
          </p>
        </Step>
        <Step label="Your call">
          <p>
            The score counts three yes-or-no signals. Read it as a second look for timing, not as a rule. In this
            project&rsquo;s tests, Ichimoku used as a filter lowered the results, so the page never removes a stock for you.
            If you do not like a chart, remove the stock yourself.
          </p>
        </Step>
      </Scrolly>
    </Chapter>
  );
}
