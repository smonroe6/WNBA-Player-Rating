"""Single source of truth for the rating formulas.

Every function takes a DataFrame of season *totals* (the cleaned Basketball-Reference
table, with a ``DRB`` column) and returns a Series.  Both the pipeline and any notebook
should import from here so the formulas cannot drift.
"""
from __future__ import annotations

import pandas as pd

# Coefficients are kept as data so they are easy to read, test and tweak.
NBA_PER_INTERCEPT = 0.68
NBA_PER_WEIGHTS = {
    "FG": 26.77, "FGA": -35.58, "FT": 26.32, "FTA": -25.47,
    "ORB": 42.74, "DRB": 11.45, "AST": 29.7, "STL": 47.3, "BLK": 38.0,
    "TOV": -47.9, "PF": -18.8, "PTS": 41.1,
}

WNBA_PER_INTERCEPT = 0.3289
WNBA_PER_WEIGHTS = {
    "FG": 53.35, "FGA": -29.28, "FT": 15.27, "FTA": -25.34,
    "ORB": 47.72, "DRB": 10.95, "AST": 31.61, "STL": 50.72, "BLK": 50.68,
    "TOV": -45.88, "PF": -61.23, "PTS": 41.1,
}

METRIC_COLUMNS = ["WinScore", "Efficiency", "NBAPER", "WNBAPER"]
# Sample-size columns kept next to the ratings, so anyone reading the files can filter.
CONTEXT_COLUMNS = ["G", "MP"]
REQUIRED_STAT_COLUMNS = [
    "G", "MP", "FG", "FGA", "FT", "FTA", "ORB", "DRB", "TRB",
    "AST", "STL", "BLK", "TOV", "PF", "PTS",
]


def efficiency(df: pd.DataFrame) -> pd.Series:
    """(PTS + TRB + AST + STL - TOV - missed FG - missed FT) per game."""
    return (1 / df["G"]) * (
        df["PTS"] + df["TRB"] + df["AST"] + df["STL"] - df["TOV"]
        - (df["FGA"] - df["FG"]) - (df["FTA"] - df["FT"])
    )


def win_score(df: pd.DataFrame) -> pd.Series:
    """Win Score per game."""
    return (1 / df["G"]) * (
        df["PTS"] + df["TRB"] + df["STL"] + 0.5 * df["AST"] + 0.5 * df["BLK"]
        - df["FGA"] - df["TOV"] - 0.5 * df["FTA"] - 0.5 * df["PF"]
    )


def _weighted_per(df: pd.DataFrame, intercept: float, weights: dict) -> pd.Series:
    total = sum(w * df[col] for col, w in weights.items())
    # A player with no minutes has no per-minute rating: blank by design (issue #19),
    # not 0/0 = NaN by accident or a huge/inf number when a stat is non-zero.
    played = df["MP"] > 0
    return (intercept + (1 / df["MP"].where(played)) * total).where(played)


def nba_per(df: pd.DataFrame) -> pd.Series:
    """PER-style rating using NBA-modelled weights, per minute."""
    return _weighted_per(df, NBA_PER_INTERCEPT, NBA_PER_WEIGHTS)


def wnba_per(df: pd.DataFrame) -> pd.Series:
    """PER-style rating using custom WNBA weights, per minute."""
    return _weighted_per(df, WNBA_PER_INTERCEPT, WNBA_PER_WEIGHTS)


def add_metrics(df: pd.DataFrame, min_minutes: float = 0) -> pd.DataFrame:
    """Return a copy of ``df`` with the four metric columns added.

    ``min_minutes`` drops players with fewer total minutes, because per-minute
    metrics rank tiny samples (a 3-game player) above real starters.
    """
    missing = [c for c in REQUIRED_STAT_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing stat columns: {missing}")
    out = df.copy()
    if min_minutes:
        out = out[out["MP"] >= min_minutes].copy()
    out["Efficiency"] = efficiency(out)
    out["WinScore"] = win_score(out)
    out["NBAPER"] = nba_per(out)
    out["WNBAPER"] = wnba_per(out)
    return out
