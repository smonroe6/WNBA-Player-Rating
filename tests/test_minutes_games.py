"""Issue #19: every ratings file carries G and MP; zero-minute players are kept with a blank PER."""
from pathlib import Path

import pandas as pd
import pytest

import pipeline
import write

REPO = Path(__file__).resolve().parent.parent
RAW_COLS = ["Player", "PlayerID", "Team", "Pos", "G", "MP", "GS", "FG", "FGA", "FT", "FTA",
            "ORB", "TRB", "AST", "STL", "BLK", "TOV", "PF", "PTS"]
SEASON_COLS = ["Player", "PlayerID", "Pos", "G", "MP", "WinScore", "Efficiency", "NBAPER", "WNBAPER"]
TEAM_COLS = ["Player", "PlayerID", "Team", "Pos", "G", "MP", "WinScore", "Efficiency", "NBAPER", "WNBAPER"]
ALL_COLS = ["Player", "PlayerID", "Season", "Pos", "G", "MP", "WinScore", "Efficiency", "NBAPER", "WNBAPER"]


def _row(name, g, mp, pts=100):
    # name, id, team, pos, G, MP, GS, FG, FGA, FT, FTA, ORB, TRB, AST, STL, BLK, TOV, PF, PTS
    stats = [0] * 12 if mp == 0 else [40, 90, 10, 12, 8, 30, 20, 5, 3, 10, 15, pts]
    if mp == 0 and pts:
        stats[-1] = pts
    return [name, name.split()[1].lower() + "01w", "SEA", "G", g, mp, 0, *stats]


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    for name in ("Raw", "Cleaned", "Metrics"):
        (tmp_path / name).mkdir()
    (tmp_path / "Metrics" / "CurrentSeasonTeams").mkdir()
    monkeypatch.setattr(write, "RAW_DIR", tmp_path / "Raw")
    monkeypatch.setattr(write, "CLEAN_DIR", tmp_path / "Cleaned")
    monkeypatch.setattr(write, "METRICS_DIR", tmp_path / "Metrics")
    monkeypatch.setattr(write, "TEAMS_DIR", tmp_path / "Metrics" / "CurrentSeasonTeams")
    rows = [_row("Starter Sam", 30, 900), _row("Tiny Tia", 3, 18, pts=40),
            _row("Zero Zoe", 1, 0, pts=5)]
    pd.DataFrame(rows, columns=RAW_COLS).to_csv(tmp_path / "Raw" / "2026Data.csv", index=False)
    return tmp_path


def read(sandbox, name):
    return pd.read_csv(sandbox / "Metrics" / name)


def test_every_output_has_games_and_minutes_in_order(sandbox):
    pipeline.main(["--season", "2026", "--from-raw"])
    assert list(read(sandbox, "2026Metrics.csv").columns) == SEASON_COLS
    assert list(read(sandbox, "2026TeamMetrics.csv").columns) == TEAM_COLS
    assert list(read(sandbox, "AllPlayersMetrics.csv").columns) == ALL_COLS
    cur = sandbox / "Metrics" / "CurrentSeasonTeams"
    assert list(pd.read_csv(cur / "2026Metrics.csv").columns) == TEAM_COLS
    assert list(pd.read_csv(cur / "SEA.csv").columns) == SEASON_COLS
    for name in ("2026Metrics.csv", "2026TeamMetrics.csv", "AllPlayersMetrics.csv"):
        df = read(sandbox, name)
        assert df["G"].dtype.kind == "i" and df["MP"].dtype.kind == "i", name
    tia = read(sandbox, "2026Metrics.csv").set_index("Player").loc["Tiny Tia"]
    assert (tia["G"], tia["MP"]) == (3, 18)


def test_zero_minute_player_is_kept_with_blank_rating_and_logged(sandbox, capsys):
    pipeline.main(["--season", "2026", "--from-raw"])
    out = capsys.readouterr().out
    assert "Zero Zoe" in out and "0 minutes" in out
    for name in ("2026Metrics.csv", "2026TeamMetrics.csv", "AllPlayersMetrics.csv"):
        zoe = read(sandbox, name).set_index("Player").loc["Zero Zoe"]
        assert (zoe["G"], zoe["MP"]) == (1, 0), name
        assert pd.isna(zoe["NBAPER"]) and pd.isna(zoe["WNBAPER"]), name
        assert pd.notna(zoe["WinScore"]) and pd.notna(zoe["Efficiency"]), name
    # the raw text of the file shows an empty cell, not "inf" or "nan"
    text = (sandbox / "Metrics" / "2026Metrics.csv").read_text()
    assert "inf" not in text.lower() and "nan" not in text.lower()
    assert any(l.startswith("Zero Zoe,zoe01w,G,1,0,") and l.endswith(",,") for l in text.splitlines())


def test_min_minutes_drops_small_samples_but_keeps_columns(sandbox):
    pipeline.main(["--season", "2026", "--from-raw", "--min-minutes", "100"])
    for name, cols in (("2026Metrics.csv", SEASON_COLS), ("AllPlayersMetrics.csv", ALL_COLS)):
        df = read(sandbox, name)
        assert list(df.columns) == cols
        assert list(df["Player"]) == ["Starter Sam"] and df["MP"].iat[0] == 900
    assert len(read(sandbox, "2026TeamMetrics.csv")) == 3      # roster pages keep every row


def test_combined_file_refuses_season_files_without_games_and_minutes(sandbox):
    pipeline.main(["--season", "2026", "--from-raw"])
    old = read(sandbox, "2026Metrics.csv").drop(columns=["G", "MP"])
    old.to_csv(sandbox / "Metrics" / "2026Metrics.csv", index=False)
    with pytest.raises(ValueError, match=r"2026Metrics\.csv.*G.*MP|2026Metrics\.csv.*MP.*G"):
        write.write_combined()


METRICS_DIR = REPO / "data" / "Metrics"
COMMITTED = sorted([*METRICS_DIR.glob("[0-9][0-9][0-9][0-9]Metrics.csv"),
                    *METRICS_DIR.glob("[0-9][0-9][0-9][0-9]TeamMetrics.csv"),
                    METRICS_DIR / "AllPlayersMetrics.csv",
                    *(METRICS_DIR / "CurrentSeasonTeams").glob("*.csv")])


@pytest.mark.parametrize("path", COMMITTED, ids=lambda p: str(p.relative_to(METRICS_DIR)))
def test_committed_metrics_files_have_games_and_minutes_on_every_row(path):
    df = pd.read_csv(path)
    assert {"G", "MP"} <= set(df.columns), f"{path.name} lost G or MP"
    assert df[["G", "MP"]].notna().all().all() and (df["G"] >= 0).all()
    assert (df["MP"] >= 0).all()
    zero = df["MP"] == 0
    assert df.loc[~zero, ["NBAPER", "WNBAPER"]].notna().all().all()
    assert df.loc[zero, ["NBAPER", "WNBAPER"]].isna().all().all()    # blank by design


def test_zero_minute_log_survives_min_minutes_and_names_the_team(sandbox, capsys):
    pipeline.main(["--season", "2026", "--from-raw", "--min-minutes", "100"])
    out = capsys.readouterr().out
    assert "Zero Zoe (SEA)" in out and "Tiny Tia" not in out
