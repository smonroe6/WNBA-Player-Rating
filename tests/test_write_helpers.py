"""write.make_dirs and write.write_last_updated (the non --from-raw path of main)."""
import re

import write


def test_make_dirs_and_last_updated(tmp_path, monkeypatch):
    metrics = tmp_path / "Metrics"
    monkeypatch.setattr(write, "RAW_DIR", tmp_path / "Raw")
    monkeypatch.setattr(write, "CLEAN_DIR", tmp_path / "Cleaned")
    monkeypatch.setattr(write, "METRICS_DIR", metrics)
    monkeypatch.setattr(write, "TEAMS_DIR", metrics / "CurrentSeasonTeams")
    write.make_dirs()
    assert (metrics / "CurrentSeasonTeams").is_dir() and (tmp_path / "Raw").is_dir()
    write.write_last_updated()
    text = (metrics / "last_updated.txt").read_text()
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\n", text)
