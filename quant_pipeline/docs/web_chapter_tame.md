# Chapter draft: Taming Markowitz

Status: draft, 2026-11-30. Not built. This file is the brief for the
agent that builds the chapter. It adds to `docs/web_plan.md`. Read that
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

## The evidence for the draft

The numbers below come from the default basket (the top 1Y stock of 8
sectors: ECHO, HAS, TGT, APA, CPAY, MRNA, EXPD, SNDK), 430 aligned days,
the data of 2026-10-30, and a risk-free rate of 4.5%. A scratch Python
script (NumPy and SciPy SLSQP) calculated them. They are an
illustration for one basket on one date. They are not a test result.
The page calculates its own numbers for the basket of the reader.

"Jumpiness" is the sum of |change in weight| when the last 21 trading
days (one month) are removed from the data. 0 means no change. 2 means
a full change of the portfolio. The page uses the name "jumpiness". A
tooltip gives the finance term: "the turnover that one month of new
data causes".

| Step | Weights (ECHO HAS TGT APA CPAY MRNA EXPD SNDK) | Return | Vol | Sharpe | Gross | Max weight | Jumpiness |
|---|---|---|---|---|---|---|---|
| 1. No rules | +16 +41 **−27** +33 **−42** +12 +30 +35 | 173% | 56% | 3.04 | 2.37 | 42% | **0.71** |
| 2. Long only | +12 +18 0 +22 0 +9 +10 +29 | 130% | 43% | 2.90 | 1.00 | 29% | 0.41 |
| 3. Cap 25% | +11 +20 0 +21 0 +8 +15 +25 | 119% | 40% | 2.89 | 1.00 | 25% | 0.23 |
| 4. + forecast trust 50% | +7 +25 +14 +16 0 +3 +25 +10 | 72% | 27% | 2.47 | 1.00 | 25% | 0.16 |
| 5. + Ledoit-Wolf covariance (δ = 0.21) | +6 +25 +15 +15 +3 +3 +25 +9 | 68% | 27% | 2.38 | 1.00 | 25% | 0.15 |
| Equal weight | 12.5 each | 91% | 35% | 2.45 | 1.00 | 12.5% | 0 |

What the table says:

- **The break is real but small for 8 stocks.** Gross exposure 2.37
  means $2.37 of positions for each $1 of the reader's money. Boyd et
  al. (2024) see a leverage of 9.3 with 74 stocks. More stocks give the
  optimizer more errors to use.
- **One month of data moves HAS from 41% to 10%** in the no-rules step.
  This is the best single picture of "error maximization" (Michaud,
  1989).
- **No short selling does the most work.** It halves the jumpiness. This
  agrees with Jagannathan and Ma (2003): a no-short rule acts like a
  shrinkage of the covariance.
- **The forecast is the weak input.** The 1Y returns of the basket are
  12% to 257% a year. These stocks were selected for a high past
  return, so their estimates are too high (selection bias). A lower
  trust in the forecast is the largest change of the weights after the
  long-only rule. So the forecast step comes before the covariance step.
- **The covariance shrinkage changes little here.** 430 days for 8 stocks
  is 54 days for each stock, so the sample covariance is already good.
  The page must say this. It is the lesson of chapter 8 (trust the
  covariance more than the return).
- **Use the constant-correlation target.** A test with the
  scaled-identity target (the target that scikit-learn uses) gave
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
- Under the bars, a readout row in mono: `Sharpe 3.04 · gross 2.37 ·
  max 42% · jumpiness 0.71`.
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
   It bets $2.37 for each dollar you have." The short bars grow left.
2. **"Shake the data."** The button pulses. One press removes the last
   month. The bars jump, and the readout shows the jumpiness. "We
   removed one month of 20. HAS went from 41% to 10%. The optimizer does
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
   made the paper score a little worse, from 3.04 to 2.38. Each rule
   made the plan much steadier, from 0.71 to 0.15. On new data, a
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
- `maxSharpeFree(meanDaily, covDaily, riskFreeDaily)`: w ∝ Σ⁻¹(μ − r),
  divided by its sum. Throws, or returns null, when the sum is near 0.
  Test: two uncorrelated assets with a known answer.
- `projectCappedSimplex(v, cap)`: the nearest point to v with each
  weight in [0, cap] and a sum of 1. Find a shift τ by bisection so that
  Σ clip(vᵢ − τ, 0, cap) = 1. Test: the result sums to 1, each weight is
  in range, and a point already in the set does not move.
- `maxSharpeBounded(meanDaily, covDaily, riskFreeDaily, cap)`: projected
  gradient ascent on the Sharpe ratio, from 1/n, with
  `projectCappedSimplex`. Stop when the change is below 1e-10 or after
  5,000 steps. For n ≤ 12 this is fast. Test: the weights of steps 2
  and 3 of the table above, to 0.01, on a fixture of the default basket.
  When the best excess return is not above 0, return the minimum
  variance mix and a flag.
- `ledoitWolfConstantCorrelation(rows)`: returns `{ delta, cov }`, from
  Ledoit and Wolf (2004), with δ clipped to [0, 1]. Test: the diagonal
  does not change, δ is in [0, 1], and δ = 0.208 on the fixture. The
  fixture comes from the Python function below, so the page and the
  pipeline agree.
- `shrinkMean(mean, trust)`: trust × mean + (1 − trust) × the mean of
  the means.
- `weightJumpiness(rows, settings, dropDays = 21)`: the sum of
  |Δw| between the full data and the data without the last `dropDays`
  rows.
- `tameWeights(rows, settings)`: one entry point. `settings` is
  `{ shorts: boolean; cap: number | null; shrinkCov: boolean; trust: number }`.
  It returns the weights, the performance, the gross exposure, the
  maximum weight and the jumpiness.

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
- `tests/test_shrinkage.py`: TDD, as for the other modules. Test the
  diagonal, the range of δ, a case with a known δ, and δ = 0.208 on the
  default basket.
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
