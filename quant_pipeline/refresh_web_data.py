"""The daily refresh of the web page data.

Three steps, in order:

  1. Add the newest trading days to data/raw_prices.parquet (quant.refresh).
  2. Build the dbt models. The dbt tests check the new data too: a large
     move that the corporate_actions seed does not explain stops the build.
  3. Write the JSON files of the page to web/public/data (quant.export_web).
     The leaders of every ranking window (1M, 6M, 1Y, 2Y) are calculated
     here, so the page switches between them with no new calculation.

A failed step stops the refresh, so the page keeps the data of the last
good day. The GitHub workflow .github/workflows/daily-web-data.yml runs
this file each weekday after the US market closes.

Run it from the quant_pipeline folder:

    python refresh_web_data.py
    python refresh_web_data.py --today 2026-12-01
    python refresh_web_data.py --force     # build and export with no new day
"""

from __future__ import annotations

import argparse
import datetime as dt
import sys

import run_pipeline
from quant import export_web, ingest, refresh


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Refresh the data of the web page.")
    parser.add_argument("--today", default=dt.date.today().isoformat())
    parser.add_argument("--pause", type=float, default=1.0)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--force", action="store_true",
                        help="Build and export also when the price file did not change.")
    args = parser.parse_args(argv)

    print("Step 1 of 3: add the newest trading days ...", flush=True)
    try:
        report = refresh.update_prices(
            ingest.PRICES_FILE, args.today, refresh.nasdaq_fetch(args.pause), workers=args.workers,
            symbols=refresh.sp500_symbols(args.today, args.today), progress_every=100)
    except refresh.RefreshError as error:
        print(f"STOP: {error}", file=sys.stderr)
        return 1
    print(f"  Last date {report.last_before} -> {report.last_after}: {len(report.updated)} stocks updated, "
          f"{report.rows_added} new rows, {len(report.restated)} restated, {len(report.failed)} failed, "
          f"{len(report.missing)} not in the source.", flush=True)
    if report.restated:
        print(f"  Restated (full history again): {' '.join(report.restated)}")
    if report.failed:
        print(f"  Failed (old rows kept): {' '.join(report.failed)}")
    if not report.written and not args.force:
        print("No new trading day. Nothing else to do.")
        return 0

    print("Step 2 of 3: build the dbt models ...", flush=True)
    run_pipeline.build_dbt("sp500")

    print("Step 3 of 3: write the JSON files of the page ...", flush=True)
    export_web.main()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
