"""Fail when the repo tracks junk files or files in data/ that the pipeline does not produce.

    python check_repo_files.py      # exits 1 and lists every offending path

Standard library only, so CI can run it before installing anything.
`tests/test_repo_files.py` rebuilds from data/Raw and checks the pipeline's output
against ALLOWED_DATA, so this list cannot drift from pipeline.py unnoticed.
"""
import re
import subprocess
import sys
from pathlib import PurePosixPath

JUNK_NAMES = {".ds_store", "thumbs.db", "desktop.ini"}      # compared lowercase
JUNK_NAME_PATTERNS = [r"\._.*", r".*\.py[co]"]
JUNK_DIRS = {"__pycache__"}

ALLOWED_DATA = [
    r"data/PlayerNames\.csv",
    r"data/Raw/\d{4}Data\.csv",
    r"data/Cleaned/\d{4}Data\.csv",
    r"data/Cleaned/\d{4}TeamData\.csv",
    r"data/Metrics/\d{4}Metrics\.csv",
    r"data/Metrics/\d{4}TeamMetrics\.csv",
    r"data/Metrics/AllPlayersMetrics\.csv",
    r"data/Metrics/last_updated\.txt",
    r"data/Metrics/CurrentSeasonTeams/[A-Z]{3}\.csv",
    r"data/Metrics/CurrentSeasonTeams/\d{4}Metrics\.csv",
]
SEASON_FILE = re.compile(r"data/Metrics/CurrentSeasonTeams/\d{4}Metrics\.csv")


def _is_junk(path: str) -> bool:
    parts = PurePosixPath(path).parts
    name = parts[-1].lower()
    return (name in JUNK_NAMES
            or any(re.fullmatch(p, name) for p in JUNK_NAME_PATTERNS)
            or any(d in JUNK_DIRS for d in parts[:-1]))


def find_problems(paths) -> list:
    """One message per offending path (plus one if CurrentSeasonTeams holds several seasons)."""
    problems = []
    for path in paths:
        if _is_junk(path):
            problems.append(f"{path}: junk file, remove it (git rm --cached) and keep it ignored")
        elif path.startswith("data/") and not any(re.fullmatch(p, path) for p in ALLOWED_DATA):
            problems.append(f"{path}: not a file the pipeline produces; remove it or "
                            "update ALLOWED_DATA in check_repo_files.py if pipeline.py now writes it")
    seasons = sorted(p for p in paths if SEASON_FILE.fullmatch(p))
    if len(seasons) > 1:
        problems.append("data/Metrics/CurrentSeasonTeams: holds more than one season file "
                        f"({', '.join(PurePosixPath(p).name for p in seasons)}); "
                        "only the latest season belongs there")
    return problems


def tracked_files() -> list:
    # -z: git otherwise quotes paths with non-ASCII characters
    out = subprocess.run(["git", "ls-files", "-z"], capture_output=True, text=True, check=True)
    return [p for p in out.stdout.split("\0") if p]


def main() -> int:
    problems = find_problems(tracked_files())
    for problem in problems:
        print(f"::error::{problem}")
    if problems:
        print(f"{len(problems)} problem(s) found")
        return 1
    print("No junk files, and every file in data/ is one the pipeline produces")
    return 0


if __name__ == "__main__":
    sys.exit(main())
