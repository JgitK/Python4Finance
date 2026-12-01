"""Tests for the daily price update (quant/refresh.py).

The update downloads only the last days of each stock that still trades
and adds them to data/raw_prices.parquet. When the overlap days do not
agree with the stored prices, the source restated the history (a split, for
example), so the update downloads the full history of that stock again.
These tests use a fake download function, not the network.
"""

from __future__ import annotations

import datetime as dt

import duckdb
import pytest

from quant import ingest, nasdaq, refresh


def days(start: str, count: int) -> list[str]:
    """`count` weekdays from `start`."""
    out, d = [], dt.date.fromisoformat(start)
    while len(out) < count:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d += dt.timedelta(days=1)
    return out


def row(ticker: str, date: str, close: float) -> dict:
    return {"ticker": ticker, "date": date, "open": close, "high": close,
            "low": close, "close": close, "volume": 1000}


def write(path, rows):
    ingest.write_prices_parquet(rows, path)


def read(path) -> dict[tuple[str, str], float]:
    got = duckdb.sql(f"select ticker, cast(date as varchar), close from '{path}'").fetchall()
    # The file never holds one day of one stock two times.
    assert len({(t, d) for t, d, _ in got}) == len(got)
    return {(t, d): c for t, d, c in got}


class FakeSource:
    """A price source with a fixed history for each ticker, and a call log."""

    def __init__(self, history: dict[str, dict[str, float]],
                 missing: set[str] = frozenset(), broken: set[str] = frozenset()):
        self.history = history
        self.missing = missing
        self.broken = broken
        self.calls: list[tuple[str, str, str]] = []

    def __call__(self, symbol: str, fromdate: str, todate: str) -> list[dict]:
        self.calls.append((symbol, fromdate, todate))
        if symbol in self.missing:
            raise nasdaq.SymbolNotFound(f"{symbol} is not in the source")
        if symbol in self.broken:
            raise RuntimeError("the service is busy")
        return [row(symbol, d, c) for d, c in sorted(self.history[symbol].items())
                if fromdate <= d <= todate]


OLD = days("2026-09-01", 40)   # 2026-09-01 to 2026-10-26
NEW = days("2026-10-27", 5)    # 2026-10-27 to 2026-11-02
TODAY = "2026-11-03"


def stored(tickers=("AAA", "BBB")):
    return [row(t, d, 100.0 + i) for t in tickers for i, d in enumerate(OLD)]


def full(ticker, scale=1.0):
    """The history of the source: the stored days, then 5 new days."""
    return {d: (100.0 + i) * scale for i, d in enumerate(OLD + NEW)}


def test_adds_the_new_days_and_keeps_the_old_ones(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    write(path, stored())
    source = FakeSource({"AAA": full("AAA"), "BBB": full("BBB")})
    report = refresh.update_prices(path, TODAY, source)
    got = read(path)
    assert len(got) == 2 * (len(OLD) + len(NEW))
    assert got[("AAA", NEW[-1])] == pytest.approx(100.0 + len(OLD) + len(NEW) - 1)
    assert report.last_before == OLD[-1]
    assert report.last_after == NEW[-1]
    assert report.written
    assert sorted(report.updated) == ["AAA", "BBB"]
    assert report.restated == []


def test_asks_only_for_the_recent_days(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    write(path, stored())
    source = FakeSource({"AAA": full("AAA"), "BBB": full("BBB")})
    refresh.update_prices(path, TODAY, source, overlap_days=14)
    start = (dt.date.fromisoformat(OLD[-1]) - dt.timedelta(days=14)).isoformat()
    assert sorted(source.calls) == [("AAA", start, TODAY), ("BBB", start, TODAY)]


def test_downloads_the_full_history_again_when_the_overlap_disagrees(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    write(path, stored())
    # A 2-for-1 split: the source now shows every old price at one half.
    source = FakeSource({"AAA": full("AAA", scale=0.5), "BBB": full("BBB")})
    report = refresh.update_prices(path, TODAY, source, full_from="2022-11-01")
    got = read(path)
    assert report.restated == ["AAA"]
    assert ("AAA", "2022-11-01", TODAY) in source.calls
    # Every AAA row is the restated price, the old days too.
    assert got[("AAA", OLD[0])] == pytest.approx(50.0)
    assert got[("AAA", NEW[-1])] == pytest.approx((100.0 + len(OLD) + len(NEW) - 1) * 0.5)
    assert got[("BBB", OLD[0])] == pytest.approx(100.0)


def test_a_small_revision_of_an_overlap_day_does_not_restate(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    write(path, stored())
    history = full("AAA")
    history[OLD[-1]] *= 1.001  # a revision of 0.1%, under the tolerance of 0.5%
    source = FakeSource({"AAA": history, "BBB": full("BBB")})
    report = refresh.update_prices(path, TODAY, source)
    assert report.restated == []
    assert len(source.calls) == 2
    # The newer value of the source replaces the stored one.
    assert read(path)[("AAA", OLD[-1])] == pytest.approx((100.0 + len(OLD) - 1) * 1.001)


def test_a_stock_that_stopped_trading_is_not_asked(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    gone = [row("GONE", d, 50.0) for d in OLD[:10]]
    write(path, stored() + gone)
    source = FakeSource({"AAA": full("AAA"), "BBB": full("BBB")})
    report = refresh.update_prices(path, TODAY, source, active_days=10)
    assert "GONE" not in [c[0] for c in source.calls]
    assert len([k for k in read(path) if k[0] == "GONE"]) == 10
    assert "GONE" not in report.updated


def test_a_failed_stock_keeps_its_old_rows(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    tickers = [f"T{i:02d}" for i in range(30)]
    write(path, stored(tickers))
    source = FakeSource({t: full(t) for t in tickers}, broken={"T07"})
    report = refresh.update_prices(path, TODAY, source)
    got = read(path)
    assert report.failed == ["T07"]
    assert len([k for k in got if k[0] == "T07"]) == len(OLD)
    assert len([k for k in got if k[0] == "T08"]) == len(OLD) + len(NEW)


def test_too_many_failures_stop_the_update_and_write_nothing(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    write(path, stored(("AAA", "BBB", "CCC")))
    before = path.read_bytes()
    source = FakeSource({t: full(t) for t in ("AAA", "BBB", "CCC")}, broken={"AAA"})
    with pytest.raises(refresh.RefreshError, match="1 of 3"):
        refresh.update_prices(path, TODAY, source, max_failed_share=0.05)
    assert path.read_bytes() == before


def test_a_symbol_that_left_the_source_keeps_its_old_rows(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    tickers = [f"T{i:02d}" for i in range(30)]
    write(path, stored(tickers))
    source = FakeSource({t: full(t) for t in tickers}, missing={"T03"})
    report = refresh.update_prices(path, TODAY, source)
    assert report.missing == ["T03"]
    assert len([k for k in read(path) if k[0] == "T03"]) == len(OLD)


def test_no_new_day_writes_nothing(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    write(path, stored())
    before = path.read_bytes()
    source = FakeSource({"AAA": {d: 100.0 + i for i, d in enumerate(OLD)},
                         "BBB": {d: 100.0 + i for i, d in enumerate(OLD)}})
    report = refresh.update_prices(path, TODAY, source)
    assert not report.written
    assert report.last_after == OLD[-1]
    assert path.read_bytes() == before


def test_only_the_given_symbols_are_asked(tmp_path):
    path = tmp_path / "raw_prices.parquet"
    write(path, stored(("AAA", "BBB", "CCC")))
    source = FakeSource({t: full(t) for t in ("AAA", "BBB", "CCC")})
    report = refresh.update_prices(path, TODAY, source, symbols={"AAA", "CCC", "NEWCO"})
    assert sorted(c[0] for c in source.calls) == ["AAA", "CCC"]
    assert sorted(report.updated) == ["AAA", "CCC"]
    # BBB keeps its old rows.
    assert len([k for k in read(path) if k[0] == "BBB"]) == len(OLD)
