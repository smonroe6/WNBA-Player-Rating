"""Issue #11: with no --season, January-April must not ask for a season that has not started."""
import datetime as dt
import shutil
from pathlib import Path

import pandas as pd
import pytest

import clean
import fetch
import pipeline
import write
import seasons

REPO = Path(__file__).resolve().parent.parent


@pytest.mark.parametrize("day, expected", [
    ((2027, 1, 1), 2026), ((2027, 1, 15), 2026), ((2027, 4, 30), 2026),
    ((2027, 5, 1), 2027), ((2027, 7, 4), 2027), ((2027, 12, 31), 2027),
])
def test_default_season_follows_the_calendar(day, expected):
    assert seasons.default_season(dt.date(*day)) == expected


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    for name in ("Raw", "Cleaned", "Metrics"):
        (tmp_path / name).mkdir()
    (tmp_path / "Metrics" / "CurrentSeasonTeams").mkdir()
    monkeypatch.setattr(write, "RAW_DIR", tmp_path / "Raw")
    monkeypatch.setattr(write, "CLEAN_DIR", tmp_path / "Cleaned")
    monkeypatch.setattr(write, "METRICS_DIR", tmp_path / "Metrics")
    monkeypatch.setattr(write, "TEAMS_DIR", tmp_path / "Metrics" / "CurrentSeasonTeams")
    shutil.copy(REPO / "data/Raw/2026Data.csv", tmp_path / "Raw")
    return tmp_path


def pretend_today(monkeypatch, y, m, d):
    monkeypatch.setattr(seasons, "_today", lambda: dt.date(y, m, d))


def test_january_refreshes_last_season_instead_of_failing(sandbox, monkeypatch):
    pretend_today(monkeypatch, 2027, 1, 15)
    assert pipeline.main(["--from-raw"]) == 0
    assert (sandbox / "Metrics" / "2026Metrics.csv").exists()
    assert not (sandbox / "Metrics" / "2027Metrics.csv").exists()


def test_new_season_with_no_players_yet_falls_back_to_last_season(sandbox, monkeypatch, capsys):
    pretend_today(monkeypatch, 2027, 5, 5)             # season opened, page has no rows yet
    raw = pd.read_csv(sandbox / "Raw" / "2026Data.csv").iloc[0:0]
    raw.to_csv(sandbox / "Raw" / "2027Data.csv", index=False)
    assert pipeline.main(["--from-raw"]) == 0
    assert "using 2026 instead" in capsys.readouterr().out
    assert (sandbox / "Metrics" / "2026Metrics.csv").exists()
    assert not (sandbox / "Metrics" / "2027Metrics.csv").exists()


def test_explicit_season_is_never_replaced(sandbox, monkeypatch):
    pretend_today(monkeypatch, 2027, 1, 15)
    raw = pd.read_csv(sandbox / "Raw" / "2026Data.csv").iloc[0:0]
    raw.to_csv(sandbox / "Raw" / "2027Data.csv", index=False)
    with pytest.raises(ValueError, match="No player rows"):
        pipeline.main(["--season", "2027", "--from-raw"])


def test_empty_new_season_page_leaves_no_raw_file(sandbox, monkeypatch):
    pretend_today(monkeypatch, 2027, 5, 5)
    full = pd.read_csv(sandbox / "Raw" / "2026Data.csv")
    pages = {2027: full.iloc[0:0], 2026: full}          # new page: headers only
    monkeypatch.setattr(fetch, "fetch_html", lambda season, *a, **k: season)
    monkeypatch.setattr(fetch, "parse_raw", lambda season: pages[season].copy())
    assert pipeline.main([]) == 0
    assert not (sandbox / "Raw" / "2027Data.csv").exists()   # nothing for git to commit
    assert (sandbox / "Metrics" / "2026Metrics.csv").exists()


def test_layout_change_is_not_mistaken_for_an_unstarted_season(sandbox, monkeypatch):
    pretend_today(monkeypatch, 2027, 6, 1)
    raw = pd.read_csv(sandbox / "Raw" / "2026Data.csv").rename(columns={"MP": "Minutes"})
    raw.to_csv(sandbox / "Raw" / "2027Data.csv", index=False)
    with pytest.raises(ValueError) as err:
        pipeline.main(["--from-raw"])
    assert not isinstance(err.value, clean.SeasonNotStarted)
