// Tests for the "Taming Markowitz" math in lib/portfolio.ts (chapter 6).
//
// The reference values come from Python: quant/shrinkage.py for the
// Ledoit-Wolf shrinkage, and scipy.optimize (SLSQP, 30 starts) for the
// bounded maximum Sharpe weights. FIXTURE is the same table as in
// tests/test_shrinkage.py, so the page and the pipeline agree.
import { describe, expect, it } from "vitest";
import {
  covarianceMatrix,
  ledoitWolfConstantCorrelation,
  maxSharpeBounded,
  maxSharpeFree,
  meanVector,
  minVarianceBounded,
  portfolioPerformance,
  projectBoxSimplex,
  shrinkMean,
  shrinkMeanByUncertainty,
  solveLinear,
  standardErrors,
  tameReport,
  tameWeights,
  weightJumpiness,
  type TameSettings,
} from "./portfolio";

// 30 days, 4 stocks. The same table as tests/test_shrinkage.py.
const FIXTURE = [
  [0.0274, -0.0146, 0.002, 0.046],
  [0.0213, 0.0149, 0.0075, -0.0338],
  [0.0076, 0.0036, -0.0041, -0.014],
  [-0.0242, -0.022, -0.0183, -0.0018],
  [0.0167, -0.0022, 0.0164, 0.0223],
  [0.0112, -0.0096, 0.0111, -0.0097],
  [-0.0009, -0.0193, -0.0008, -0.0021],
  [-0.002, -0.0012, 0.0082, 0.0077],
  [-0.0033, -0.0144, 0.0063, -0.0092],
  [0.0076, 0.0132, -0.0076, 0.0065],
  [0.0128, -0.0043, -0.0053, 0.0166],
  [0.0124, 0.0167, 0.005, -0.031],
  [-0.0144, -0.0111, -0.0045, 0.0021],
  [-0.0192, -0.0189, 0.004, 0.0145],
  [-0.0151, -0.0029, -0.0034, 0.0089],
  [0.0195, 0.0074, 0.0074, -0.0039],
  [0.0113, -0.0335, -0.0004, 0.0008],
  [-0.0195, 0.0032, -0.0085, 0.0181],
  [-0.0153, 0.0053, -0.002, 0.0061],
  [-0.0134, -0.0243, 0.0088, -0.0032],
  [-0.0067, 0.0022, -0.0012, 0.0188],
  [-0.0046, -0.0014, -0.0087, 0.0095],
  [0.013, 0.0178, 0.0281, -0.0297],
  [-0.0065, 0.0153, 0.0314, -0.019],
  [-0.0613, -0.0074, -0.0425, -0.0193],
  [-0.0375, -0.0034, -0.0283, 0.0004],
  [-0.0049, -0.0137, -0.0046, -0.0214],
  [-0.0075, -0.0194, -0.0133, 0.0308],
  [0.0033, 0.0005, 0.0065, -0.0086],
  [0.0016, 0.0077, 0.0049, -0.0249],
];
/** The fixture with 0.002 added to each day, so two stocks earn more than cash. */
const SHIFTED = FIXTURE.map((r) => r.map((x) => x + 0.002));
const RF_DAILY = 0.045 / 252;

// Annual inputs for the solver tests.
function covFrom(vol: number[], corr: number[][]): number[][] {
  return corr.map((row, i) => row.map((c, j) => c * vol[i] * vol[j]));
}
const MU_A = [0.1, 0.15, 0.08, 0.25];
const COV_A = covFrom(
  [0.2, 0.25, 0.15, 0.4],
  [
    [1, 0.3, 0.2, 0.1],
    [0.3, 1, 0.4, 0.2],
    [0.2, 0.4, 1, 0.3],
    [0.1, 0.2, 0.3, 1],
  ],
);
// Stock 3 is close to stocks 1 and 2 and earns little: the free solution shorts it.
const MU_B = [0.1, 0.15, 0.02, 0.25];
const COV_B = covFrom(
  [0.2, 0.25, 0.15, 0.4],
  [
    [1, 0.3, 0.7, 0.1],
    [0.3, 1, 0.6, 0.2],
    [0.7, 0.6, 1, 0.3],
    [0.1, 0.2, 0.3, 1],
  ],
);
const RF = 0.03;

const sum = (w: number[]) => w.reduce((a, b) => a + b, 0);
function expectWeights(got: number[], want: number[], digits = 4) {
  expect(got).toHaveLength(want.length);
  got.forEach((g, i) => expect(g).toBeCloseTo(want[i], digits));
}
const sharpe = (w: number[], mu: number[], cov: number[][], rf: number) =>
  portfolioPerformance(w, mu, cov, 1, rf).sharpe;

describe("solveLinear", () => {
  it("solves a system that needs a row swap", () => {
    const x = solveLinear(
      [
        [0, 2, 1],
        [1, 1, 1],
        [2, 1, 3],
      ],
      [7, 6, 13],
    );
    expectWeights(x, [1, 2, 3], 12);
  });

  it("does not change its inputs", () => {
    const A = [
      [2, 1],
      [1, 3],
    ];
    const b = [3, 5];
    solveLinear(A, b);
    expect(A).toEqual([
      [2, 1],
      [1, 3],
    ]);
    expect(b).toEqual([3, 5]);
  });

  it("throws on a singular matrix", () => {
    expect(() =>
      solveLinear(
        [
          [1, 2],
          [2, 4],
        ],
        [1, 2],
      ),
    ).toThrow(/singular/);
  });
});

describe("maxSharpeFree", () => {
  it("gives the tangency weights of Python (no shorts needed)", () => {
    expectWeights(maxSharpeFree(MU_A, COV_A, RF)!, [0.281436, 0.348985, 0.053339, 0.31624], 5);
  });

  it("gives large short and long weights when two stocks are close", () => {
    const w = maxSharpeFree(MU_B, COV_B, RF)!;
    expectWeights(w, [18.331162, 12.587932, -35.734539, 5.815445], 3);
    expect(sum(w)).toBeCloseTo(1, 10);
    expect(sharpe(w, MU_B, COV_B, RF)).toBeCloseTo(1.192293, 5);
  });

  it("gives null when the weights sum to about 0", () => {
    // Every stock earns the risk-free rate: the direction is 0.
    expect(maxSharpeFree([0.03, 0.03], COV_A.slice(0, 2).map((r) => r.slice(0, 2)), RF)).toBeNull();
  });
});

describe("projectBoxSimplex", () => {
  it("gives weights in the box that sum to 1", () => {
    const w = projectBoxSimplex([0.9, 0.5, -0.2, 0.1], 0, 0.4);
    expect(sum(w)).toBeCloseTo(1, 12);
    w.forEach((x) => {
      expect(x).toBeGreaterThanOrEqual(-1e-12);
      expect(x).toBeLessThanOrEqual(0.4 + 1e-12);
    });
  });

  it("does not move a point that is already in the set", () => {
    expectWeights(projectBoxSimplex([0.2, 0.3, 0.1, 0.4], 0, 0.5), [0.2, 0.3, 0.1, 0.4], 12);
  });

  it("is the nearest point: a shift of all weights by one amount, then a clip", () => {
    // [0.5, 0.3, 0.2] + 1 is outside. The nearest point subtracts 1/3 from each.
    expectWeights(projectBoxSimplex([0.5 + 1 / 3, 0.3 + 1 / 3, 0.2 + 1 / 3], 0, 1), [0.5, 0.3, 0.2], 10);
  });

  it("allows short weights when the lower bound is negative", () => {
    const w = projectBoxSimplex([2, -1, 0.5], -0.3, 0.8);
    expect(sum(w)).toBeCloseTo(1, 12);
    expect(Math.min(...w)).toBeCloseTo(-0.3, 10);
    expect(Math.max(...w)).toBeLessThanOrEqual(0.8 + 1e-12);
  });

  it("throws when no point of the box sums to 1", () => {
    expect(() => projectBoxSimplex([0.5, 0.5, 0.5], 0, 0.2)).toThrow(/cap/);
  });
});

describe("maxSharpeBounded", () => {
  it("matches the free solution when the bounds do not bind", () => {
    const r = maxSharpeBounded(MU_A, COV_A, RF, 0, 1);
    expectWeights(r.weights, [0.281436, 0.348985, 0.053339, 0.31624], 4);
    expect(r.fallback).toBe(false);
  });

  it("matches scipy with a cap of 30%", () => {
    const r = maxSharpeBounded(MU_A, COV_A, RF, 0, 0.3);
    expectWeights(r.weights, [0.294994, 0.3, 0.105006, 0.3], 4);
  });

  it("matches scipy long-only when the free solution shorts", () => {
    const r = maxSharpeBounded(MU_B, COV_B, RF, 0, 1);
    expectWeights(r.weights, [0.294905, 0.37267, 0, 0.332425], 4);
    expect(sharpe(r.weights, MU_B, COV_B, RF)).toBeCloseTo(0.69544, 5);
  });

  it("matches scipy with shorts allowed inside [-30%, 60%]", () => {
    const r = maxSharpeBounded(MU_B, COV_B, RF, -0.3, 0.6);
    expectWeights(r.weights, [0.501088, 0.45945, -0.3, 0.339462], 4);
    expect(sharpe(r.weights, MU_B, COV_B, RF)).toBeCloseTo(0.806055, 5);
  });

  it("gives the minimum variance mix and a flag when no stock earns more than cash", () => {
    const r = maxSharpeBounded([0.01, 0.02, 0.0, 0.025], COV_A, RF, 0, 1);
    expect(r.fallback).toBe(true);
    expectWeights(r.weights, minVarianceBounded(COV_A, 0, 1), 8);
  });
});

describe("minVarianceBounded", () => {
  it("matches scipy long-only", () => {
    expectWeights(minVarianceBounded(COV_A, 0, 1), [0.3117, 0.040389, 0.633643, 0.014268], 4);
  });

  it("holds the cap", () => {
    const w = minVarianceBounded(COV_A, 0, 0.4);
    expect(Math.max(...w)).toBeLessThanOrEqual(0.4 + 1e-9);
    expect(sum(w)).toBeCloseTo(1, 10);
  });
});

describe("ledoitWolfConstantCorrelation", () => {
  it("gives the delta and the entries of quant/shrinkage.py", () => {
    const { delta, cov } = ledoitWolfConstantCorrelation(FIXTURE);
    expect(delta).toBeCloseTo(0.3939942555151322, 12);
    expect(cov[0][3]).toBeCloseTo(1.9223145447896283e-5, 15);
    expect(cov[1][1]).toBeCloseTo(1.7852937931034485e-4, 15);
  });

  it("keeps the sample variance of each stock", () => {
    const { cov } = ledoitWolfConstantCorrelation(FIXTURE);
    const sample = covarianceMatrix(FIXTURE);
    cov.forEach((row, i) => expect(row[i]).toBeCloseTo(sample[i][i], 15));
  });

  it("is symmetric", () => {
    const { cov } = ledoitWolfConstantCorrelation(FIXTURE);
    cov.forEach((row, i) => row.forEach((x, j) => expect(x).toBe(cov[j][i])));
  });

  it("throws on too few days or a stock with no variance", () => {
    expect(() => ledoitWolfConstantCorrelation(FIXTURE.slice(0, 2))).toThrow();
    expect(() => ledoitWolfConstantCorrelation(FIXTURE.map((r) => [r[0], 0.001]))).toThrow(/variance/);
  });
});

describe("shrinkMean", () => {
  it("pulls each value toward the mean of the values", () => {
    expectWeights(shrinkMean([0.3, 0.12, 0.08], 0.5), [0.2333333, 0.1433333, 0.1233333], 6);
  });

  it("keeps the input at trust 1 and gives the mean at trust 0", () => {
    expectWeights(shrinkMean([0.3, 0.12], 1), [0.3, 0.12], 12);
    expectWeights(shrinkMean([0.3, 0.12], 0), [0.21, 0.21], 12);
  });
});

describe("tameWeights", () => {
  const TAMED: TameSettings = { shorts: false, cap: 0.4, shrinkCov: true, trust: 0.5 };

  it("matches the scipy result of all four fixes", () => {
    const r = tameWeights(SHIFTED, TAMED, RF_DAILY);
    expectWeights(r.weights, [0.2, 0, 0.4, 0.4], 4);
  });

  it("matches the scipy result of long-only and nothing more", () => {
    const r = tameWeights(SHIFTED, { shorts: false, cap: null, shrinkCov: false, trust: 1 }, RF_DAILY);
    expectWeights(r.weights, [0, 0, 0.673502, 0.326498], 4);
  });

  it("uses the free solution when shorts are on and there is no cap", () => {
    const rows = SHIFTED;
    const r = tameWeights(rows, { shorts: true, cap: null, shrinkCov: false, trust: 1 }, RF_DAILY);
    const mean = meanVector(rows);
    expectWeights(r.weights, maxSharpeFree(mean, covarianceMatrix(rows, mean), RF_DAILY)!, 10);
  });

  it("raises a cap below 1/n to 1/n, so the weights can sum to 1", () => {
    const r = tameWeights(SHIFTED, { shorts: false, cap: 0.1, shrinkCov: false, trust: 1 }, RF_DAILY);
    expect(r.cap).toBeCloseTo(0.25, 12);
    expectWeights(r.weights, [0.25, 0.25, 0.25, 0.25], 8);
  });

  it("allows shorts down to minus the cap", () => {
    const r = tameWeights(SHIFTED, { shorts: true, cap: 0.6, shrinkCov: false, trust: 1 }, RF_DAILY);
    expect(Math.min(...r.weights)).toBeGreaterThanOrEqual(-0.6 - 1e-9);
    expect(Math.max(...r.weights)).toBeLessThanOrEqual(0.6 + 1e-9);
    expect(Math.min(...r.weights)).toBeLessThan(0);
  });
});

describe("weightJumpiness", () => {
  it("is the sum of |change| when the last days are removed (scipy: 0.13986)", () => {
    const j = weightJumpiness(SHIFTED, { shorts: false, cap: 0.4, shrinkCov: true, trust: 0.5 }, RF_DAILY, 5);
    expect(j).toBeCloseTo(0.13986, 3);
  });

  it("is 0 for trust 0 with a cap of 1/n (every weight is 1/n)", () => {
    expect(weightJumpiness(SHIFTED, { shorts: false, cap: 0.25, shrinkCov: false, trust: 0 }, RF_DAILY, 5)).toBeCloseTo(0, 8);
  });
});

describe("tameReport", () => {
  it("measures the score on the raw sample estimates, not the shrunk ones", () => {
    const settings: TameSettings = { shorts: false, cap: 0.4, shrinkCov: true, trust: 0.5 };
    const r = tameReport(SHIFTED, settings, { riskFree: 0.045, tradingDays: 252, dropDays: 5 });
    const mean = meanVector(SHIFTED);
    const want = portfolioPerformance(r.weights, mean, covarianceMatrix(SHIFTED, mean), 252, 0.045);
    expect(r.performance.sharpe).toBeCloseTo(want.sharpe, 12);
    expect(r.performance.annualReturn).toBeCloseTo(want.annualReturn, 12);
    expect(r.gross).toBeCloseTo(1, 10);
    expect(r.maxWeight).toBeCloseTo(0.4, 4);
    expect(r.jumpiness).toBeCloseTo(0.13986, 3);
    expect(r.delta).toBeCloseTo(ledoitWolfConstantCorrelation(SHIFTED).delta, 12);
  });

  it("gives the gross exposure of a portfolio with shorts", () => {
    const r = tameReport(SHIFTED, { shorts: true, cap: null, shrinkCov: false, trust: 1 }, { riskFree: 0.045, tradingDays: 252 });
    expect(r.gross).toBeCloseTo(r.weights.reduce((a, b) => a + Math.abs(b), 0), 12);
    expect(r.gross).toBeGreaterThan(1);
  });
});

describe("shrinkMeanByUncertainty", () => {
  // The same values as tests/test_shrinkage.py (UNCERTAIN_FIXTURE_*).
  it("gives the keep and the means of quant/shrinkage.py on the fixture at trust 0.5", () => {
    const r = shrinkMeanByUncertainty(meanVector(FIXTURE), standardErrors(FIXTURE), 0.5);
    expectWeights(r.keep, [0.016572102352832924, 0.031554072100685886, 0.027337423865006635, 0.016107373818867884], 12);
    expectWeights(r.mean, [-0.0019742883355018457, -0.0020167245838983057, -0.0019085528006642552, -0.0019372304355918996], 14);
  });

  it("pulls a less certain stock harder", () => {
    const r = shrinkMeanByUncertainty([0.001, 0.003, 0.001, 0.003], [0.0005, 0.0005, 0.004, 0.004], 0.5);
    expect(r.keep[0]).toBeGreaterThan(r.keep[2]);
    expect(r.keep[1]).toBeGreaterThan(r.keep[3]);
  });

  it("gives every stock the average at trust 0 and changes nothing at trust 1", () => {
    const mean = [0.001, 0.003, 0.002];
    const se = [0.001, 0.002, 0.003];
    expectWeights(shrinkMeanByUncertainty(mean, se, 0).mean, [0.002, 0.002, 0.002], 14);
    const one = shrinkMeanByUncertainty(mean, se, 1);
    expectWeights(one.mean, mean, 14);
    expectWeights(one.keep, [1, 1, 1], 14);
  });

  it("throws on a trust outside [0, 1]", () => {
    expect(() => shrinkMeanByUncertainty([0.1, 0.2], [0.1, 0.1], 1.5)).toThrow(/trust/);
  });
});

describe("standardErrors", () => {
  it("is the sample standard deviation over the square root of the days", () => {
    const cov = covarianceMatrix(FIXTURE);
    standardErrors(FIXTURE).forEach((se, i) => expect(se).toBeCloseTo(Math.sqrt(cov[i][i] / FIXTURE.length), 15));
  });
});

describe("tameWeights with the pull by uncertainty", () => {
  it("uses the shrunk means of shrinkMeanByUncertainty", () => {
    const settings: TameSettings = { shorts: false, cap: 0.5, shrinkCov: false, trust: 0.5, uncertainty: true };
    const got = tameWeights(SHIFTED, settings, RF_DAILY).weights;
    const mean = shrinkMeanByUncertainty(meanVector(SHIFTED), standardErrors(SHIFTED), 0.5).mean;
    const want = maxSharpeBounded(mean, covarianceMatrix(SHIFTED), RF_DAILY, 0, 0.5).weights;
    expectWeights(got, want, 10);
  });
});
