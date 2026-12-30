"""Write the pipeline's CSV files and keep the data/ folder tidy.

Owns every path under data/ (except the page cache, which belongs to fetch.py)
and the rules for what is written, pruned and combined.
"""
from __future__ import annotations

import csv
import datetime as dt
import os
import re
from collections import Counter
from pathlib import Path

import pandas as pd

import clean
import seasons
from metrics import CONTEXT_COLUMNS, METRIC_COLUMNS

ROOT = Path(__file__).resolve().parent
RAW_DIR = ROOT / "data" / "Raw"
CLEAN_DIR = ROOT / "data" / "Cleaned"
METRICS_DIR = ROOT / "data" / "Metrics"
TEAMS_DIR = METRICS_DIR / "CurrentSeasonTeams"
CSV_KW = dict(index=False, sep=",", encoding="utf-8", lineterminator="\n")


def read_raw(season: int) -> pd.DataFrame:
    """The stored scrape, for --from-raw rebuilds."""
    raw = pd.read_csv(RAW_DIR / f"{season}Data.csv")
    if "PlayerID" not in raw.columns:       # saved before IDs were scraped (issue #46)
        raise ValueError(f"The raw file for season {season} has no PlayerID column; download it "
                         f"again (python pipeline.py --season {season} --refresh)")
    return raw


def write_raw(season: int, raw: pd.DataFrame) -> None:
    """The scrape: the page's values, plus PlayerID."""
    raw.to_csv(RAW_DIR / f"{season}Data.csv", **CSV_KW)


def write_cleaned(season: int, cleaned: pd.DataFrame) -> None:
    """One row per player."""
    cleaned.to_csv(CLEAN_DIR / f"{season}Data.csv", **CSV_KW)


def write_team_cleaned(season: int, team_rows: pd.DataFrame) -> None:
    """One row per player per team (traded players split)."""
    team_rows.to_csv(CLEAN_DIR / f"{season}TeamData.csv", **CSV_KW)


NAME_COLUMNS = ["PlayerID", "Name"]


def names_path() -> Path:
    return RAW_DIR.parent / "PlayerNames.csv"     # worked out on each call: tests move RAW_DIR


def _read_names(path: Path) -> set:
    """The (PlayerID, name) pairs already recorded. Anything odd stops the run:
    rewriting a file that was only partly understood would lose spellings.
    """
    if not path.exists():
        return set()
    damaged = f"{path.name} is damaged; fix it or restore it from git"
    try:
        with open(path, encoding="utf-8-sig", newline="") as f:     # -sig: Excel adds a BOM
            rows = [row for row in csv.reader(f, strict=True) if row]
    except (csv.Error, UnicodeDecodeError) as err:
        raise ValueError(f"{damaged} ({err})") from err
    if not rows or rows[0] != NAME_COLUMNS:
        raise ValueError(f"{damaged} (the header must be {','.join(NAME_COLUMNS)})")
    found = set()
    for row in rows[1:]:
        if len(row) != len(NAME_COLUMNS):
            raise ValueError(f"{damaged} (bad row: {row})")
        # tidied like a raw name, so a hand edit cannot add a second copy of a spelling
        pid, name = row[0].strip(), clean.tidy_names(pd.Series([row[1]])).iat[0]
        if not pid or not name:
            raise ValueError(f"{damaged} (bad row: {row})")
        found.add((pid, name))
    return found


def _raw_file_spellings() -> set:
    found = set()
    for path in sorted(RAW_DIR.glob("[0-9][0-9][0-9][0-9]Data.csv")):
        try:
            raw = pd.read_csv(path, dtype=str, keep_default_na=False)
        except (pd.errors.EmptyDataError, pd.errors.ParserError, UnicodeDecodeError) as err:
            raise ValueError(f"data/Raw/{path.name} is damaged; restore it from git "
                             f"(git restore data/Raw/{path.name}) ({err})") from err
        if not {"Player", "PlayerID"} <= set(raw.columns):
            # Saved before IDs were scraped: it has to be downloadable again.
            print(f"  WARNING: {path.name} has no Player or PlayerID column; "
                  "its names were not recorded")
            continue
        found |= clean.spellings(raw)
    return found


def record_names(raw: pd.DataFrame) -> None:
    """Add every spelling in the raw files and in ``raw`` to PlayerNames.csv.

    Call this before ``raw`` replaces a raw file, which may be the only place an
    old spelling is. The file lists players with two or more spellings, and
    nothing already in it is ever removed.
    """
    path = names_path()
    recorded = _read_names(path)
    pairs = recorded | _raw_file_spellings() | clean.spellings(raw)
    count = Counter(pid for pid, _ in pairs)
    listed = {pid for pid, _ in recorded}
    keep = sorted(p for p in pairs if count[p[0]] > 1 or p[0] in listed)
    # Write beside the file and swap it in, so a failed save cannot truncate it.
    tmp = path.with_name(path.name + ".tmp")
    try:
        pd.DataFrame(keep, columns=NAME_COLUMNS).to_csv(tmp, **CSV_KW)
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def make_dirs() -> None:
    for d in (RAW_DIR, CLEAN_DIR, METRICS_DIR, TEAMS_DIR):
        d.mkdir(parents=True, exist_ok=True)


def write_last_updated() -> None:
    (METRICS_DIR / "last_updated.txt").write_text(
        dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") + "\n")


MIN_TEAM_FRACTION = 0.8      # prune only if the new team set is at least this complete


def known_seasons(requested) -> set:
    """Seasons already in data/Metrics plus the ones being built now.

    Nothing later than the current calendar year counts, so a stray file or a
    typo cannot become the "current" season.
    """
    this_year = seasons._today().year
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
    this_year = seasons._today().year
    for path in sorted(METRICS_DIR.glob("[0-9][0-9][0-9][0-9]Metrics.csv")):
        if int(path.name[:4]) > this_year:      # stray or mistyped file
            continue
        df = pd.read_csv(path)
        missing = [c for c in ("PlayerID", *CONTEXT_COLUMNS) if c not in df.columns]
        if missing:
            raise ValueError(f"{path.name} has no {' or '.join(missing)} column; rebuild that "
                             f"season (python pipeline.py --season {path.name[:4]} --from-raw)")
        if (df["PlayerID"].fillna("").astype(str).str.strip() == "").any():
            raise ValueError(f"{path.name} has a blank PlayerID; rebuild that season "
                             f"(python pipeline.py --season {path.name[:4]} --from-raw)")
        frames.append(df.assign(Season=int(path.name[:4])))
    combined = pd.concat(frames)
    combined[["Player", "PlayerID", "Season", "Pos", *CONTEXT_COLUMNS, *METRIC_COLUMNS]].to_csv(
        METRICS_DIR / "AllPlayersMetrics.csv", **CSV_KW)
    print(f"AllPlayersMetrics.csv: seasons {[int(f['Season'].iat[0]) for f in frames]}")
