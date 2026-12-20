"""Issue #9: CurrentSeasonTeams must only ever hold the current (highest known) season."""
import shutil
from pathlib import Path
from types import SimpleNamespace

import pandas as pd
import pytest

import pipeline
import write

REPO = Path(__file__).resolve().parent.parent


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    """A throwaway data/ tree; pipeline writes here, never to the real data/."""
    for name in ("Raw", "Cleaned", "Metrics"):
        (tmp_path / name).mkdir()
    teams = tmp_path / "Metrics" / "CurrentSeasonTeams"
    teams.mkdir()
    monkeypatch.setattr(write, "RAW_DIR", tmp_path / "Raw")
    monkeypatch.setattr(write, "CLEAN_DIR", tmp_path / "Cleaned")
    monkeypatch.setattr(write, "METRICS_DIR", tmp_path / "Metrics")
    monkeypatch.setattr(write, "TEAMS_DIR", teams)

    def add_raw(*seasons):
        for s in seasons:
            shutil.copy(REPO / "data" / "Raw" / f"{s}Data.csv", tmp_path / "Raw")

    return SimpleNamespace(add_raw=add_raw, teams=teams, metrics=tmp_path / "Metrics",
                           raw=tmp_path / "Raw")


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
    names = {p.name for p in sandbox.teams.iterdir()}
    assert "2025Metrics.csv" in names
    teams_2025 = {f"{t}.csv" for t in
                  pd.read_csv(REPO / "data" / "Cleaned" / "2025Data.csv")["Team"].unique()}
    assert names == teams_2025 | {"2025Metrics.csv"}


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


def _truncate_raw(raw_dir, season, teams):
    """Make a partial scrape: keep only rows for the given teams."""
    f = raw_dir / f"{season}Data.csv"
    df = pd.read_csv(f)
    df[df["Team"].isin(teams)].to_csv(f, index=False)


def test_partial_current_season_does_not_wipe_other_teams(sandbox):
    sandbox.add_raw(2026)
    pipeline.main(["--season", "2026", "--from-raw"])
    before = {p.name for p in sandbox.teams.iterdir()}
    _truncate_raw(sandbox.raw, 2026, ["ATL", "CHI"])      # truncated scrape

    pipeline.main(["--season", "2026", "--from-raw"])

    assert before <= {p.name for p in sandbox.teams.iterdir()}   # nothing deleted


def test_future_season_is_rejected_and_changes_nothing(sandbox, capsys):
    sandbox.add_raw(2026)
    pipeline.main(["--season", "2026", "--from-raw"])
    before = snapshot(sandbox.teams)
    with pytest.raises(SystemExit):
        pipeline.main(["--season", "2072", "--from-raw"])
    assert snapshot(sandbox.teams) == before
    assert not (sandbox.metrics / "2072Metrics.csv").exists()


def test_stray_future_metrics_file_is_not_treated_as_current(sandbox):
    sandbox.add_raw(2026)
    (sandbox.metrics / "2999Metrics.csv").write_text("Player,Pos\n")
    pipeline.main(["--season", "2026", "--from-raw"])
    assert (sandbox.teams / "2026Metrics.csv").exists()


def test_new_highest_season_alongside_older_ones(sandbox):
    sandbox.add_raw(2025, 2026)
    pipeline.main(["--season", "2026", "2025", "--from-raw"])      # out of order
    assert (sandbox.teams / "2026Metrics.csv").exists()
    assert not (sandbox.teams / "2025Metrics.csv").exists()


def test_crash_after_writing_outputs_prunes_nothing(sandbox):
    """write_combined can fail (e.g. an empty stray metrics file); prune must wait for it."""
    sandbox.add_raw(2026)
    pipeline.main(["--season", "2026", "--from-raw"])
    (sandbox.teams / "XXX.csv").write_text("old\n")
    (sandbox.metrics / "2020Metrics.csv").write_text("")           # makes write_combined crash
    with pytest.raises(pd.errors.EmptyDataError):
        pipeline.main(["--season", "2026", "--from-raw"])
    assert (sandbox.teams / "2026Metrics.csv").exists()   # the run got as far as writing outputs
    assert (sandbox.teams / "XXX.csv").exists()           # ...but pruning never ran
