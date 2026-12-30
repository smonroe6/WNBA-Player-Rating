"""Turn a raw Basketball-Reference scrape into tidy per-player tables.

Players are told apart by ``PlayerID``, never by name: two players can share a
name, and one player can be spelled two ways.

Pure DataFrame in, DataFrame out: no network and no file paths.
"""
from __future__ import annotations

import pandas as pd

TEXT_COLS = ["Player", "PlayerID", "Team", "Pos"]
EXPECTED_RAW = ["Player", "PlayerID", "Team", "Pos", "G", "MP", "GS", "FG", "FGA", "FT", "FTA",
                "ORB", "TRB", "AST", "STL", "BLK", "TOV", "PF", "PTS"]


class SeasonNotStarted(ValueError):
    """The season's page exists but has no player rows yet."""


CORE_STATS = ["G", "MP", "FG", "FGA", "FT", "FTA", "ORB", "TRB", "AST", "STL", "BLK",
              "TOV", "PF", "PTS"]


def _strip_marker(names: pd.Series) -> pd.Series:
    """"*" is the source's Hall of Fame marker, not part of the name."""
    return names.astype(str).str.replace(r"\s*\*+$", "", regex=True)


def tidy_names(names: pd.Series) -> pd.Series:
    """A spelling as PlayerNames.csv compares it: no outer spaces, no Hall of Fame marker."""
    return _strip_marker(names.str.strip())


def spellings(raw: pd.DataFrame) -> set:
    """(PlayerID, name) for every player row; header rows and blank IDs or names add nothing."""
    df = raw[["PlayerID", "Player"]].fillna("").astype(str)
    df = df[df["Player"] != "Player"]
    pairs = zip(df["PlayerID"].str.strip(), tidy_names(df["Player"]))
    return {(pid, name) for pid, name in pairs if pid and name}


def _prepare(raw: pd.DataFrame) -> pd.DataFrame:
    """Check the layout and IDs, drop repeated header rows, blanks and exact duplicates."""
    missing = [c for c in EXPECTED_RAW if c not in raw.columns]
    if missing:
        raise ValueError(f"Raw table is missing columns {missing}; page layout changed?")
    df = raw[raw["Player"] != "Player"]          # repeated header rows
    df = df.dropna(subset=["Player"]).drop_duplicates()
    df = df.assign(Player=_strip_marker(df["Player"]))
    blank = df["PlayerID"].fillna("").astype(str).str.strip() == ""
    if blank.any():                              # never write a player on with a blank ID
        raise ValueError(f"Blank PlayerID for {df.loc[blank, 'Player'].tolist()[:5]}")
    return df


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
    tot_ids = df.loc[df["Team"] == "TOT", "PlayerID"]
    df = pd.concat([
        df[df["Team"] == "TOT"],
        df[~df["PlayerID"].isin(tot_ids) & (df["Team"] != "TOT")],
    ], ignore_index=True)

    df = _finish(df)
    dup = df["PlayerID"][df["PlayerID"].duplicated()].unique()
    if len(dup):
        print(f"  WARNING: duplicate player IDs after cleaning: {list(dup)}")
    return df


def clean_team_rows(raw: pd.DataFrame) -> pd.DataFrame:
    """Raw scrape -> one row per player *per team*, never the combined TOT row.

    Traded players get one row for each team they played for, holding only the
    stats earned there. ``Partial`` is 1 for those players (a partial season with
    that team) and 0 for everyone else, whose single row is the whole season.
    """
    df = _prepare(raw)
    traded = set(df.loc[df["Team"] == "TOT", "PlayerID"])
    df = df[df["Team"] != "TOT"].copy()
    df["Partial"] = df["PlayerID"].isin(traded).astype(int)
    return _finish(df.reset_index(drop=True))
