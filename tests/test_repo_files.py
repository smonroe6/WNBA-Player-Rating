"""Issue #22: tracked junk files and files the pipeline does not produce must be caught."""
import subprocess
from pathlib import Path

import pytest

import check_repo_files
from check_repo_files import find_problems

REPO = Path(__file__).resolve().parent.parent

CLEAN = [
    "README.md", "pipeline.py", "assets/site.js", ".github/workflows/pr-checks.yml",
    "data/Raw/2026Data.csv", "data/Cleaned/2026Data.csv", "data/Cleaned/2026TeamData.csv",
    "data/Metrics/2026Metrics.csv", "data/Metrics/2026TeamMetrics.csv",
    "data/Metrics/AllPlayersMetrics.csv", "data/Metrics/last_updated.txt",
    "data/Metrics/CurrentSeasonTeams/ATL.csv", "data/Metrics/CurrentSeasonTeams/2026Metrics.csv",
]


def test_clean_repo_passes():
    assert find_problems(CLEAN) == []


def test_a_future_season_is_allowed():
    assert find_problems(["data/Raw/2027Data.csv", "data/Metrics/2027TeamMetrics.csv"]) == []


@pytest.mark.parametrize("path", [
    ".DS_Store", "data/Metrics/.DS_Store", "assets/sub/.DS_Store",
    "Thumbs.db", "assets/._site.css", "pipeline.pyc", "tests/__pycache__/x.cpython-312.pyc",
])
def test_junk_files_fail(path):
    assert len(find_problems(CLEAN + [path])) == 1


@pytest.mark.parametrize("path", [
    "data/Metrics/notes.txt", "data/Metrics/2024TeamFile.csv", "data/.cache/page.html",
    "data/Raw/2026Data.csv.bak", "data/Metrics/CurrentSeasonTeams/atl.csv",
    "data/extra/2026Data.csv", "data/2026Data.csv",
])
def test_unknown_data_files_fail(path):
    assert len(find_problems(CLEAN + [path])) == 1


def test_two_current_season_files_fail():
    problems = find_problems(CLEAN + ["data/Metrics/CurrentSeasonTeams/2024Metrics.csv"])
    assert len(problems) == 1
    assert "CurrentSeasonTeams" in problems[0]


def test_message_names_path_and_reason():
    [msg] = find_problems(["data/Metrics/notes.txt"])
    assert "data/Metrics/notes.txt" in msg
    assert "pipeline" in msg


def test_every_problem_is_listed():
    assert len(find_problems(["a/.DS_Store", "b/.DS_Store", "data/x.csv"])) == 3


def test_real_tracked_files_pass():
    """The repo as it stands must not trip its own check."""
    out = subprocess.run(["git", "ls-files"], cwd=REPO, capture_output=True, text=True, check=True)
    assert find_problems(out.stdout.splitlines()) == []


def test_main_exits_nonzero_on_problems(monkeypatch, capsys):
    monkeypatch.setattr(check_repo_files, "tracked_files", lambda: ["a/.DS_Store"])
    assert check_repo_files.main() == 1
    assert "a/.DS_Store" in capsys.readouterr().out


def test_main_exits_zero_when_clean(monkeypatch):
    monkeypatch.setattr(check_repo_files, "tracked_files", lambda: CLEAN)
    assert check_repo_files.main() == 0
