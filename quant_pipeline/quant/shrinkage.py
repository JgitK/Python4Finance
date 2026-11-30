"""Ledoit-Wolf shrinkage of the covariance, with the constant-correlation target.

Ledoit and Wolf (2004), "Honey, I shrunk the sample covariance matrix",
Journal of Portfolio Management 30(4), 110-119.

The sample covariance has much noise when there are few days for each
stock. Shrinkage pulls it toward a simple target:

    shrunk = delta * target + (1 - delta) * sample

The target keeps the sample variance of each stock. Each pair gets the
same correlation: the mean of the sample correlations. The function
calculates delta from the data, so it needs no parameter.

Do not use `sklearn.covariance.LedoitWolf` for this. It uses a different
target (the mean variance times the identity). That target pulls each
variance toward the mean, so a very volatile stock seems calmer
(docs/web_chapter_tame.md).

The web page has the same function (`ledoitWolfConstantCorrelation` in
`web/lib/portfolio.ts`). The tests of both use the same fixture.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def ledoit_wolf_constant_correlation(
    returns: np.ndarray | pd.DataFrame,
) -> tuple[float, np.ndarray | pd.DataFrame]:
    """Shrink the sample covariance toward the constant-correlation target.

    `returns` holds one row for each day and one column for each stock,
    with no missing value.

    Returns (delta, covariance). delta is in [0, 1]. The covariance has
    the n - 1 scale of `np.cov(..., ddof=1)` and `DataFrame.cov()`, so it
    can replace the sample covariance directly. A DataFrame input gives a
    DataFrame output with the same labels.
    """
    labels = list(returns.columns) if isinstance(returns, pd.DataFrame) else None
    x = np.asarray(returns, dtype=float)
    if x.ndim != 2:
        raise ValueError("returns must be a 2-D table: days x stocks")
    t, n = x.shape
    if t < 3:
        raise ValueError(f"need at least 3 days, got {t}")
    if n < 2:
        raise ValueError(f"need at least 2 stocks, got {n}")
    if not np.isfinite(x).all():
        raise ValueError("returns has missing or infinite values")

    if (np.ptp(x, axis=0) == 0).any():
        raise ValueError("a stock has no variance")

    # The paper uses the population moments (divide by t).
    y = x - x.mean(axis=0)
    sample = y.T @ y / t
    var = np.diag(sample)
    sd = np.sqrt(var)

    corr = sample / np.outer(sd, sd)
    rbar = (corr.sum() - n) / (n * (n - 1))
    target = rbar * np.outer(sd, sd)
    np.fill_diagonal(target, var)

    # pi: the sum of the asymptotic variances of the sample entries.
    y2 = y**2
    pi_mat = y2.T @ y2 / t - sample**2
    pi_hat = pi_mat.sum()

    # rho: the sum of the asymptotic covariances of the target and the sample.
    # theta[i, j] = theta_{ii,ij} = mean(y_i^3 y_j) - s_ii s_ij.
    theta = (y**3).T @ y / t - var[:, None] * sample
    # The paper sums rbar / 2 * (a_ij + a_ji) over the pairs i != j, with
    # a_ij = (sd_j / sd_i) * theta_{ii,ij}. Each a_ij occurs two times in
    # that sum, so the sum is rbar * (the sum of a_ij over i != j).
    ratio = sd[None, :] / sd[:, None]  # ratio[i, j] = sd_j / sd_i
    off = ratio * theta
    np.fill_diagonal(off, 0.0)
    rho_hat = np.trace(pi_mat) + rbar * off.sum()

    # gamma: the distance between the target and the sample.
    gamma_hat = ((target - sample) ** 2).sum()

    if gamma_hat <= 0:
        delta = 0.0
    else:
        delta = float(min(1.0, max(0.0, (pi_hat - rho_hat) / gamma_hat / t)))

    shrunk = (delta * target + (1 - delta) * sample) * t / (t - 1)
    if labels is not None:
        return delta, pd.DataFrame(shrunk, index=labels, columns=labels)
    return delta, shrunk
