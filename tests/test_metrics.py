import pandas as pd
import pytest

import metrics
from clean import clean


@pytest.fixture
def row():
    return pd.DataFrame([{
        "G": 10, "MP": 300, "FG": 50, "FGA": 100, "FT": 20, "FTA": 25,
        "ORB": 10, "DRB": 30, "TRB": 40, "AST": 40, "STL": 10, "BLK": 5,
        "TOV": 15, "PF": 20, "PTS": 140,
    }])


def test_efficiency(row):
    # (140+40+40+10-15-50-5)/10
    assert metrics.efficiency(row)[0] == pytest.approx(16.0)


def test_win_score(row):
    # (140+40+10+20+2.5-100-15-12.5-10)/10
    assert metrics.win_score(row)[0] == pytest.approx(7.5)


def test_per_matches_hand_calculation(row):
    nba = 0.68 + (26.77*50 - 35.58*100 + 26.32*20 - 25.47*25 + 42.74*10 + 11.45*30
                  + 29.7*40 + 47.3*10 + 38*5 - 47.9*15 - 18.8*20 + 41.1*140) / 300
    wnba = 0.3289 + (53.35*50 - 29.28*100 + 15.27*20 - 25.34*25 + 47.72*10 + 10.95*30
                     + 31.61*40 + 50.72*10 + 50.68*5 - 45.88*15 - 61.23*20 + 41.1*140) / 300
    assert metrics.nba_per(row)[0] == pytest.approx(nba)
    assert metrics.wnba_per(row)[0] == pytest.approx(wnba)


def test_min_minutes_filter(row):
    small = row.assign(MP=3)
    both = pd.concat([row, small], ignore_index=True)
    assert len(metrics.add_metrics(both)) == 2
    assert len(metrics.add_metrics(both, min_minutes=100)) == 1


def test_missing_columns_raise(row):
    with pytest.raises(ValueError):
        metrics.add_metrics(row.drop(columns=["BLK"]))


def _raw():
    cols = ["Player", "PlayerID", "Team", "Pos", "G", "MP", "G.1", "GS", "MP.1", "FG", "FGA", "FT",
            "FTA", "ORB", "TRB", "AST", "STL", "BLK", "TOV", "PF", "PTS"]
    def r(name, team, g=10):
        return [name, name.lower() + "01w", team, "G", g, 300, g, 5, 300, 50, 100, 20, 25, 10, 40, 40, 10, 5, 15, 20, 140]
    rows = [r("A", "TOT"), r("A", "SEA"), r("A", "LVA"), r("B", "NYL"),
            cols, r("B", "NYL")]  # repeated header row + exact duplicate
    return pd.DataFrame(rows, columns=cols).astype(object)


def test_clean_keeps_tot_and_single_team_only():
    out = clean(_raw())
    assert sorted(out["Player"]) == ["A", "B"]
    assert out.loc[out["Player"] == "A", "Team"].iat[0] == "TOT"
    assert "G.1" not in out and "MP.1" not in out
    assert list(out.columns).index("DRB") == list(out.columns).index("TRB") - 1
    assert (out["DRB"] == 30).all()


def test_clean_survives_missing_duplicate_columns():
    out = clean(_raw().drop(columns=["G.1", "MP.1"]))
    assert len(out) == 2


def test_clean_rejects_layout_change():
    with pytest.raises(ValueError):
        clean(_raw().drop(columns=["STL"]))


def test_from_raw_never_touches_the_network(tmp_path, monkeypatch):
    """CI and offline rebuilds must not contact Basketball-Reference."""
    import shutil
    from pathlib import Path

    import fetch
    import pipeline
    import write

    repo = Path(__file__).resolve().parent.parent
    for name in ("Raw", "Cleaned", "Metrics"):
        (tmp_path / name).mkdir()
    shutil.copy(repo / "data" / "Raw" / "2025Data.csv", tmp_path / "Raw")
    teams = tmp_path / "Metrics" / "CurrentSeasonTeams"
    teams.mkdir()
    monkeypatch.setattr(write, "RAW_DIR", tmp_path / "Raw")
    monkeypatch.setattr(write, "CLEAN_DIR", tmp_path / "Cleaned")
    monkeypatch.setattr(write, "METRICS_DIR", tmp_path / "Metrics")
    monkeypatch.setattr(write, "TEAMS_DIR", teams)

    def boom(*a, **k):
        raise AssertionError("network call during --from-raw")

    monkeypatch.setattr(fetch.requests, "get", boom)
    monkeypatch.setattr(fetch.requests.Session, "request", boom)
    assert pipeline.main(["--season", "2025", "--from-raw"]) == 0
    assert (tmp_path / "Metrics" / "2025Metrics.csv").exists()
    assert not (tmp_path / "Metrics" / "last_updated.txt").exists()


def test_zero_minutes_blank_per_never_inf(row):
    """Issue #19: a 0-minute player gets a blank PER on purpose, never inf."""
    import numpy as np
    zero = row.assign(MP=0, **{c: 0 for c in ["FG", "FGA", "FT", "FTA", "ORB", "DRB", "TRB",
                                              "AST", "STL", "BLK", "TOV", "PF", "PTS"]})
    odd = zero.assign(PTS=5)             # impossible in real data, but must not give inf
    out = metrics.add_metrics(pd.concat([row, zero, odd], ignore_index=True))
    assert out["NBAPER"].iloc[1:].isna().all() and out["WNBAPER"].iloc[1:].isna().all()
    assert not np.isinf(out[["NBAPER", "WNBAPER"]]).any().any()
    assert out["NBAPER"].iat[0] == pytest.approx(metrics.nba_per(row)[0])   # others unchanged
    assert out["WinScore"].notna().all() and out["Efficiency"].notna().all()
