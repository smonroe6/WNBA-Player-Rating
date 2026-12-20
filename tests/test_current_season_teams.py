"""Issue #9: CurrentSeasonTeams must only ever hold the current (highest known) season."""
import shutil
from pathlib import Path

import pytest

import pipeline

REPO = Path(__file__).resolve().parent.parent


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    """A throwaway data/ tree; pipeline writes here, never to the real data/."""
    for name in ("Raw", "Cleaned", "Metrics"):
        (tmp_path / name).mkdir()
    teams = tmp_path / "Metrics" / "CurrentSeasonTeams"
    teams.mkdir()
    monkeypatch.setattr(pipeline, "RAW_DIR", tmp_path / "Raw")
    monkeypatch.setattr(pipeline, "CLEAN_DIR", tmp_path / "Cleaned")
    monkeypatch.setattr(pipeline, "METRICS_DIR", tmp_path / "Metrics")
    monkeypatch.setattr(pipeline, "TEAMS_DIR", teams)

    def add_raw(*seasons):
        for s in seasons:
            shutil.copy(REPO / "data" / "Raw" / f"{s}Data.csv", tmp_path / "Raw")

    sandbox.add_raw = add_raw
    sandbox.teams = teams
    sandbox.metrics = tmp_path / "Metrics"
    return sandbox


def snapshot(folder):
    return {p.name: p.read_bytes() for p in sorted(folder.iterdir())}


def test_rebuilding_an_old_season_alone_leaves_current_teams_untouched(sandbox):
    sandbox.add_raw(2025, 2026)
    pipeline.main(["--season", "2025", "2026", "--from-raw"])
    before = snapshot(sandbox.teams)
    assert "2026Metrics.csv" in before and "2025Metrics.csv" not in before

    pipeline.main(["--season", "2025", "--from-raw"])      # old year alone

    assert snapshot(sandbox.teams) == before
    assert (sandbox.metrics / "2025Metrics.csv").exists()   # its own file still rebuilt


def test_a_new_highest_season_writes_the_team_files(sandbox):
    sandbox.add_raw(2025)
    pipeline.main(["--season", "2025", "--from-raw"])
    assert (sandbox.teams / "2025Metrics.csv").exists()
    assert any(p.name not in ("2025Metrics.csv",) for p in sandbox.teams.iterdir())


def test_stale_team_files_are_pruned_and_unrelated_files_kept(sandbox):
    sandbox.add_raw(2026)
    for stale in ("XXX.csv", "2024Metrics.csv"):
        (sandbox.teams / stale).write_text("old\n")
    (sandbox.teams / "notes.txt").write_text("keep me\n")

    pipeline.main(["--season", "2026", "--from-raw"])

    names = {p.name for p in sandbox.teams.iterdir()}
    assert "XXX.csv" not in names and "2024Metrics.csv" not in names
    assert "2026Metrics.csv" in names
    assert (sandbox.teams / "notes.txt").read_text() == "keep me\n"


def test_old_season_run_does_not_prune(sandbox):
    sandbox.add_raw(2025, 2026)
    pipeline.main(["--season", "2025", "2026", "--from-raw"])
    (sandbox.teams / "XXX.csv").write_text("old\n")
    pipeline.main(["--season", "2025", "--from-raw"])
    assert (sandbox.teams / "XXX.csv").exists()
