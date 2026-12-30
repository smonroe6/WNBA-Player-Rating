"""Issue #22: tracked junk files and files the pipeline does not produce must be caught."""
import shutil
import subprocess
from pathlib import Path

import pytest

import check_repo_files
import pipeline
import write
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
    "Thumbs.db", "thumbs.db", "assets/DESKTOP.INI", "assets/._site.css", "pipeline.pyc", "x.pyo", "tests/__pycache__/x.cpython-312.pyc",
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


def test_real_tracked_files_pass(monkeypatch):
    """The repo as it stands must not trip its own check."""
    monkeypatch.chdir(REPO)
    assert find_problems(check_repo_files.tracked_files()) == []


def test_tracked_files_keeps_non_ascii_names(tmp_path, monkeypatch):
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True)
    (tmp_path / "Geiselsöder.csv").write_text("x")
    subprocess.run(["git", "add", "."], cwd=tmp_path, check=True)
    monkeypatch.chdir(tmp_path)
    assert check_repo_files.tracked_files() == ["Geiselsöder.csv"]


def test_script_exits_1_in_a_real_repo_with_a_forced_junk_file(tmp_path):
    def git(*a):
        subprocess.run(["git", *a], cwd=tmp_path, check=True, capture_output=True)
    git("init", "-q")
    (tmp_path / ".DS_Store").write_text("x")
    git("add", "-f", ".DS_Store")
    run = subprocess.run(["python3", str(REPO / "check_repo_files.py")], cwd=tmp_path,
                         capture_output=True, text=True)
    assert run.returncode == 1
    assert ".DS_Store" in run.stdout


def test_main_exits_nonzero_on_problems(monkeypatch, capsys):
    monkeypatch.setattr(check_repo_files, "tracked_files", lambda: ["a/.DS_Store"])
    assert check_repo_files.main() == 1
    assert "a/.DS_Store" in capsys.readouterr().out


def test_main_exits_zero_when_clean(monkeypatch):
    monkeypatch.setattr(check_repo_files, "tracked_files", lambda: CLEAN)
    assert check_repo_files.main() == 0


def test_pipeline_outputs_are_all_allowed(tmp_path, monkeypatch):
    """If pipeline.py starts writing a new kind of file, this fails until ALLOWED_DATA lists it."""
    data = tmp_path / "data"
    for name in ("Raw", "Cleaned", "Metrics"):
        (data / name).mkdir(parents=True)
    monkeypatch.setattr(write, "RAW_DIR", data / "Raw")
    monkeypatch.setattr(write, "CLEAN_DIR", data / "Cleaned")
    monkeypatch.setattr(write, "METRICS_DIR", data / "Metrics")
    monkeypatch.setattr(write, "TEAMS_DIR", data / "Metrics" / "CurrentSeasonTeams")
    for year in (2025, 2026):
        shutil.copy(REPO / f"data/Raw/{year}Data.csv", data / "Raw")
    assert pipeline.main(["--season", "2025", "2026", "--from-raw"]) == 0
    written = sorted(p.relative_to(tmp_path).as_posix() for p in data.rglob("*") if p.is_file())
    assert any("CurrentSeasonTeams" in p for p in written)       # the run really wrote team files
    assert "data/PlayerNames.csv" in written
    assert find_problems(written) == []
