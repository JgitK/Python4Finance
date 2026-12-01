"""Add the newest trading days to the price file, for the daily refresh.

`quant.ingest` downloads the full history of every symbol. That takes a
long time, and the daily refresh does not need it. This module downloads
only the last days of each stock that still trades, and adds them to
data/raw_prices.parquet.

The new download starts `overlap_days` before the last stored date, so some
days are in the file and in the download. When the closes of those days do
not agree (more than `tolerance`), the source restated the history of the
stock, for example after a split. Then the module downloads the full
history of that stock again and replaces all of its rows.

A stock that fails keeps its old rows. When too many stocks fail, the
module raises RefreshError and writes nothing, so a bad day of the source
does not give the page a half-updated file.

Run it from the quant_pipeline folder:

    python -m quant.refresh                # up to today
    python -m quant.refresh --today 2026-12-01
"""

from __future__ import annotations

import argparse
import datetime as dt
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

import duckdb
import pandas as pd
import requests

from quant import ingest, nasdaq, universe

Fetch = Callable[[str, str, str], list[dict[str, Any]]]


class RefreshError(RuntimeError):
    """Too many stocks failed. Nothing was written."""


@dataclass
class RefreshReport:
    last_before: str
    last_after: str
    written: bool = False
    updated: list[str] = field(default_factory=list)
    restated: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    rows_added: int = 0


def read_prices(path: Path) -> pd.DataFrame:
    frame = duckdb.sql(
        f"select ticker, cast(date as varchar) as date, open, high, low, close, volume "
        f"from '{path}'").df()
    return frame


def write_prices(frame: pd.DataFrame, path: Path) -> None:
    """Write the prices with the column types of ingest.write_prices_parquet. Replace the file at the end."""
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        staging = Path(tmp) / "prices.parquet"
        duckdb.sql(
            f"""
            copy (
                select cast(ticker as varchar) as ticker, cast(date as date) as date,
                       cast(open as double) as open, cast(high as double) as high,
                       cast(low as double) as low, cast(close as double) as close,
                       cast(volume as bigint) as volume
                from frame order by ticker, date
            ) to '{staging}' (format parquet, compression zstd)
            """
        )
        staging.replace(path)


def _shift(day: str, days: int) -> str:
    return (dt.date.fromisoformat(day) + dt.timedelta(days=days)).isoformat()


def _disagrees(old: pd.DataFrame, new: pd.DataFrame, tolerance: float) -> bool:
    """True when a close of a day in both tables differs by more than `tolerance`."""
    both = old.merge(new, on="date", suffixes=("_old", "_new"))
    if both.empty:
        return False
    ratio = both["close_new"] / both["close_old"] - 1.0
    return bool((ratio.abs() > tolerance).any())


def update_prices(path: Path, today: str, fetch: Fetch, *,
                  overlap_days: int = 14, active_days: int = 10,
                  tolerance: float = 0.005, workers: int = 3,
                  full_from: str = ingest.DEFAULT_FROMDATE,
                  max_failed_share: float = 0.05,
                  symbols: set[str] | None = None,
                  progress_every: int = 0) -> RefreshReport:
    """Add the days after the last stored date. See the module docstring.

    `fetch(symbol, fromdate, todate)` returns price records as
    `ingest.download_symbol` does. A stock is active when it has a row
    within `active_days` calendar days of the last stored date. Only active
    stocks are asked. With `symbols`, only the active stocks in that set
    are asked, and the other stocks keep their rows.
    """
    stored = read_prices(path)
    last = stored["date"].max()
    report = RefreshReport(last_before=last, last_after=last)
    last_by_ticker = stored.groupby("ticker")["date"].max()
    active = sorted(last_by_ticker[last_by_ticker >= _shift(last, -active_days)].index)
    if symbols is not None:
        active = [s for s in active if s in symbols]
    start = _shift(last, -overlap_days)

    def task(symbol: str) -> tuple[str, str, Any]:
        try:
            recent = pd.DataFrame(fetch(symbol, start, today))
            if recent.empty:
                return symbol, "empty", None
            old = stored[stored["ticker"] == symbol]
            if _disagrees(old[["date", "close"]], recent[["date", "close"]], tolerance):
                return symbol, "restated", pd.DataFrame(fetch(symbol, full_from, today))
            return symbol, "updated", recent
        except nasdaq.SymbolNotFound:
            return symbol, "missing", None
        except Exception as error:  # noqa: BLE001 - report and continue.
            print(f"  WARN {symbol}: {error}", file=sys.stderr, flush=True)
            return symbol, "failed", None

    results: dict[str, tuple[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for symbol, state, frame in pool.map(task, active):
            results[symbol] = (state, frame)
            if progress_every and len(results) % progress_every == 0:
                print(f"  {len(results)} of {len(active)} stocks", flush=True)

    report.failed = sorted(s for s, (state, _) in results.items() if state == "failed")
    report.missing = sorted(s for s, (state, _) in results.items() if state == "missing")
    if active and len(report.failed) / len(active) > max_failed_share:
        raise RefreshError(
            f"{len(report.failed)} of {len(active)} stocks failed: {' '.join(report.failed[:20])}. "
            "Nothing was written. Run the refresh again later.")

    keep = [stored]
    drop: list[pd.Series] = []
    changed = False
    for symbol, (state, frame) in sorted(results.items()):
        if state == "restated":
            report.restated.append(symbol)
            drop.append(stored["ticker"] == symbol)
            keep.append(frame)
            changed = True
        elif state == "updated":
            first = frame["date"].min()
            old = stored[(stored["ticker"] == symbol) & (stored["date"] >= first)]
            new_days = set(frame["date"]) - set(old["date"])
            merged = old.merge(frame, on="date", suffixes=("_old", "_new"))
            revised = bool(((merged["close_new"] - merged["close_old"]).abs() > 1e-12).any())
            if new_days or revised:
                report.updated.append(symbol)
                report.rows_added += len(new_days)
                drop.append((stored["ticker"] == symbol) & (stored["date"] >= first))
                keep.append(frame)
                changed = True

    if not changed:
        return report
    mask = pd.Series(False, index=stored.index)
    for m in drop:
        mask |= m
    keep[0] = stored[~mask]
    out = pd.concat(keep, ignore_index=True)[ingest.PRICE_COLUMNS]
    out["date"] = out["date"].astype(str)
    write_prices(out, path)
    report.written = True
    report.last_after = out["date"].max()
    return report


def sp500_symbols(start: str, end: str) -> set[str]:
    """The S&P 500 members between `start` and `end`, and the benchmark.

    The web page shows only S&P 500 stocks. The Nasdaq universe of the
    backtest has more than 1,000 other stocks, and the daily refresh does
    not need them: with them, it takes approximately 30 minutes.
    """
    seed = ingest.ROOT / "dbt" / "seeds" / "sp500_membership.csv"
    return set(ingest.download_symbols(seed, start, end))


def nasdaq_fetch(pause: float) -> Fetch:
    """The real download function: the nasdaq API, then a short wait."""
    def fetch(symbol: str, fromdate: str, todate: str) -> list[dict[str, Any]]:
        assetclass = "etf" if symbol == universe.BENCHMARK else "stocks"
        records = ingest.download_symbol(symbol, fromdate, todate, requests.Session(), assetclass=assetclass)
        time.sleep(pause)
        return records
    return fetch


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Add the newest trading days to the price file.")
    parser.add_argument("--today", default=dt.date.today().isoformat())
    parser.add_argument("--pause", type=float, default=1.0)
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args(argv)
    report = update_prices(ingest.PRICES_FILE, args.today, nasdaq_fetch(args.pause), workers=args.workers,
                           symbols=sp500_symbols(args.today, args.today), progress_every=100)
    print(f"Last date: {report.last_before} -> {report.last_after}. "
          f"{len(report.updated)} stocks updated, {report.rows_added} new rows, "
          f"{len(report.restated)} restated ({' '.join(report.restated)}), "
          f"{len(report.failed)} failed ({' '.join(report.failed)}), "
          f"{len(report.missing)} not in the source.")
    if not report.written:
        print("No new data. The file did not change.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
