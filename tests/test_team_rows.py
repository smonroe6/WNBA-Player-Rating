"""Issue #6: traded players keep one row per team, alongside the unchanged TOT-based files."""
from pathlib import Path

import pandas as pd
import pytest

import clean
import pipeline
import write
from metrics import add_metrics

REPO = Path(__file__).resolve().parent.parent
SEASONS = sorted(int(p.name[:4]) for p in (REPO / "data/Metrics").glob("*TeamMetrics.csv"))
# Counting stats: a traded player's team rows must add up to the combined TOT row.
ADDITIVE = ["G", "MP", "GS", "FG", "FGA", "3P", "3PA", "2P", "2PA", "FT", "FTA",
            "ORB", "DRB", "TRB", "AST", "STL", "BLK", "TOV", "PF", "PTS"]
BONNER = "bonnede01w"          # DeWanna Bonner, traded in 2026


def raw(season):
    return pd.read_csv(REPO / "data" / "Raw" / f"{season}Data.csv")


@pytest.mark.parametrize("season", SEASONS)
def test_team_rows_add_up_to_tot_for_every_traded_player(season):
    rows = clean.clean_team_rows(raw(season))
    tot = clean.clean(raw(season))
    tot = tot[tot["Team"] == "TOT"].set_index("PlayerID")
    assert len(tot) > 0
    assert "TOT" not in set(rows["Team"])
    sums = rows[rows["PlayerID"].isin(tot.index)].groupby("PlayerID")[ADDITIVE].sum()
    assert set(sums.index) == set(tot.index)            # every traded player has team rows
    pd.testing.assert_frame_equal(sums.sort_index(), tot[ADDITIVE].sort_index(),
                                  check_dtype=False, check_names=False)


@pytest.mark.parametrize("season", SEASONS)
def test_single_team_players_are_unchanged_and_not_partial(season):
    rows = clean.clean_team_rows(raw(season))
    whole = clean.clean(raw(season))
    singles = whole[whole["Team"] != "TOT"].set_index("PlayerID")
    mine = rows[~rows["PlayerID"].isin(rows.loc[rows["Partial"] == 1, "PlayerID"])].set_index("PlayerID")
    assert set(mine.index) == set(singles.index)
    assert (mine["Partial"] == 0).all()
    pd.testing.assert_frame_equal(mine[singles.columns].sort_index(), singles.sort_index())


def test_bonner_is_on_phoenix_with_her_phoenix_stats():
    rows = clean.clean_team_rows(raw(2026))
    b = rows[rows["PlayerID"] == BONNER].set_index("Team")
    assert set(b.index) == {"PHO", "ATL"}
    assert (b.loc["PHO", "G"], b.loc["PHO", "MP"]) == (37, 1021)
    assert (b.loc["ATL", "G"], b.loc["ATL", "MP"]) == (5, 104)
    assert (b["Partial"] == 1).all()


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    for name in ("Raw", "Cleaned", "Metrics"):
        (tmp_path / name).mkdir()
    (tmp_path / "Metrics" / "CurrentSeasonTeams").mkdir()
    monkeypatch.setattr(write, "RAW_DIR", tmp_path / "Raw")
    monkeypatch.setattr(write, "CLEAN_DIR", tmp_path / "Cleaned")
    monkeypatch.setattr(write, "METRICS_DIR", tmp_path / "Metrics")
    monkeypatch.setattr(write, "TEAMS_DIR", tmp_path / "Metrics" / "CurrentSeasonTeams")
    (tmp_path / "Raw" / "2026Data.csv").write_bytes((REPO / "data/Raw/2026Data.csv").read_bytes())
    return tmp_path


def test_pipeline_writes_team_files_and_leaves_existing_files_identical(sandbox):
    assert pipeline.main(["--season", "2026", "--from-raw"]) == 0
    for rel in ("Metrics/2026Metrics.csv", "Cleaned/2026Data.csv"):
        assert (sandbox / rel).read_bytes() == (REPO / "data" / rel).read_bytes(), rel
    stints = pd.read_csv(sandbox / "Cleaned" / "2026TeamData.csv")
    metrics = pd.read_csv(sandbox / "Metrics" / "2026TeamMetrics.csv")
    assert list(metrics.columns) == ["Player", "PlayerID", "Team", "Pos", "G", "MP", "WinScore",
                                     "Efficiency", "NBAPER", "WNBAPER"]
    assert len(metrics) == len(stints) and "Partial" in stints.columns
    # AllPlayersMetrics must still count each player once
    allp = pd.read_csv(sandbox / "Metrics" / "AllPlayersMetrics.csv")
    assert allp["PlayerID"].notna().all()
    assert not allp.duplicated(["PlayerID", "Season"]).any()


def test_team_metrics_are_computed_from_team_stats_not_the_total(sandbox):
    pipeline.main(["--season", "2026", "--from-raw"])
    m = pd.read_csv(sandbox / "Metrics" / "2026TeamMetrics.csv")
    stints = pd.read_csv(sandbox / "Cleaned" / "2026TeamData.csv")
    pho = stints[(stints["PlayerID"] == BONNER) & (stints["Team"] == "PHO")]
    want = add_metrics(pho)["WNBAPER"].iat[0]
    got = m[(m["PlayerID"] == BONNER) & (m["Team"] == "PHO")]["WNBAPER"].iat[0]
    assert got == pytest.approx(want, abs=0.0006)
    whole = pd.read_csv(sandbox / "Metrics" / "2026Metrics.csv")
    assert got != whole[whole["PlayerID"] == BONNER]["WNBAPER"].iat[0]


def test_min_minutes_filters_whole_season_but_not_team_rows(sandbox):
    pipeline.main(["--season", "2026", "--from-raw", "--min-minutes", "200"])
    m = pd.read_csv(sandbox / "Metrics" / "2026TeamMetrics.csv")
    b = m[m["PlayerID"] == BONNER]
    assert set(b["Team"]) == {"PHO", "ATL"}          # roster pages keep the 104-minute ATL row
    whole = pd.read_csv(sandbox / "Metrics" / "2026Metrics.csv")
    assert (whole["PlayerID"] == BONNER).sum() == 1
    assert len(m) == len(pd.read_csv(sandbox / "Cleaned" / "2026TeamData.csv"))