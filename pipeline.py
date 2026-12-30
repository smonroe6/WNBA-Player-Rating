#!/usr/bin/env python3
"""Scrape, clean, score and publish WNBA season data.

    python pipeline.py --season 2026              # fetch + rebuild everything for 2026
    python pipeline.py --season 2025 2026         # several seasons
    python pipeline.py --season 2026 --from-raw   # no network: rebuild from data/Raw
    python pipeline.py --season 2026 --min-minutes 100

Writes, for each season:
    data/Raw/{Y}Data.csv                      the scrape, plus PlayerID from the page links
    data/Cleaned/{Y}Data.csv                  one row per player, DRB added
    data/Metrics/{Y}Metrics.csv               metrics without team
    data/Cleaned/{Y}TeamData.csv              one row per player per team (traded players split)
    data/Metrics/{Y}TeamMetrics.csv           metrics for those team rows (team pages use these)
    data/Metrics/CurrentSeasonTeams/{Y}Metrics.csv and {TEAM}.csv   (highest known season only; stale files pruned)
and data/Metrics/AllPlayersMetrics.csv combining every season found on disk.
Every file above has PlayerID (Basketball-Reference's) after Player; players are matched on it.

Also kept: data/PlayerNames.csv, every spelling of each player who has had two or more.
"""
from __future__ import annotations

import argparse
import sys
import time

import pandas as pd

import clean
import fetch
import seasons
import write
from metrics import CONTEXT_COLUMNS, METRIC_COLUMNS, add_metrics


def _log_zero_minutes(scored: pd.DataFrame) -> None:
    """Zero-minute rows are kept with a blank PER (issue #19); say who they are.

    Called with the per-team rows, which are never filtered by --min-minutes and
    include every stint of a traded player.
    """
    zero = scored[scored["MP"] == 0]
    if len(zero):
        who = ", ".join(f"{p} ({t})" for p, t in zip(zero["Player"], zero["Team"]))
        print(f"  {len(zero)} player-team row(s) with 0 minutes have a blank PER: {who}")


def build_season(season: int, min_minutes: float, from_raw: bool, cache_ttl: float,
                 refresh: bool):
    """Returns (scored, team_scored): one row per player, and one row per player per team."""
    print(f"[{season}]")
    if from_raw:
        raw = write.read_raw(season)
    else:
        raw = fetch.parse_raw(fetch.fetch_html(season, cache_ttl, refresh=refresh))

    cleaned = clean.clean(raw)
    write.record_names(raw)          # before write_raw, which may erase the only old spelling
    if not from_raw:                 # only keep the page once it cleaned: no empty-season files
        write.write_raw(season, raw)
    write.write_cleaned(season, cleaned)

    scored = add_metrics(cleaned, min_minutes=min_minutes)
    scored = scored[["Player", "PlayerID", "Team", "Pos", *CONTEXT_COLUMNS, *METRIC_COLUMNS]]
    print(f"  {len(scored)} players scored")

    # Per-team rows (traded players split by team), kept alongside the files above.
    team_rows = clean.clean_team_rows(raw)
    write.write_team_cleaned(season, team_rows)
    # Always min_minutes=0: --min-minutes filters the whole-season file, but a roster
    # page needs every team row (the site mutes small samples itself).
    team_scored = add_metrics(team_rows, min_minutes=0)[
        ["Player", "PlayerID", "Team", "Pos", *CONTEXT_COLUMNS, *METRIC_COLUMNS]]
    print(f"  {len(team_scored)} player-team rows scored")
    _log_zero_minutes(team_scored)
    return scored, team_scored


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--season", type=int, nargs="+", default=None,
                   help="season year(s); default: this year from May on, last year before "
                        "that (and last year if this season has no players yet)")
    p.add_argument("--min-minutes", type=float, default=0,
                   help="drop players below this many total minutes (default 0 = keep all). "
                        "Applies to every metrics file written, including AllPlayersMetrics.csv")
    p.add_argument("--from-raw", action="store_true",
                   help="skip the network; rebuild from data/Raw")
    p.add_argument("--refresh", action="store_true", help="ignore the page cache")
    p.add_argument("--cache-ttl", type=float, default=30,
                   help="minutes a cached page is reused (default 30)")
    p.add_argument("--delay", type=float, default=4,
                   help="seconds to wait between requests (default 4)")
    args = p.parse_args(argv)
    this_year = seasons._today().year
    bad = [y for y in (args.season or []) if not seasons.FIRST_SEASON <= y <= this_year]
    if bad:
        p.error(f"season(s) {bad} out of range {seasons.FIRST_SEASON}-{this_year}")

    write.make_dirs()

    defaulted = args.season is None
    to_build = [seasons.default_season()] if defaulted else sorted(set(args.season))
    first = None
    if defaulted:
        try:
            first = build_season(to_build[0], args.min_minutes, args.from_raw, args.cache_ttl, args.refresh)
        except clean.SeasonNotStarted as err:      # only this: a layout change must still fail loudly
            print(f"  {to_build[0]} has no data yet ({err}); using {to_build[0] - 1} instead")
            to_build = [to_build[0] - 1]
    # CurrentSeasonTeams only ever holds the highest season the data knows about,
    # so rebuilding an older year on its own cannot overwrite it.
    current = max(write.known_seasons(to_build))
    current_files = None
    for i, season in enumerate(to_build):
        if i and not args.from_raw:
            time.sleep(args.delay)
        if first is not None and i == 0:
            scored, team_scored = first
        else:
            scored, team_scored = build_season(season, args.min_minutes, args.from_raw,
                                               args.cache_ttl, args.refresh)
        written = write.write_outputs(season, scored, is_current=(season == current),
                                      team_scored=team_scored)
        if written is not None:
            current_files = written
    write.write_combined()
    # Prune last: if anything above failed, nothing has been deleted.
    if current_files is not None:
        write.prune_team_files(current_files)
    if not args.from_raw:
        write.write_last_updated()
    return 0


if __name__ == "__main__":
    sys.exit(main())
