# Chapter: Taming Markowitz

Status: built, 2026-11-30. The code is in
`web/components/chapters/05b-tame/`, `web/lib/portfolio.ts` and
`quant/shrinkage.py`. "Build notes" at the end of this file lists where
the build differs from the brief. This file was the brief for the build. It adds to `docs/web_plan.md`. Read that
file first. It follows the "Break" and "Tame" steps of the research
handoff of 2026-11-12.

## The aim

Chapter 5 shows the cloud of random mixes. Every dot in the cloud is
long-only, so the reader never sees the optimizer fail. This chapter
shows two things:

1. **Break.** With no rules, the optimizer bets with borrowed money, and
   its weights jump when the data changes a little.
2. **Tame.** Four fixes, one at a time: no short selling, a cap per
   stock, shrinkage of the forecast, and shrinkage of the covariance.
   Each fix lowers the in-sample Sharpe ratio a little and makes the
   weights much steadier.

The main lesson: **a tamed result looks worse on paper and is more
stable.** The page must say this clearly, because a reader expects each
"fix" to raise the score.

An analogy for the page: a new driver in a fast car. With no rules,
the driver steers hard at every small bump in the road. The rules (a
speed limit, lane bumpers, a cautious instructor) make each trip a
little slower, and they stop the crashes.

## Where it goes

Between chapter 5 (the frontier) and chapter 6 (the money).

- Folder: `web/components/chapters/05b-tame/`. The display number is 6.
  The money chapter shows 7 and the trust chapter shows 8. Do not rename
  the old folders. Change only the `number` prop.
- `app/page.tsx`: add `<TameChapter />` after `<FrontierChapter />`.

## The evidence

The numbers below come from the default basket of the page
(`makeDefaultBasket`: the rank-1 stock of the 8 sectors whose 1Y leader
went up most: HAS, TGT, APA, MRNA, EXPD, SNDK, NUE, HST), 430 aligned
days, the data of 2026-10-30, and a risk-free rate of 4.5%. The page's
own math (`tameReport` in `web/lib/portfolio.ts`) calculated them. The
tests check that math against SciPy (SLSQP). The numbers are an
illustration for one basket on one date. They are not a test result.
The page calculates its own numbers for the basket of the reader.

The first draft of this file used a different basket by mistake (ECHO
and CPAY in place of NUE and HST). It showed the same pattern: Sharpe
3.04 to 2.38, jumpiness 0.71 to 0.15.

"Jumpiness" is the sum of |change in weight| when the last 21 trading
days (one month) are removed from the data. 0 means no change. 2 means
a full change of the portfolio. The page uses the name "jumpiness". A
tooltip gives the finance term: "the turnover that one month of new
data causes".

| Step | Weights (HAS TGT APA MRNA EXPD SNDK NUE HST) | Return | Vol | Sharpe | Gross | Max weight | Jumpiness |
|---|---|---|---|---|---|---|---|
| 1. No rules | +37 **−32** +27 +12 +23 +36 +27 **−30** | 158% | 53% | 2.90 | 2.25 | 37% | **1.02** |
| 2. Long only | +18 0 +20 +9 +10 +30 +12 0 | 126% | 43% | 2.82 | 1.00 | 30% | 0.48 |
| 3. Cap 25% | +19 0 +19 +8 +14 +25 +15 0 | 113% | 39% | 2.81 | 1.00 | 25% | 0.29 |
| 4. + forecast trust 50% | +17 +4 +11 +3 +25 +8 +18 +14 | 65% | 26% | 2.35 | 1.00 | 25% | 0.15 |
| 5. + Ledoit-Wolf covariance (δ = 0.16) | +17 +4 +10 +2 +25 +8 +17 +17 | 62% | 25% | 2.27 | 1.00 | 25% | 0.15 |
| Equal weight | 12.5 each | 85% | 33% | 2.43 | 1.00 | 12.5% | 0 |

What the table says:

- **The break is real but small for 8 stocks.** Gross exposure 2.25
  means $2.25 of positions for each $1 of the reader's money. Boyd et
  al. (2024) see a leverage of 9.3 with 74 stocks. More stocks give the
  optimizer more errors to use.
- **One month of data moves HAS from 37% to 9%** in the no-rules step.
  This is the best single picture of "error maximization" (Michaud,
  1989).
- **No short selling does the most work.** It halves the jumpiness
  (1.02 to 0.48). This
  agrees with Jagannathan and Ma (2003): a no-short rule acts like a
  shrinkage of the covariance.
- **The forecast is the weak input.** The 1Y returns of the basket are
  16% to 257% a year. These stocks were selected for a high past
  return, so their estimates are too high (selection bias). A lower
  trust in the forecast is the largest change of the weights after the
  long-only rule. So the forecast step comes before the covariance step.
- **The covariance shrinkage changes little here.** 430 days for 8 stocks
  is 54 days for each stock, so the sample covariance is already good.
  On this basket it does not change the jumpiness to two decimals.
  The page must say this. It is the lesson of chapter 8 (trust the
  covariance more than the return).
- **Use the constant-correlation target.** A test on the first draft
  basket with the scaled-identity target (the target that scikit-learn uses) gave
  δ = 0.75 and moved MRNA (vol 154%) from 9% to 18%. That target pulls
  each variance toward the average, so a very volatile stock seems
  calmer. The constant-correlation target of Ledoit and Wolf (2004,
  "Honey, I shrunk...") keeps each variance and shrinks only the
  correlations.

## The pane

Title bar: `weights.svg`. One horizontal bar for each stock of the
basket, in the order of `stats.tickers`. The axis has a center line at
0%.

- A long weight goes right in the sector color. A short weight goes
  left in loss clay (`#B5553C`) with a minus sign in the label. Do not
  use color alone.
- A ghost bar (stone, 40% opacity) shows the weights of the step before,
  so the reader sees each change.
- A dashed vertical line at the cap, when the cap is on.
- Under the bars, a readout row in mono: `Sharpe on paper 2.90 · bets
  $2.25 per $1 · max 37% · jumpiness 1.02`.
- Under the readout, a small "ladder" chart that is filled in as the
  reader scrolls: one dot for each step on two small axes, in-sample
  Sharpe and jumpiness. The reader sees one line go down a little and
  the other go down a lot.
- Width 390px: the bars and the readout stack. The ladder goes under
  them.

## The controls

The controls sit in the pane footer and work at every step. Each step
sets the controls to its own state when it becomes active. After that,
the reader can change them.

| Control | Type | Range | Default |
|---|---|---|---|
| Allow short selling | toggle | on / off | on in step 1, off from step 3 |
| Cap per stock | slider | 10% to 50%, step 5%, and "none" | none until step 4, then 25% |
| How much do you trust the forecast? | slider | 0% to 100%, step 10% | 100% until step 5, then 50% |
| Shrink the covariance | toggle | on / off | off until step 6 |
| Shake the data | button | removes the last 21 days for 1.5 s, then puts them back | |
| Use this mix | button | sets `selectedPortfolio` to `"tamed"` | |

The cap slider has a floor: the cap cannot be below 1/n, because then
no portfolio can sum to 100%. Show the floor on the slider.

## The steps

The page text is plain English with analogies. The numbers in the text
come from the store, not from the table above.

1. **"Let the optimizer off the leash."** The weights of the no-rules
   max Sharpe mix. "With no rules, the optimizer may sell stocks it does
   not own (a short sale) and use that cash to buy more of the others.
   It bets $2.25 for each dollar you have." The short bars grow left.
2. **"Shake the data."** The button pulses. One press removes the last
   month. The bars jump, and the readout shows the jumpiness. "We
   removed one month of 20. HAS went from 37% to 9%. The optimizer does
   not find the best stocks. It finds the largest errors in our guesses
   and bets on them. Researchers call it an *error maximizer*."
3. **"Rule 1: no short selling."** Shorts go off. The left bars shrink
   to 0. "This is a bumper in a bowling lane. It does not aim the ball.
   It stops the worst throws. Researchers later found that this one rule
   acts like a correction of the risk table."
4. **"Rule 2: a cap per stock."** The cap goes to 25%, and the line
   draws in. "No stock gets more than a quarter of the money. A high
   forecast is often part noise. A cap limits the damage from one bad
   guess. Drag the cap and watch the jumpiness."
5. **"Fix the inputs: the forecast."** The trust slider goes to 50%.
   "A player hits .600 in their first 10 at-bats. A scout does not
   believe it. The scout pulls the estimate toward the league average.
   Do the same with the forecasts: these stocks were picked *because*
   they went up, so their past returns are too good." At 0% trust, every
   stock has the same forecast, and the optimizer looks only at risk.
   Label that end "risk only (minimum variance)".
6. **"A small fix: the risk table."** A short step. The covariance
   shrinkage goes on. Show δ. "The same idea works on the risk table:
   pull each estimate toward a simple, boring target, here the same
   correlation for every pair. With 54 days of data for each stock, the
   risk table is already good, so the bars move only a little. That is
   the point: risk is easier to measure than return." The text uses the
   real δ and the days for each stock.
7. **"The price of taming."** The ladder chart is complete. "Each rule
   made the paper score a little worse, from 2.90 to 2.27. Each rule
   made the plan much steadier, from 1.02 to 0.15. On new data, a
   steady plan usually does better than a plan fitted to noise. This
   project tested a tamed optimizer on 85 periods: it beat equal weight
   in about 60% of them, but the margin was within luck, and momentum
   explained about 40% of it (D36)." The "Use this mix" button shows.
   One sentence names the method of D36: "The project's own version
   lowers each forecast by its uncertainty, a stricter scout for the
   stocks that swing the most."

## The math (`web/lib/portfolio.ts`)

Pure functions with Vitest tests. TDD: the test first, see it fail, then
the code. After a pass, break the code and see a test fail.

- `solveLinear(A, b)`: Gaussian elimination with partial pivoting.
  Throws when the matrix is singular.
- `maxSharpeFree(mean, cov, riskFree)`: w ∝ Σ⁻¹(μ − r), divided by its
  sum. Returns null when the sum is not clearly above 0.
  `minVarianceFree(cov)` is the fallback.
- `projectBoxSimplex(v, lo, hi)`: the nearest point to v with each
  weight in [lo, hi] and a sum of 1. lo < 0 allows shorts. The code
  finds the shift τ exactly, between two breakpoints of the piecewise
  linear sum (not by bisection), because the solver calls it thousands
  of times.
- `maxSharpeBounded(mean, cov, riskFree, lo, hi)`: projected gradient
  ascent on the Sharpe ratio, with a step that grows after a good step
  and halves after a bad one. It starts at 1/n, or at the highest-return
  mix when 1/n does not beat cash. When no mix in the box beats cash, it
  returns `minVarianceBounded` and a flag.
- `ledoitWolfConstantCorrelation(rows)`: returns `{ delta, cov }`, from
  Ledoit and Wolf (2004), with δ clipped to [0, 1]. The test fixture is
  the same 30 × 4 table as `tests/test_shrinkage.py` (δ = 0.394), so the
  page and the pipeline agree.
- The solver tests compare with SciPy SLSQP (30 starts) on two sets of
  annual inputs: one where the free solution is long-only, and one where
  it shorts heavily.
- `shrinkMean(mean, trust)`: trust × mean + (1 − trust) × the mean of
  the means.
- `weightJumpiness(rows, settings, dropDays = 21)`: the sum of
  |Δw| between the full data and the data without the last `dropDays`
  rows.
- `tameWeights(rows, settings, riskFreeDaily)`: one entry point.
  `settings` is
  `{ shorts: boolean; cap: number | null; shrinkCov: boolean; trust: number }`.
  A cap below 1/n is raised to 1/n.
- `tameReport(rows, settings, options)`: the weights, the weights
  without the last month, the performance, the gross exposure, the
  maximum weight, the jumpiness and δ. The performance always uses the
  raw sample mean and covariance: it is the score "on paper".

The store keeps `tame: TameSettings` and adds `"tamed"` to
`PortfolioKey`, so chapters 7 and 8 can use the tamed mix. Shorts are
not allowed in the money chapter: if the reader selects "Use this mix"
while shorts are on, the button is disabled with the note "Turn off
short selling first: the money plan buys shares only."

No new JSON file is necessary. The chapter uses `returns.json` and
`meta.json`.

## The math in the pipeline (`quant/`)

The other functions of `portfolio.ts` follow `quant/`. Do the same here.

- `quant/shrinkage.py`: `ledoit_wolf_constant_correlation(returns)`
  returns `(delta, cov)`. Do not use scikit-learn `LedoitWolf`: it uses
  the scaled-identity target (see the evidence above).
- `tests/test_shrinkage.py`: TDD, as for the other modules. It checks
  the vector code against a separate version with plain loops, the
  diagonal, the range of δ, the n − 1 scale, and the δ of the fixture.
  δ is 0.208 on the first draft basket and 0.164 on the default basket.
- This function changes no default of the pipeline. A decision entry
  (D37) records it when it is used in a backtest.

## What the chapter does not do

- It does not solve the true frontier with a convex solver. The handoff
  lists that as a separate item for chapter 5.
- It does not show a risk target next to max Sharpe. That is a separate
  item.
- It does not show leverage costs, borrowing costs or market impact.
- It does not claim that the tamed mix beats equal weight. D36 says the
  gain is not proven.

## Decisions made on the draft (2026-11-30)

The user agreed to these four points.

1. **The name is "jumpiness".** It is plain. A tooltip gives the finance
   term.
2. **The pipeline gets the same Ledoit-Wolf function** in `quant/`, so
   the page and the pipeline agree.
3. **The forecast step comes before the covariance step.** It has the
   larger effect. The covariance step is short and says why it changes
   little.
4. **The page keeps the trust slider.** The robust objective of D36 is
   closer to the pipeline, but it is harder to explain. Step 7 names it
   in one sentence.

## Done means

- `npx vitest run` and `npm run build` pass in `web/`.
- `pytest` passes in `quant_pipeline/` with `tests/test_shrinkage.py`.
- With the default basket, the chapter shows short weights in step 1
  and a jumpiness that falls from step 1 to step 6.
- A change of the basket in the tray updates the chapter.
- The page works at 390px and 1440px wide. `prefers-reduced-motion`
  shows the end state with no transition.
- No console error.

## Build notes (2026-11-30)

Where the build differs from the brief above:

- **Two sets of settings in the store.** `tame` holds the live controls.
  `tamedSettings` holds the settings of the "tamed mix" of chapter 7. Only
  "use this mix" changes `tamedSettings`. Without this, a reader who
  scrolls back up through the chapter would reset the tamed mix to "no
  rules" without knowing it. The default of both is the last preset.
- **The steps set the controls only while the chapter is on the screen.**
  The Scrolly reports only a change of step, so the chapter also sets the
  controls of the active step when it comes into view (an
  IntersectionObserver). A menu jump past the chapter changes nothing.
- **The ghost** is a dashed outline, not a bar at 40% opacity. At step 2
  (shake) it shows the weights without the last month. At the other
  steps it shows the weights before the last change of the controls.
- **The controls sit at the top of the pane body**, not in the footer.
  The footer holds the legend and "use this mix".
- **On a phone** (≤ 940px) the pane is short. The ladder shows only at
  the last step, in place of the bars.
- **IDs.** The new section is `#ch-tame`. The money and trust chapters
  keep `#ch-06` and `#ch-07`, so old links still work. The menu bar and
  the itinerary of the opening list the new chapter.
- **Jumpiness** of step 4 on the first draft basket is 0.17 on the page
  and 0.16 with SciPy. The two solvers stop at slightly different points.

Checks: `pytest` 386 passed and 40 skipped (no warehouse in the build
container). Vitest 131 passed. `tsc --noEmit` and `npm run build` pass.
A Playwright pass at 1440 × 900 and 390 × 844 stepped through the
chapter, pressed "shake the data" and "use this mix", and found no
console error and no sideways scroll. Mutation checks: 7 in Python (6
caught; the 7th was an equal sum, and the code now uses the simpler
form) and 10 in TypeScript (10 caught).
