"""Tests for the Ledoit-Wolf shrinkage of the covariance (constant correlation).

Ledoit and Wolf (2004), "Honey, I shrunk the sample covariance matrix",
Journal of Portfolio Management 30(4). The target keeps the variance of
each stock and gives every pair the same correlation, the mean of the
sample correlations. The function calculates the shrinkage intensity
delta from the data.

The web page (`web/lib/portfolio.ts`) has the same function. Its test
uses the same FIXTURE and the same delta, so the page and the pipeline
agree.
"""

from __future__ import annotations

import math

import numpy as np
import pandas as pd
import pytest

from quant import shrinkage

# 30 days, 4 stocks. The web test holds the same table.
FIXTURE = np.array([
    [0.0274, -0.0146, 0.0020, 0.0460],
    [0.0213, 0.0149, 0.0075, -0.0338],
    [0.0076, 0.0036, -0.0041, -0.0140],
    [-0.0242, -0.0220, -0.0183, -0.0018],
    [0.0167, -0.0022, 0.0164, 0.0223],
    [0.0112, -0.0096, 0.0111, -0.0097],
    [-0.0009, -0.0193, -0.0008, -0.0021],
    [-0.0020, -0.0012, 0.0082, 0.0077],
    [-0.0033, -0.0144, 0.0063, -0.0092],
    [0.0076, 0.0132, -0.0076, 0.0065],
    [0.0128, -0.0043, -0.0053, 0.0166],
    [0.0124, 0.0167, 0.0050, -0.0310],
    [-0.0144, -0.0111, -0.0045, 0.0021],
    [-0.0192, -0.0189, 0.0040, 0.0145],
    [-0.0151, -0.0029, -0.0034, 0.0089],
    [0.0195, 0.0074, 0.0074, -0.0039],
    [0.0113, -0.0335, -0.0004, 0.0008],
    [-0.0195, 0.0032, -0.0085, 0.0181],
    [-0.0153, 0.0053, -0.0020, 0.0061],
    [-0.0134, -0.0243, 0.0088, -0.0032],
    [-0.0067, 0.0022, -0.0012, 0.0188],
    [-0.0046, -0.0014, -0.0087, 0.0095],
    [0.0130, 0.0178, 0.0281, -0.0297],
    [-0.0065, 0.0153, 0.0314, -0.0190],
    [-0.0613, -0.0074, -0.0425, -0.0193],
    [-0.0375, -0.0034, -0.0283, 0.0004],
    [-0.0049, -0.0137, -0.0046, -0.0214],
    [-0.0075, -0.0194, -0.0133, 0.0308],
    [0.0033, 0.0005, 0.0065, -0.0086],
    [0.0016, 0.0077, 0.0049, -0.0249],
])

# The delta of FIXTURE. The web test pins the same value.
FIXTURE_DELTA = 0.3939942555


def loop_reference(x: np.ndarray) -> tuple[float, np.ndarray]:
    """The formulas of the paper, one pair at a time, with plain loops.

    This is an independent check of the vector code. It uses the
    population moments (divide by T), as the paper does.
    """
    t, n = x.shape
    m = [sum(x[k, i] for k in range(t)) / t for i in range(n)]
    y = [[x[k, i] - m[i] for i in range(n)] for k in range(t)]
    s = [[sum(y[k][i] * y[k][j] for k in range(t)) / t for j in range(n)] for i in range(n)]
    sd = [math.sqrt(s[i][i]) for i in range(n)]
    rbar = sum(s[i][j] / (sd[i] * sd[j]) for i in range(n) for j in range(n) if i != j) / (n * (n - 1))
    f = [[s[i][i] if i == j else rbar * sd[i] * sd[j] for j in range(n)] for i in range(n)]

    def pi(i: int, j: int) -> float:
        return sum((y[k][i] * y[k][j] - s[i][j]) ** 2 for k in range(t)) / t

    def theta(i: int, j: int) -> float:
        # theta_{ii,ij}
        return sum((y[k][i] ** 2 - s[i][i]) * (y[k][i] * y[k][j] - s[i][j]) for k in range(t)) / t

    pi_hat = sum(pi(i, j) for i in range(n) for j in range(n))
    rho_hat = sum(pi(i, i) for i in range(n))
    for i in range(n):
        for j in range(n):
            if i != j:
                rho_hat += rbar / 2 * (sd[j] / sd[i] * theta(i, j) + sd[i] / sd[j] * theta(j, i))
    gamma_hat = sum((f[i][j] - s[i][j]) ** 2 for i in range(n) for j in range(n))
    delta = max(0.0, min(1.0, (pi_hat - rho_hat) / gamma_hat / t))
    shrunk = np.array([[delta * f[i][j] + (1 - delta) * s[i][j] for j in range(n)] for i in range(n)])
    return delta, shrunk * t / (t - 1)


def test_matches_the_loop_reference():
    delta, cov = shrinkage.ledoit_wolf_constant_correlation(FIXTURE)
    ref_delta, ref_cov = loop_reference(FIXTURE)
    assert delta == pytest.approx(ref_delta, abs=1e-12)
    np.testing.assert_allclose(cov, ref_cov, rtol=1e-10, atol=1e-15)


def test_pins_the_fixture_delta_for_the_web_test():
    delta, _ = shrinkage.ledoit_wolf_constant_correlation(FIXTURE)
    assert delta == pytest.approx(FIXTURE_DELTA, abs=1e-9)


def test_keeps_the_sample_variance_of_each_stock():
    _, cov = shrinkage.ledoit_wolf_constant_correlation(FIXTURE)
    sample = np.cov(FIXTURE.T, ddof=1)
    np.testing.assert_allclose(np.diag(cov), np.diag(sample), rtol=1e-12)


def test_uses_the_n_minus_1_scale_of_the_sample_covariance():
    # With delta 0, the result must be the sample covariance with ddof=1,
    # the same scale as covarianceMatrix of the web page.
    _, cov = shrinkage.ledoit_wolf_constant_correlation(FIXTURE)
    delta, _ = shrinkage.ledoit_wolf_constant_correlation(FIXTURE)
    sample = np.cov(FIXTURE.T, ddof=1)
    sd = np.sqrt(np.diag(sample))
    corr = sample / np.outer(sd, sd)
    rbar = (corr.sum() - len(sd)) / (len(sd) * (len(sd) - 1))
    target = rbar * np.outer(sd, sd)
    np.fill_diagonal(target, np.diag(sample))
    np.testing.assert_allclose(cov, delta * target + (1 - delta) * sample, rtol=1e-10)


def test_delta_is_between_0_and_1():
    rng = np.random.default_rng(1)
    for t in (5, 20, 200):
        delta, _ = shrinkage.ledoit_wolf_constant_correlation(rng.normal(0, 0.01, (t, 6)))
        assert 0.0 <= delta <= 1.0


def test_more_days_need_less_shrinkage():
    rng = np.random.default_rng(3)
    factor = rng.normal(0, 0.01, (5000, 1))
    x = 0.5 * factor + rng.normal(0, 0.01, (5000, 5)) * np.array([1, 2, 0.5, 1.5, 3])
    short, _ = shrinkage.ledoit_wolf_constant_correlation(x[:40])
    long, _ = shrinkage.ledoit_wolf_constant_correlation(x)
    assert long < short
    assert long < 0.1


def test_the_result_is_symmetric_and_positive_definite():
    _, cov = shrinkage.ledoit_wolf_constant_correlation(FIXTURE)
    np.testing.assert_allclose(cov, cov.T, atol=1e-18)
    assert np.linalg.eigvalsh(cov).min() > 0


def test_accepts_a_data_frame_and_keeps_the_labels():
    frame = pd.DataFrame(FIXTURE, columns=["A", "B", "C", "D"])
    delta, cov = shrinkage.ledoit_wolf_constant_correlation(frame)
    assert isinstance(cov, pd.DataFrame)
    assert list(cov.columns) == ["A", "B", "C", "D"]
    assert list(cov.index) == ["A", "B", "C", "D"]
    assert delta == pytest.approx(FIXTURE_DELTA, abs=1e-9)


def test_rejects_too_few_days_or_stocks():
    with pytest.raises(ValueError):
        shrinkage.ledoit_wolf_constant_correlation(FIXTURE[:2])
    with pytest.raises(ValueError):
        shrinkage.ledoit_wolf_constant_correlation(FIXTURE[:, :1])


def test_rejects_a_stock_with_no_variance():
    x = FIXTURE.copy()
    x[:, 2] = 0.001
    with pytest.raises(ValueError):
        shrinkage.ledoit_wolf_constant_correlation(x)


def test_rejects_missing_values():
    x = FIXTURE.copy()
    x[3, 1] = np.nan
    with pytest.raises(ValueError):
        shrinkage.ledoit_wolf_constant_correlation(x)


# ─── Shrink the mean by its uncertainty ──────────────────────────────────────
#
# Each stock's forecast moves toward the mean of the forecasts. A stock with a
# larger standard error (a less certain mean) moves more:
#   keep_i = tau^2 / (tau^2 + se_i^2),  new_i = avg + keep_i * (mean_i - avg)
# tau = tau_hat * trust / (1 - trust). The web test uses the same numbers.

# Two quiet stocks and two wild ones: the same mean gap, very different noise.
UNCERTAIN = np.column_stack([
    0.0010 + 0.004 * np.sin(np.arange(60) * 1.3),
    0.0030 + 0.004 * np.cos(np.arange(60) * 0.7),
    0.0010 + 0.030 * np.sin(np.arange(60) * 2.1),
    0.0030 + 0.030 * np.cos(np.arange(60) * 1.9),
])


def by_hand(x: np.ndarray, trust: float):
    t, n = x.shape
    mean = x.mean(axis=0)
    se = x.std(axis=0, ddof=1) / math.sqrt(t)
    avg = mean.mean()
    spread = mean.var(ddof=1)
    tau2_hat = max(spread - (se**2).mean(), (0.25**2) * spread)
    if trust >= 1:
        return mean, np.ones(n), math.sqrt(tau2_hat)
    tau2 = tau2_hat * (trust / (1 - trust)) ** 2
    keep = tau2 / (tau2 + se**2)
    return avg + keep * (mean - avg), keep, math.sqrt(tau2_hat)


@pytest.mark.parametrize("trust", [0.0, 0.3, 0.5, 0.8, 1.0])
def test_uncertainty_shrink_matches_the_formula(trust):
    got_mean, got_keep, got_tau = shrinkage.shrink_mean_by_uncertainty(UNCERTAIN, trust)
    want_mean, want_keep, want_tau = by_hand(UNCERTAIN, trust)
    np.testing.assert_allclose(got_mean, want_mean, rtol=1e-12, atol=1e-15)
    np.testing.assert_allclose(got_keep, want_keep, rtol=1e-12, atol=1e-15)
    assert got_tau == pytest.approx(want_tau, rel=1e-12)


def test_a_less_certain_stock_is_pulled_harder():
    _, keep, _ = shrinkage.shrink_mean_by_uncertainty(UNCERTAIN, 0.5)
    # Stocks 0 and 1 are quiet, 2 and 3 are wild.
    assert keep[0] > keep[2]
    assert keep[1] > keep[3]


def test_trust_0_gives_every_stock_the_mean_and_trust_1_changes_nothing():
    mean = UNCERTAIN.mean(axis=0)
    low, _, _ = shrinkage.shrink_mean_by_uncertainty(UNCERTAIN, 0.0)
    np.testing.assert_allclose(low, np.full(4, mean.mean()), rtol=1e-12)
    high, keep, _ = shrinkage.shrink_mean_by_uncertainty(UNCERTAIN, 1.0)
    np.testing.assert_allclose(high, mean, rtol=1e-12)
    np.testing.assert_allclose(keep, 1.0)


def test_the_mean_of_the_forecasts_does_not_change_when_the_noise_is_equal():
    x = np.column_stack([FIXTURE[:, 0] + d for d in (0.0, 0.001, 0.002, 0.003)])
    shrunk, _, _ = shrinkage.shrink_mean_by_uncertainty(x, 0.5)
    assert shrunk.mean() == pytest.approx(x.mean(axis=0).mean(), rel=1e-12)


def test_pins_the_fixture_values_for_the_web_test():
    shrunk, keep, tau = shrinkage.shrink_mean_by_uncertainty(FIXTURE, 0.5)
    np.testing.assert_allclose(keep, UNCERTAIN_FIXTURE_KEEP, rtol=1e-9)
    np.testing.assert_allclose(shrunk, UNCERTAIN_FIXTURE_MEAN, rtol=1e-9)


def test_uncertainty_shrink_rejects_a_trust_outside_0_to_1():
    with pytest.raises(ValueError):
        shrinkage.shrink_mean_by_uncertainty(FIXTURE, 1.5)
    with pytest.raises(ValueError):
        shrinkage.shrink_mean_by_uncertainty(FIXTURE, -0.1)


# Pinned from by_hand(FIXTURE, 0.5). The web test pins the same values.
UNCERTAIN_FIXTURE_KEEP = np.array([0.016572102352832924, 0.031554072100685886, 0.027337423865006635, 0.016107373818867884])
UNCERTAIN_FIXTURE_MEAN = np.array([-0.0019742883355018457, -0.0020167245838983057, -0.0019085528006642552, -0.0019372304355918996])
