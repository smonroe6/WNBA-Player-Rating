#!/usr/bin/env python3
"""Scrape, clean, score and publish WNBA season data.

    python pipeline.py --season 2026              # fetch + rebuild everything for 2026
    python pipeline.py --season 2025 2026         # several seasons
    python pipeline.py --season 2026 --from-raw   # no network: rebuild from data/Raw
    python pipeline.py --season 2026 --min-minutes 100

Writes, for each season:
    data/Raw/{Y}Data.csv                      unmodified scrape
    data/Cleaned/{Y}Data.csv                  one row per player, DRB added
    data/Metrics/{Y}Metrics.csv               metrics without team
    data/Cleaned/{Y}TeamData.csv              one row per player per team (traded players split)
    data/Metrics/{Y}TeamMetrics.csv           metrics for those team rows (team pages use these)
    data/Metrics/CurrentSeasonTeams/{Y}Metrics.csv and {TEAM}.csv   (highest known season only; stale files pruned)
and data/Metrics/AllPlayersMetrics.csv combining every season found on disk.
"""
from __future__ import annotations

import argparse
import datetime as dt
import re
import sys
import time
from io import StringIO
from pathlib import Path

import pandas as pd
import requests

from metrics import CONTEXT_COLUMNS, METRIC_COLUMNS, add_metrics

ROOT = Path(__file__).resolve().parent
RAW_DIR = ROOT / "data" / "Raw"
CLEAN_DIR = ROOT / "data" / "Cleaned"
METRICS_DIR = ROOT / "data" / "Metrics"
TEAMS_DIR = METRICS_DIR / "CurrentSeasonTeams"
CACHE_DIR = ROOT / "data" / ".cache"

URL = "https://www.basketball-reference.com/wnba/years/{season}_totals.html"
USER_AGENT = "WNBA-Player-Rating/1.0 (personal analytics project)"
CSV_KW = dict(index=False, sep=",", encoding="utf-8", lineterminator="\n")
TEXT_COLS = ["Player", "Team", "Pos"]
EXPECTED_RAW = ["Player", "Team", "Pos", "G", "MP", "GS", "FG", "FGA", "FT", "FTA",
                "ORB", "TRB", "AST", "STL", "BLK", "TOV", "PF", "PTS"]


# --------------------------------------------------------------------------- scrape
def fetch_html(season: int, cache_ttl_min: float, retries: int = 4,
               refresh: bool = False) -> str:
    """Download the totals page, using a short-lived on-disk cache and retries."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache = CACHE_DIR / f"{season}_totals.utf8.html"
    if not refresh and cache.exists():
        age_min = (time.time() - cache.stat().st_mtime) / 60
        if age_min < cache_ttl_min:
            print(f"  using cached page ({age_min:.0f} min old)")
            return cache.read_text(encoding="utf-8")

    last_err = None
    for attempt in range(1, retries + 1):
        wait = 5 * 2 ** attempt
        try:
            resp = requests.get(URL.format(season=season),
                                headers={"User-Agent": USER_AGENT}, timeout=30)
            if resp.status_code in (429, 500, 502, 503, 504):
                retry_after = resp.headers.get("Retry-After", "")
                if retry_after.isdigit():       # honor the server's requested pause
                    wait = max(wait, int(retry_after))
                raise requests.HTTPError(f"HTTP {resp.status_code}")
            resp.raise_for_status()
            # Decode the bytes ourselves: without a declared charset `resp.text`
            # guesses ISO-8859-1 and garbles names like Nogić (issue #13).
            try:
                html = resp.content.decode("utf-8")
            except UnicodeDecodeError as err:
                raise SystemExit(f"Season {season} page is not valid UTF-8 ({err}); not saving it.")
            cache.write_text(html, encoding="utf-8")
            return html
        except requests.RequestException as err:
            last_err = err
            if attempt < retries:
                print(f"  attempt {attempt} failed ({err}); sleeping {wait}s")
                time.sleep(wait)
    raise RuntimeError(f"Could not fetch season {season}: {last_err}")


class SeasonNotStarted(ValueError):
    """The season's page exists but has no player rows yet."""


def parse_raw(html: str) -> pd.DataFrame:
    tables = pd.read_html(StringIO(html))
    if not tables:
        raise RuntimeError("No tables found on the page")
    raw = tables[0]
    if "Team" in raw.columns and raw["Team"].isna().mean() > 0.5:
        raise RuntimeError("Table parsed incorrectly (cells merged). lxml 6 is known "
                           "to break this page; keep lxml<6 (see requirements.txt)")
    return raw


# --------------------------------------------------------------------------- clean
CORE_STATS = ["G", "MP", "FG", "FGA", "FT", "FTA", "ORB", "TRB", "AST", "STL", "BLK",
              "TOV", "PF", "PTS"]


def _prepare(raw: pd.DataFrame) -> pd.DataFrame:
    """Check the layout, drop repeated header rows, blanks and exact duplicates."""
    missing = [c for c in EXPECTED_RAW if c not in raw.columns]
    if missing:
        raise ValueError(f"Raw table is missing columns {missing}; page layout changed?")
    df = raw[raw["Player"] != "Player"]          # repeated header rows
    return df.dropna(subset=["Player"]).drop_duplicates()


def _finish(df: pd.DataFrame) -> pd.DataFrame:
    """Drop duplicate G/MP columns, make stats numeric, add DRB before TRB."""
    # Basketball-Reference repeats G and MP as "G.1"/"MP.1"; drop if present.
    df = df.drop(columns=[c for c in ("G.1", "MP.1") if c in df.columns])
    numeric = [c for c in df.columns if c not in TEXT_COLS]
    df[numeric] = df[numeric].apply(pd.to_numeric, errors="coerce")

    bad = df[df[CORE_STATS].isna().any(axis=1)]
    if len(bad):
        print(f"  WARNING: dropping {len(bad)} rows with non-numeric core stats: "
              f"{bad['Player'].tolist()[:5]}")
        df = df.drop(bad.index).reset_index(drop=True)
    if df.empty:
        raise SeasonNotStarted("No player rows left after cleaning (season not started?)")

    df["DRB"] = df["TRB"] - df["ORB"]
    cols = df.columns.tolist()
    cols.remove("DRB")
    cols.insert(cols.index("TRB"), "DRB")
    return df[cols]


def clean(raw: pd.DataFrame) -> pd.DataFrame:
    """Raw scrape -> one row per player (TOT row when traded), numeric, DRB added."""
    df = _prepare(raw)
    tot_players = df.loc[df["Team"] == "TOT", "Player"]
    df = pd.concat([
        df[df["Team"] == "TOT"],
        df[~df["Player"].isin(tot_players) & (df["Team"] != "TOT")],
    ], ignore_index=True)

    df = _finish(df)
    dup = df["Player"][df["Player"].duplicated()].unique()
    if len(dup):
        print(f"  WARNING: duplicate player names after cleaning: {list(dup)}")
    return df


def clean_team_rows(raw: pd.DataFrame) -> pd.DataFrame:
    """Raw scrape -> one row per player *per team*, never the combined TOT row.

    Traded players get one row for each team they played for, holding only the
    stats earned there. ``Partial`` is 1 for those players (a partial season with
    that team) and 0 for everyone else, whose single row is the whole season.
    """
    df = _prepare(raw)
    traded = set(df.loc[df["Team"] == "TOT", "Player"])
    df = df[df["Team"] != "TOT"].copy()
    df["Partial"] = df["Player"].isin(traded).astype(int)
    return _finish(df.reset_index(drop=True))


# ------------------------------------------------------------------------- metrics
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
    raw_path = RAW_DIR / f"{season}Data.csv"
    if from_raw:
        raw = pd.read_csv(raw_path)
    else:
        raw = parse_raw(fetch_html(season, cache_ttl, refresh=refresh))

    cleaned = clean(raw)
    if not from_raw:                 # only keep the page once it cleaned: no empty-season files
        raw.to_csv(raw_path, **CSV_KW)
    cleaned.to_csv(CLEAN_DIR / f"{season}Data.csv", **CSV_KW)

    scored = add_metrics(cleaned, min_minutes=min_minutes)
    scored = scored[["Player", "Team", "Pos", *CONTEXT_COLUMNS, *METRIC_COLUMNS]]
    print(f"  {len(scored)} players scored")

    # Per-team rows (traded players split by team), kept alongside the files above.
    team_rows = clean_team_rows(raw)
    team_rows.to_csv(CLEAN_DIR / f"{season}TeamData.csv", **CSV_KW)
    # Always min_minutes=0: --min-minutes filters the whole-season file, but a roster
    # page needs every team row (the site mutes small samples itself).
    team_scored = add_metrics(team_rows, min_minutes=0)[
        ["Player", "Team", "Pos", *CONTEXT_COLUMNS, *METRIC_COLUMNS]]
    print(f"  {len(team_scored)} player-team rows scored")
    _log_zero_minutes(team_scored)
    return scored, team_scored


def _today() -> dt.date:
    return dt.date.today()      # one place to patch in tests


FIRST_SEASON = 1997          # first WNBA season
SEASON_START_MONTH = 5       # the WNBA season opens in May; before that, "current" is last year


def default_season(today: dt.date = None) -> int:
    """The season to refresh when --season is not given.

    From January to April the new season has not started, so this is last year's;
    from May on it is this year's. (If May has no player rows yet, main falls back.)
    """
    today = today or _today()
    return today.year if today.month >= SEASON_START_MONTH else today.year - 1
MIN_TEAM_FRACTION = 0.8      # prune only if the new team set is at least this complete


def known_seasons(requested) -> set:
    """Seasons already in data/Metrics plus the ones being built now.

    Nothing later than the current calendar year counts, so a stray file or a
    typo cannot become the "current" season.
    """
    this_year = _today().year
    on_disk = {int(p.name[:4]) for p in METRICS_DIR.glob("[0-9][0-9][0-9][0-9]Metrics.csv")}
    return {s for s in on_disk | set(requested) if s <= this_year}


def prune_team_files(keep: set) -> None:
    """Drop team files from earlier seasons or teams that no longer exist.

    Only touches names this pipeline creates ({TEAM}.csv, {year}Metrics.csv);
    anything else in the folder is left alone. Skipped, with a warning, when the
    new season has far fewer teams than the folder holds (a partial scrape must
    not delete the other teams' files).
    """
    def generated(path):
        return re.fullmatch(r"[A-Z]{3}\.csv|\d{4}Metrics\.csv", path.name)

    existing = [p for p in TEAMS_DIR.glob("*.csv") if generated(p)]
    team_files = [p for p in existing if re.fullmatch(r"[A-Z]{3}\.csv", p.name)]
    new_teams = [n for n in keep if re.fullmatch(r"[A-Z]{3}\.csv", n)]
    if team_files and len(new_teams) < MIN_TEAM_FRACTION * len(team_files):
        print(f"  WARNING: only {len(new_teams)} teams vs {len(team_files)} on disk; "
              "looks like a partial scrape, so stale team files were NOT pruned")
        return
    for path in existing:
        if path.name not in keep:
            path.unlink()
            print(f"  removed stale {path.name}")


def write_outputs(season: int, scored: pd.DataFrame, is_current: bool,
                  team_scored: pd.DataFrame = None):
    """Write a season's files. Returns the CurrentSeasonTeams names written, or None."""
    teamless = scored.drop(columns=["Team"]).round(3)
    teamless.to_csv(METRICS_DIR / f"{season}Metrics.csv", **CSV_KW)
    if team_scored is not None:
        team_scored.round(3).to_csv(METRICS_DIR / f"{season}TeamMetrics.csv", **CSV_KW)
    if not is_current:
        return None
    scored.to_csv(TEAMS_DIR / f"{season}Metrics.csv", **CSV_KW)
    written = {f"{season}Metrics.csv"}
    for team, group in scored.round(3).groupby("Team"):
        group.drop(columns=["Team"]).to_csv(TEAMS_DIR / f"{team}.csv", **CSV_KW)
        written.add(f"{team}.csv")
    return written


def write_combined() -> None:
    frames = []
    this_year = _today().year
    for path in sorted(METRICS_DIR.glob("[0-9][0-9][0-9][0-9]Metrics.csv")):
        if int(path.name[:4]) > this_year:      # stray or mistyped file
            continue
        df = pd.read_csv(path)
        missing = [c for c in CONTEXT_COLUMNS if c not in df.columns]
        if missing:
            raise ValueError(f"{path.name} has no {' or '.join(missing)} column; rebuild that "
                             f"season (python pipeline.py --season {path.name[:4]} --from-raw)")
        frames.append(df.assign(Season=int(path.name[:4])))
    combined = pd.concat(frames)
    combined[["Player", "Season", "Pos", *CONTEXT_COLUMNS, *METRIC_COLUMNS]].to_csv(
        METRICS_DIR / "AllPlayersMetrics.csv", **CSV_KW)
    print(f"AllPlayersMetrics.csv: seasons {[int(f['Season'].iat[0]) for f in frames]}")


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
    this_year = _today().year
    bad = [y for y in (args.season or []) if not FIRST_SEASON <= y <= this_year]
    if bad:
        p.error(f"season(s) {bad} out of range {FIRST_SEASON}-{this_year}")

    for d in (RAW_DIR, CLEAN_DIR, METRICS_DIR, TEAMS_DIR):
        d.mkdir(parents=True, exist_ok=True)

    defaulted = args.season is None
    seasons = [default_season()] if defaulted else sorted(set(args.season))
    first = None
    if defaulted:
        try:
            first = build_season(seasons[0], args.min_minutes, args.from_raw, args.cache_ttl, args.refresh)
        except SeasonNotStarted as err:      # only this: a layout change must still fail loudly
            print(f"  {seasons[0]} has no data yet ({err}); using {seasons[0] - 1} instead")
            seasons = [seasons[0] - 1]
    # CurrentSeasonTeams only ever holds the highest season the data knows about,
    # so rebuilding an older year on its own cannot overwrite it.
    current = max(known_seasons(seasons))
    current_files = None
    for i, season in enumerate(seasons):
        if i and not args.from_raw:
            time.sleep(args.delay)
        if first is not None and i == 0:
            scored, team_scored = first
        else:
            scored, team_scored = build_season(season, args.min_minutes, args.from_raw,
                                               args.cache_ttl, args.refresh)
        written = write_outputs(season, scored, is_current=(season == current),
                                team_scored=team_scored)
        if written is not None:
            current_files = written
    write_combined()
    # Prune last: if anything above failed, nothing has been deleted.
    if current_files is not None:
        prune_team_files(current_files)
    if not args.from_raw:
        (METRICS_DIR / "last_updated.txt").write_text(
            dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
