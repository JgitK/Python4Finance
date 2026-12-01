// The portfolio math of the page. Pure functions. No DOM.
//
// These functions follow quant/optimize.py and quant/allocate.py, so the
// page and the pipeline give the same answers:
// - sample covariance (divide by n - 1), as pandas DataFrame.cov()
// - annual values: multiply the daily mean by 252, the daily variance by 252
// - risk-free rate 0.045
// - random weights: uniform numbers divided by their sum (random_weights)
//
// The random source is mulberry32, not numpy. Thus the clouds have the same
// method but not the same points as the Python run.

import type { Returns } from "./types";

export const TRADING_DAYS = 252;
export const RISK_FREE = 0.045;
export const DEFAULT_SEED = 42;

// ─── Returns ─────────────────────────────────────────────────────────────────

/** The daily returns of a basket, with only the days where all tickers have a value. */
export interface AlignedReturns {
  /** The kept dates. */
  dates: string[];
  /** The kept tickers, in the input order. */
  tickers: string[];
  /** The tickers with no series in returns.json. They are not in `tickers`. */
  missing: string[];
  /** rows[day][asset]: daily simple returns. */
  rows: number[][];
}

/** Keep the tickers that have a series. Drop each day where one of them is null. */
export function alignReturns(returns: Returns, tickers: string[]): AlignedReturns {
  const kept = tickers.filter((t) => Array.isArray(returns.series[t]));
  const missing = tickers.filter((t) => !Array.isArray(returns.series[t]));
  const cols = kept.map((t) => returns.series[t]);
  const dates: string[] = [];
  const rows: number[][] = [];
  for (let d = 0; d < returns.dates.length; d++) {
    const row: number[] = new Array(cols.length);
    let ok = true;
    for (let i = 0; i < cols.length; i++) {
      const v = cols[i][d];
      if (v === null || v === undefined || !Number.isFinite(v)) {
        ok = false;
        break;
      }
      row[i] = v;
    }
    if (ok && cols.length > 0) {
      dates.push(returns.dates[d]);
      rows.push(row);
    }
  }
  return { dates, tickers: kept, missing, rows };
}

/** The mean of each column. */
export function meanVector(rows: number[][]): number[] {
  const n = rows.length;
  const k = n > 0 ? rows[0].length : 0;
  const m = new Array<number>(k).fill(0);
  for (const row of rows) for (let i = 0; i < k; i++) m[i] += row[i];
  return m.map((s) => (n > 0 ? s / n : NaN));
}

/** The sample covariance matrix (divide by n - 1), as pandas cov(). */
export function covarianceMatrix(rows: number[][], mean: number[] = meanVector(rows)): number[][] {
  const n = rows.length;
  const k = mean.length;
  const c = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (const row of rows) {
    for (let i = 0; i < k; i++) {
      const di = row[i] - mean[i];
      for (let j = i; j < k; j++) c[i][j] += di * (row[j] - mean[j]);
    }
  }
  const denom = n - 1;
  for (let i = 0; i < k; i++) {
    for (let j = i; j < k; j++) {
      const v = denom > 0 ? c[i][j] / denom : NaN;
      c[i][j] = v;
      c[j][i] = v;
    }
  }
  return c;
}

/** The correlation matrix from a covariance matrix. */
export function correlationMatrix(cov: number[][]): number[][] {
  const sd = cov.map((row, i) => Math.sqrt(row[i]));
  return cov.map((row, i) => row.map((v, j) => (i === j ? 1 : v / (sd[i] * sd[j]))));
}

// ─── One portfolio ───────────────────────────────────────────────────────────

/** Annual figures of one portfolio. */
export interface Performance {
  annualReturn: number;
  annualVol: number;
  /** NaN when the volatility is 0, as in optimize.py. */
  sharpe: number;
}

/** Measure one portfolio, as portfolio_performance in optimize.py. */
export function portfolioPerformance(
  weights: ArrayLike<number>,
  meanDaily: ArrayLike<number>,
  covDaily: number[][],
  tradingDays: number = TRADING_DAYS,
  riskFree: number = RISK_FREE,
): Performance {
  const k = meanDaily.length;
  let r = 0;
  let v = 0;
  for (let i = 0; i < k; i++) {
    r += weights[i] * meanDaily[i];
    const ci = covDaily[i];
    let s = 0;
    for (let j = 0; j < k; j++) s += ci[j] * weights[j];
    v += weights[i] * s;
  }
  const annualReturn = r * tradingDays;
  const annualVol = Math.sqrt(Math.max(0, v * tradingDays));
  const sharpe = annualVol === 0 ? NaN : (annualReturn - riskFree) / annualVol;
  return { annualReturn, annualVol, sharpe };
}

/** n weights of 1/n each. */
export function equalWeights(n: number): number[] {
  return new Array<number>(n).fill(1 / n);
}

// ─── Random source ───────────────────────────────────────────────────────────

/** A seeded random source. Each call gives a number in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Monte Carlo ─────────────────────────────────────────────────────────────

/** The random cloud. Index k is one portfolio. */
export interface MonteCarloResult {
  /** The count of portfolios. */
  n: number;
  /** The count of assets. */
  assets: number;
  /** Annual volatility of each portfolio. */
  risk: Float64Array;
  /** Annual return of each portfolio. */
  ret: Float64Array;
  /** Sharpe ratio of each portfolio. */
  sharpe: Float64Array;
  /** Flat weights: the weight of asset i in portfolio k is weights[k * assets + i]. */
  weights: Float64Array;
  /** The index of the highest Sharpe ratio. -1 when n is 0. */
  maxSharpeIndex: number;
  /** The index of the lowest volatility. -1 when n is 0. */
  minVolIndex: number;
}

export interface MonteCarloOptions {
  tradingDays?: number;
  riskFree?: number;
}

/** Fill a flat array with n sets of uniform random weights, each divided by its sum. */
export function randomWeights(n: number, assets: number, seed: number = DEFAULT_SEED): Float64Array {
  const rand = mulberry32(seed);
  const w = new Float64Array(n * assets);
  for (let k = 0; k < n; k++) {
    const o = k * assets;
    let s = 0;
    for (let i = 0; i < assets; i++) {
      // Keep each weight above 0, as numpy random() almost always does.
      const x = rand() || Number.EPSILON;
      w[o + i] = x;
      s += x;
    }
    for (let i = 0; i < assets; i++) w[o + i] /= s;
  }
  return w;
}

/** Measure each portfolio of a flat weight array. */
export function scoreWeights(
  weights: Float64Array,
  assets: number,
  meanDaily: ArrayLike<number>,
  covDaily: number[][],
  options: MonteCarloOptions = {},
): MonteCarloResult {
  const tradingDays = options.tradingDays ?? TRADING_DAYS;
  const riskFree = options.riskFree ?? RISK_FREE;
  const n = assets > 0 ? Math.floor(weights.length / assets) : 0;
  const cov = new Float64Array(assets * assets);
  for (let i = 0; i < assets; i++) for (let j = 0; j < assets; j++) cov[i * assets + j] = covDaily[i][j];
  const risk = new Float64Array(n);
  const ret = new Float64Array(n);
  const sharpe = new Float64Array(n);
  let maxSharpeIndex = -1;
  let minVolIndex = -1;
  for (let k = 0; k < n; k++) {
    const o = k * assets;
    let r = 0;
    let v = 0;
    for (let i = 0; i < assets; i++) {
      const wi = weights[o + i];
      r += wi * meanDaily[i];
      const ro = i * assets;
      let s = 0;
      for (let j = 0; j < assets; j++) s += cov[ro + j] * weights[o + j];
      v += wi * s;
    }
    const annualReturn = r * tradingDays;
    const annualVol = Math.sqrt(Math.max(0, v * tradingDays));
    const sr = annualVol === 0 ? NaN : (annualReturn - riskFree) / annualVol;
    ret[k] = annualReturn;
    risk[k] = annualVol;
    sharpe[k] = sr;
    if (!Number.isNaN(sr) && (maxSharpeIndex < 0 || sr > sharpe[maxSharpeIndex])) maxSharpeIndex = k;
    if (minVolIndex < 0 || annualVol < risk[minVolIndex]) minVolIndex = k;
  }
  return { n, assets, risk, ret, sharpe, weights, maxSharpeIndex, minVolIndex };
}

/**
 * Try n random portfolios, as monte_carlo_frontier in optimize.py.
 * The same inputs and seed give the same cloud.
 */
export function monteCarlo(
  meanDaily: ArrayLike<number>,
  covDaily: number[][],
  n: number = 10000,
  seed: number = DEFAULT_SEED,
  options: MonteCarloOptions = {},
): MonteCarloResult {
  const assets = meanDaily.length;
  return scoreWeights(randomWeights(n, assets, seed), assets, meanDaily, covDaily, options);
}

/** The weights of portfolio k of a Monte Carlo result, as a plain array. */
export function weightsAt(mc: MonteCarloResult, k: number): number[] {
  return Array.from(mc.weights.subarray(k * mc.assets, (k + 1) * mc.assets));
}

// ─── Frontier ────────────────────────────────────────────────────────────────

export interface FrontierPoint {
  risk: number;
  ret: number;
  /** The index of the point in the input arrays. */
  index: number;
}

/**
 * The upper-left edge of a cloud: the upper convex hull, from the point of
 * least risk to the point of most return. Sorted by risk.
 */
export function frontierHull(risk: ArrayLike<number>, ret: ArrayLike<number>): FrontierPoint[] {
  const idx: number[] = [];
  for (let k = 0; k < risk.length; k++) if (Number.isFinite(risk[k]) && Number.isFinite(ret[k])) idx.push(k);
  if (idx.length === 0) return [];
  idx.sort((a, b) => risk[a] - risk[b] || ret[b] - ret[a]);
  let top = idx[0];
  for (const k of idx) if (ret[k] > ret[top]) top = k;
  const hull: number[] = [];
  for (const k of idx) {
    if (hull.length > 0 && risk[k] === risk[hull[hull.length - 1]]) continue;
    while (hull.length >= 2) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      // Remove b when it is on or under the line from a to k.
      const cross = (risk[b] - risk[a]) * (ret[k] - ret[a]) - (ret[b] - ret[a]) * (risk[k] - risk[a]);
      if (cross >= 0) hull.pop();
      else break;
    }
    hull.push(k);
    if (k === top) break;
  }
  return hull.map((k) => ({ risk: risk[k], ret: ret[k], index: k }));
}

// ─── Two assets ──────────────────────────────────────────────────────────────

export interface CurvePoint {
  /** The weight of asset A, from 0 to 1. */
  weightA: number;
  risk: number;
  ret: number;
}

/**
 * All mixes of two assets, from 100% in B (weightA 0) to 100% in A.
 * Give annual means and annual volatilities. rho is the correlation.
 */
export function twoAssetCurve(
  meanA: number,
  meanB: number,
  volA: number,
  volB: number,
  rho: number,
  steps: number = 50,
): CurvePoint[] {
  const out: CurvePoint[] = [];
  for (let s = 0; s <= steps; s++) {
    const w = s / steps;
    const v = w * w * volA * volA + (1 - w) * (1 - w) * volB * volB + 2 * w * (1 - w) * rho * volA * volB;
    out.push({ weightA: w, ret: w * meanA + (1 - w) * meanB, risk: Math.sqrt(Math.max(0, v)) });
  }
  return out;
}

// ─── Money ───────────────────────────────────────────────────────────────────

export interface AllocationRow {
  ticker: string;
  targetWeight: number;
  price: number;
  shares: number;
  cost: number;
  /** cost / total cost. 0 when the plan buys nothing. */
  actualWeight: number;
}

export interface AllocationPlan {
  /** In the order of the weights object. */
  rows: AllocationRow[];
  spent: number;
  /** The money that the plan does not spend. */
  cash: number;
  /** Tickers with a weight above 0 and no shares, sorted. */
  dropped: string[];
}

type Plan = Record<string, { shares: number; cost: number }>;

function summarise(weights: Record<string, number>, prices: Record<string, number>, amount: number, plan: Plan): AllocationPlan {
  const tickers = Object.keys(weights);
  const spent = tickers.reduce((s, t) => s + plan[t].cost, 0);
  const rows = tickers.map((t) => ({
    ticker: t,
    targetWeight: weights[t],
    price: prices[t],
    shares: plan[t].shares,
    cost: plan[t].cost,
    actualWeight: spent > 0 ? plan[t].cost / spent : 0,
  }));
  const dropped = tickers.filter((t) => weights[t] > 0 && plan[t].shares === 0).sort();
  return { rows, spent, cash: amount - spent, dropped };
}

function weightError(plan: Plan, weights: Record<string, number>, amount: number): number {
  let e = 0;
  for (const t of Object.keys(weights)) e += (plan[t].cost / amount - weights[t]) ** 2;
  return e;
}

/** Spend the cash that the first pass leaves, as top_up_shares in allocate.py. */
function topUp(plan: Plan, weights: Record<string, number>, prices: Record<string, number>, amount: number): Plan {
  const p: Plan = {};
  for (const t of Object.keys(plan)) p[t] = { ...plan[t] };
  const order = Object.keys(weights).sort();
  for (;;) {
    const spent = order.reduce((s, t) => s + p[t].cost, 0);
    const cash = amount - spent;
    let bestTicker: string | null = null;
    let bestError = weightError(p, weights, amount);
    for (const t of order) {
      if (prices[t] > cash) continue;
      const shares = p[t].shares + 1;
      const trial: Plan = { ...p, [t]: { shares, cost: shares * prices[t] } };
      const error = weightError(trial, weights, amount);
      if (error < bestError - 1e-15) {
        bestTicker = t;
        bestError = error;
      }
    }
    if (bestTicker === null) return p;
    p[bestTicker].shares += 1;
    p[bestTicker].cost = p[bestTicker].shares * prices[bestTicker];
  }
}

/**
 * Buy whole shares, as allocation_summary in allocate.py: round down, then
 * (by default) the top-up pass spends the cash where it helps the weights most.
 */
export function allocateWhole(
  weights: Record<string, number>,
  prices: Record<string, number>,
  amount: number,
  options: { topUp?: boolean } = {},
): AllocationPlan {
  let plan: Plan = {};
  for (const t of Object.keys(weights)) {
    const shares = Math.floor((amount * weights[t]) / prices[t]);
    plan[t] = { shares, cost: shares * prices[t] };
  }
  if (options.topUp ?? true) plan = topUp(plan, weights, prices, amount);
  return summarise(weights, prices, amount, plan);
}

/** Buy parts of a share, as allocate_fractional in allocate.py (round down to `decimals`). */
export function allocateFractional(
  weights: Record<string, number>,
  prices: Record<string, number>,
  amount: number,
  decimals: number = 6,
): AllocationPlan {
  if (decimals < 0) throw new Error("The count of decimals must not be below 0.");
  const scale = 10 ** decimals;
  const plan: Plan = {};
  for (const t of Object.keys(weights)) {
    const exact = (amount * weights[t]) / prices[t];
    // First round the scaled value to 3 decimals, then round it down. This
    // stops 28.999999999999996 from becoming 28.999999.
    const shares = Math.floor(Math.round(exact * scale * 1000) / 1000) / scale;
    plan[t] = { shares, cost: shares * prices[t] };
  }
  return summarise(weights, prices, amount, plan);
}

/** The smallest amount that can hold every weight with whole shares: max(price / weight). */
export function minimumInvestment(weights: Record<string, number>, prices: Record<string, number>): number {
  let m = 0;
  for (const t of Object.keys(weights)) if (weights[t] > 0) m = Math.max(m, prices[t] / weights[t]);
  return m;
}

// ─── Trust ───────────────────────────────────────────────────────────────────

export interface BootstrapPoint {
  risk: number;
  ret: number;
  sharpe: number;
  weights: number[];
}

export interface BootstrapOptions extends MonteCarloOptions {
  /** The count of random portfolios to search in each draw. Default 2000. */
  portfolios?: number;
}

/**
 * Resample the days with replacement `draws` times. For each sample, find
 * the maximum Sharpe portfolio in one fixed set of random weights. Each
 * point is measured with the statistics of its own sample.
 */
export function bootstrapMaxSharpe(
  rows: number[][],
  draws: number = 200,
  seed: number = DEFAULT_SEED,
  options: BootstrapOptions = {},
): BootstrapPoint[] {
  const T = rows.length;
  const assets = T > 0 ? rows[0].length : 0;
  if (T < 2 || assets === 0) return [];
  const weights = randomWeights(options.portfolios ?? 2000, assets, seed);
  const rand = mulberry32(seed + 1);
  const out: BootstrapPoint[] = [];
  const sample: number[][] = new Array(T);
  for (let d = 0; d < draws; d++) {
    for (let t = 0; t < T; t++) sample[t] = rows[Math.floor(rand() * T)];
    const mean = meanVector(sample);
    const cov = covarianceMatrix(sample, mean);
    const mc = scoreWeights(weights, assets, mean, cov, options);
    const k = mc.maxSharpeIndex >= 0 ? mc.maxSharpeIndex : 0;
    out.push({ risk: mc.risk[k], ret: mc.ret[k], sharpe: mc.sharpe[k], weights: weightsAt(mc, k) });
  }
  return out;
}

/** The 95% range of an annual return: se = annualVol / sqrt(years). */
export function standardErrorRange(
  annualReturn: number,
  annualVol: number,
  years: number,
  z: number = 1.96,
): { low: number; high: number; se: number } {
  const se = annualVol / Math.sqrt(years);
  return { low: annualReturn - z * se, high: annualReturn + z * se, se };
}

// ─── Taming Markowitz (chapter 6) ────────────────────────────────────────────
//
// The functions of docs/web_chapter_tame.md. The optimizer with no rules,
// then four fixes: no short selling, a cap per stock, a shrunk forecast and
// a shrunk covariance. quant/shrinkage.py has the same Ledoit-Wolf function.

/** Solve A x = b by Gaussian elimination with partial pivoting. Throws when A is singular. */
export function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  const scale = Math.max(1e-300, ...A.flat().map(Math.abs));
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) <= 1e-14 * scale) throw new Error("solveLinear: the matrix is singular");
    if (p !== c) [M[p], M[c]] = [M[c], M[p]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      if (f === 0) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function matVec(M: number[][], v: ArrayLike<number>): number[] {
  return M.map((row) => dot(row, v));
}

/**
 * The maximum Sharpe weights with no rules: w ∝ Σ⁻¹(μ − r), divided by the
 * sum. Short weights are allowed and there is no cap. Gives null when the
 * sum is not clearly above 0 (then no tangency portfolio exists).
 * The units of `mean`, `cov` and `riskFree` must agree (all daily or all annual).
 */
export function maxSharpeFree(mean: number[], cov: number[][], riskFree: number): number[] | null {
  const raw = solveLinear(
    cov,
    mean.map((m) => m - riskFree),
  );
  const s = raw.reduce((a, b) => a + b, 0);
  const size = raw.reduce((a, b) => a + Math.abs(b), 0);
  if (!(s > 1e-12 * Math.max(size, 1e-300)) || size === 0) return null;
  return raw.map((x) => x / s);
}

/** The minimum variance weights with no rules: w ∝ Σ⁻¹ 1. */
export function minVarianceFree(cov: number[][]): number[] {
  const raw = solveLinear(
    cov,
    cov.map(() => 1),
  );
  const s = raw.reduce((a, b) => a + b, 0);
  return raw.map((x) => x / s);
}

/**
 * The nearest point to v with each weight in [lo, hi] and a sum of 1.
 * The answer is clip(vᵢ − τ, lo, hi) for one shift τ. The sum is a
 * piecewise linear function of τ, so the code finds τ between two of its
 * breakpoints. Throws when no point of the box sums to 1 (n·hi < 1, the
 * cap is too low).
 */
export function projectBoxSimplex(v: ArrayLike<number>, lo: number, hi: number): number[] {
  const n = v.length;
  if (n * hi < 1 - 1e-12 || n * lo > 1 + 1e-12) throw new Error("projectBoxSimplex: the cap is too low for the count of stocks");
  const clipSum = (tau: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.min(hi, Math.max(lo, v[i] - tau));
    return s;
  };
  const bps: number[] = [];
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(lo)) bps.push(v[i] - lo);
    if (Number.isFinite(hi)) bps.push(v[i] - hi);
  }
  bps.sort((a, b) => a - b);
  let tau = bps[0];
  let a = bps[0];
  let sa = clipSum(a);
  if (sa <= 1) tau = a - (1 - sa) / n;
  else {
    for (let k = 1; k < bps.length; k++) {
      const b = bps[k];
      const sb = clipSum(b);
      if (sb <= 1) {
        tau = sa === sb ? a : a + ((sa - 1) / (sa - sb)) * (b - a);
        break;
      }
      a = b;
      sa = sb;
      tau = b + (sb - 1) / n; // beyond the last breakpoint: only reached with an infinite bound
    }
  }
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) out[i] = Math.min(hi, Math.max(lo, v[i] - tau));
  return out;
}

/**
 * Projected gradient ascent with a step that grows after a good step and
 * halves after a bad one. It accepts only steps that raise f, so f never
 * falls. Used for the bounded Sharpe ratio and the bounded variance.
 */
function projectedAscent(
  f: (w: number[]) => number,
  grad: (w: number[]) => number[],
  start: number[],
  lo: number,
  hi: number,
  maxIter = 20000,
): number[] {
  let w = projectBoxSimplex(start, lo, hi);
  let fw = f(w);
  const g0 = grad(w);
  let t = 0.1 / Math.max(1e-300, ...g0.map(Math.abs));
  let quiet = 0;
  for (let it = 0; it < maxIter; it++) {
    const g = grad(w);
    const next = projectBoxSimplex(
      w.map((x, i) => x + t * g[i]),
      lo,
      hi,
    );
    const fn = f(next);
    if (fn > fw) {
      let moved = 0;
      for (let i = 0; i < w.length; i++) moved += Math.abs(next[i] - w[i]);
      w = next;
      fw = fn;
      t *= 1.5;
      quiet = moved < 1e-13 ? quiet + 1 : 0;
      if (quiet >= 3) break;
    } else {
      t *= 0.5;
      if (t < 1e-300) break;
    }
  }
  return w;
}

/** The minimum variance weights with each weight in [lo, hi] and a sum of 1. */
export function minVarianceBounded(cov: number[][], lo: number, hi: number): number[] {
  const n = cov.length;
  return projectedAscent(
    (w) => -dot(w, matVec(cov, w)),
    (w) => matVec(cov, w).map((x) => -2 * x),
    equalWeights(n),
    lo,
    hi,
  );
}

/** The weights in [lo, hi] with a sum of 1 and the highest expected return (a greedy fill). */
function maxReturnBounded(mean: number[], lo: number, hi: number): number[] {
  const n = mean.length;
  const w = new Array<number>(n).fill(lo);
  let left = 1 - n * lo;
  const order = mean.map((_, i) => i).sort((a, b) => mean[b] - mean[a]);
  for (const i of order) {
    const add = Math.min(hi - lo, left);
    w[i] += add;
    left -= add;
    if (left <= 0) break;
  }
  return w;
}

export interface BoundedResult {
  weights: number[];
  /** True when no mix earns more than cash: the weights are then the minimum variance mix. */
  fallback: boolean;
}

/**
 * The maximum Sharpe weights with each weight in [lo, hi] and a sum of 1.
 * lo = 0 is long-only. A cap is hi < 1. lo < 0 allows short weights.
 * When no mix in the box earns more than `riskFree`, the Sharpe ratio has
 * no useful maximum, so the function gives the minimum variance mix.
 */
export function maxSharpeBounded(mean: number[], cov: number[][], riskFree: number, lo: number, hi: number): BoundedResult {
  const n = mean.length;
  const excess = mean.map((m) => m - riskFree);
  const best = maxReturnBounded(excess, lo, hi);
  if (!(dot(excess, best) > 0)) return { weights: minVarianceBounded(cov, lo, hi), fallback: true };
  const even = projectBoxSimplex(equalWeights(n), lo, hi);
  const start = dot(excess, even) > 0 ? even : best;
  const sharpeOf = (w: number[]) => dot(excess, w) / Math.sqrt(Math.max(1e-300, dot(w, matVec(cov, w))));
  const gradOf = (w: number[]) => {
    const cw = matVec(cov, w);
    const v = Math.max(1e-300, dot(w, cw));
    const s = Math.sqrt(v);
    const r = dot(excess, w);
    return excess.map((e, i) => e / s - (r * cw[i]) / (v * s));
  };
  return { weights: projectedAscent(sharpeOf, gradOf, start, lo, hi), fallback: false };
}

/**
 * Ledoit and Wolf (2004), "Honey, I shrunk the sample covariance matrix".
 * The target keeps each variance and gives every pair the mean sample
 * correlation. delta is calculated from the data and is in [0, 1].
 * `cov` has the n − 1 scale of covarianceMatrix. Same as
 * quant/shrinkage.py, and the tests use the same fixture.
 */
export function ledoitWolfConstantCorrelation(rows: number[][]): { delta: number; cov: number[][] } {
  const T = rows.length;
  const n = T > 0 ? rows[0].length : 0;
  if (T < 3 || n < 2) throw new Error("ledoitWolfConstantCorrelation: need at least 3 days and 2 stocks");
  const mean = meanVector(rows);
  const y = rows.map((r) => r.map((x, i) => x - mean[i]));
  for (let i = 0; i < n; i++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const r of rows) {
      lo = Math.min(lo, r[i]);
      hi = Math.max(hi, r[i]);
    }
    if (hi === lo) throw new Error("ledoitWolfConstantCorrelation: a stock has no variance");
  }
  // Population moments (divide by T), as in the paper.
  const S: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (const r of y) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) S[i][j] += (r[i] * r[j]) / T;
  const sd = S.map((row, i) => Math.sqrt(row[i]));
  let corrSum = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) corrSum += S[i][j] / (sd[i] * sd[j]);
  const rbar = corrSum / (n * (n - 1));
  const F = S.map((row, i) => row.map((s, j) => (i === j ? s : rbar * sd[i] * sd[j])));

  let piHat = 0;
  let piDiag = 0;
  let off = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let pij = 0;
      let theta = 0; // theta_{ii,ij}
      for (const r of y) {
        const cross = r[i] * r[j] - S[i][j];
        pij += cross * cross;
        theta += (r[i] * r[i] - S[i][i]) * cross;
      }
      pij /= T;
      theta /= T;
      piHat += pij;
      if (i === j) piDiag += pij;
      // The paper sums rbar/2 · (a_ij + a_ji) over i ≠ j. Each a_ij occurs two
      // times, so this is rbar · Σ a_ij, with a_ij = (sd_j / sd_i) · theta_{ii,ij}.
      else off += (sd[j] / sd[i]) * theta;
    }
  }
  const rhoHat = piDiag + rbar * off;
  let gammaHat = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) gammaHat += (F[i][j] - S[i][j]) ** 2;
  const delta = gammaHat > 0 ? Math.min(1, Math.max(0, (piHat - rhoHat) / gammaHat / T)) : 0;
  const k = T / (T - 1);
  const cov = S.map((row, i) => row.map((s, j) => (delta * F[i][j] + (1 - delta) * s) * k));
  // Make the result exactly symmetric.
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) cov[j][i] = cov[i][j];
  return { delta, cov };
}

/** Pull each forecast toward the mean of the forecasts: trust · m + (1 − trust) · mean(m). */
export function shrinkMean(mean: number[], trust: number): number[] {
  const avg = mean.reduce((a, b) => a + b, 0) / Math.max(1, mean.length);
  return mean.map((m) => trust * m + (1 - trust) * avg);
}

/** The standard error of each mean: the sample standard deviation / sqrt(days). */
export function standardErrors(rows: number[][]): number[] {
  const cov = covarianceMatrix(rows);
  return cov.map((row, i) => Math.sqrt(row[i] / rows.length));
}

/**
 * "Regress to the mean" with a separate pull for each stock: a less
 * certain mean (a larger standard error) moves more toward the average.
 *
 *   keep_i = tau² / (tau² + se_i²),   new_i = avg + keep_i · (mean_i − avg)
 *
 * tau is the spread of the true means across the stocks. The data
 * estimates it: tauHat² = var(means) − mean(se²), with a floor of
 * (0.25 · sd(means))². `trust` scales it: tau = tauHat · trust / (1 − trust).
 * Trust 0 gives every stock the average, 0.5 uses the estimate of the data,
 * and 1 keeps the sample means. Same as shrink_mean_by_uncertainty in
 * quant/shrinkage.py, with the same test fixture.
 */
export function shrinkMeanByUncertainty(
  mean: number[],
  se: number[],
  trust: number,
): { mean: number[]; keep: number[]; tauHat: number } {
  if (!(trust >= 0 && trust <= 1)) throw new Error(`shrinkMeanByUncertainty: trust must be in [0, 1], got ${trust}`);
  const n = mean.length;
  const avg = mean.reduce((a, b) => a + b, 0) / n;
  const spread = n > 1 ? mean.reduce((a, m) => a + (m - avg) ** 2, 0) / (n - 1) : 0;
  const noise = se.reduce((a, x) => a + x * x, 0) / n;
  const tau2Hat = Math.max(spread - noise, 0.25 ** 2 * spread);
  const tauHat = Math.sqrt(tau2Hat);
  if (trust >= 1) return { mean: [...mean], keep: mean.map(() => 1), tauHat };
  const tau2 = tau2Hat * (trust / (1 - trust)) ** 2;
  const keep = se.map((x) => (tau2 + x * x > 0 ? tau2 / (tau2 + x * x) : 0));
  return { mean: mean.map((m, i) => avg + keep[i] * (m - avg)), keep, tauHat };
}

/** The four controls of chapter 6. */
export interface TameSettings {
  /** Allow short weights. */
  shorts: boolean;
  /** The largest weight of one stock (and the largest short), or null for no cap. */
  cap: number | null;
  /** Use the Ledoit-Wolf covariance in place of the sample covariance. */
  shrinkCov: boolean;
  /** 1 uses the sample mean. 0 gives every stock the same forecast. */
  trust: number;
  /**
   * true: pull each forecast by its own uncertainty (shrinkMeanByUncertainty).
   * false or absent: pull every forecast by the same share (shrinkMean).
   */
  uncertainty?: boolean;
}

export interface TameWeights {
  weights: number[];
  /** The cap that was used: at least 1/n. null with no cap. */
  cap: number | null;
  /** True when no mix earns more than cash (the minimum variance mix is used). */
  fallback: boolean;
  /** With the pull by uncertainty: the share of its gap from the average that each forecast keeps. Else null. */
  keep: number[] | null;
}

/** The weights of the optimizer under the settings of chapter 6. `riskFreeDaily` is the daily risk-free rate. */
export function tameWeights(rows: number[][], settings: TameSettings, riskFreeDaily: number): TameWeights {
  const n = rows[0]?.length ?? 0;
  const sampleMean = meanVector(rows);
  const cov = settings.shrinkCov ? ledoitWolfConstantCorrelation(rows).cov : covarianceMatrix(rows, sampleMean);
  const pulled = settings.uncertainty ? shrinkMeanByUncertainty(sampleMean, standardErrors(rows), settings.trust) : null;
  const keep = pulled ? pulled.keep : null;
  const mean = pulled ? pulled.mean : shrinkMean(sampleMean, settings.trust);
  const cap = settings.cap == null ? null : Math.max(settings.cap, 1 / n);
  if (settings.shorts && cap == null) {
    const w = maxSharpeFree(mean, cov, riskFreeDaily);
    return w ? { weights: w, cap, fallback: false, keep } : { weights: minVarianceFree(cov), cap, fallback: true, keep };
  }
  const hi = cap ?? 1;
  const lo = settings.shorts ? -hi : 0;
  const r = maxSharpeBounded(mean, cov, riskFreeDaily, lo, hi);
  return { weights: r.weights, cap, fallback: r.fallback, keep };
}

/**
 * How much the weights change when the last `dropDays` days are removed:
 * the sum of |Δw|. 0 is no change. 2 is a full change of the portfolio.
 * NaN when too few days are left.
 */
export function weightJumpiness(rows: number[][], settings: TameSettings, riskFreeDaily: number, dropDays = 21): number {
  if (rows.length - dropDays < 3) return NaN;
  const a = tameWeights(rows, settings, riskFreeDaily).weights;
  const b = tameWeights(rows.slice(0, rows.length - dropDays), settings, riskFreeDaily).weights;
  return a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0);
}

export interface TameReport extends TameWeights {
  /** The weights without the last `dropDays` days. */
  shaken: number[];
  /** Measured with the raw sample mean and covariance: the score "on paper". */
  performance: Performance;
  /** The sum of |w|. 1 for a long-only mix. */
  gross: number;
  maxWeight: number;
  jumpiness: number;
  /** The Ledoit-Wolf delta of the rows (also when shrinkCov is off). */
  delta: number;
}

/** Everything the pane of chapter 6 shows for one set of settings. */
export function tameReport(
  rows: number[][],
  settings: TameSettings,
  options: { riskFree?: number; tradingDays?: number; dropDays?: number } = {},
): TameReport {
  const tradingDays = options.tradingDays ?? TRADING_DAYS;
  const riskFree = options.riskFree ?? RISK_FREE;
  const dropDays = options.dropDays ?? 21;
  const rfDaily = riskFree / tradingDays;
  const main = tameWeights(rows, settings, rfDaily);
  const shaken =
    rows.length - dropDays >= 3 ? tameWeights(rows.slice(0, rows.length - dropDays), settings, rfDaily).weights : main.weights;
  const mean = meanVector(rows);
  const cov = covarianceMatrix(rows, mean);
  return {
    ...main,
    shaken,
    performance: portfolioPerformance(main.weights, mean, cov, tradingDays, riskFree),
    gross: main.weights.reduce((s, x) => s + Math.abs(x), 0),
    maxWeight: Math.max(...main.weights.map(Math.abs)),
    jumpiness: rows.length - dropDays >= 3 ? main.weights.reduce((s, x, i) => s + Math.abs(x - shaken[i]), 0) : NaN,
    delta: ledoitWolfConstantCorrelation(rows).delta,
  };
}
