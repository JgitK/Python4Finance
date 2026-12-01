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


def shrink_mean_by_uncertainty(
    returns: np.ndarray | pd.DataFrame,
    trust: float,
) -> tuple[np.ndarray, np.ndarray, float]:
    """Pull each mean return toward the mean of the means, more for a less certain mean.

    This is "regress to the mean" with a separate pull for each stock. The
    standard error of the mean of stock i is se_i = sd_i / sqrt(T). The
    part of its gap from the average that it keeps is

        keep_i = tau^2 / (tau^2 + se_i^2)

    tau is the spread of the true means across the stocks. The data
    estimates it: tau_hat^2 = var(means) - mean(se^2), with a floor of
    (0.25 * sd(means))^2, so the estimate is never 0. `trust` scales it:
    tau = tau_hat * trust / (1 - trust). Thus trust 0 gives every stock the
    average, trust 0.5 uses the estimate of the data, and trust 1 keeps the
    sample means.

    Returns (shrunk means, keep, tau_hat), all in the units of `returns`.
    """
    if not 0.0 <= trust <= 1.0:
        raise ValueError(f"trust must be in [0, 1], got {trust}")
    x = np.asarray(returns, dtype=float)
    if x.ndim != 2 or x.shape[0] < 3 or x.shape[1] < 2:
        raise ValueError("returns must be a table of at least 3 days and 2 stocks")
    t, n = x.shape
    mean = x.mean(axis=0)
    se = x.std(axis=0, ddof=1) / np.sqrt(t)
    avg = mean.mean()
    spread = mean.var(ddof=1)
    tau2_hat = max(spread - float((se**2).mean()), 0.25**2 * spread)
    tau_hat = float(np.sqrt(tau2_hat))
    if trust >= 1.0:
        return mean.copy(), np.ones(n), tau_hat
    tau2 = tau2_hat * (trust / (1.0 - trust)) ** 2
    keep = tau2 / (tau2 + se**2)
    return avg + keep * (mean - avg), keep, tau_hat
