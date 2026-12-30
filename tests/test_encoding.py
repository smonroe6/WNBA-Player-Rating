"""Issue #13: non-ASCII player names must survive the scrape and stay clean in the data."""
import re
from pathlib import Path
from types import SimpleNamespace

import pandas as pd
import pytest

import fetch

REPO = Path(__file__).resolve().parent.parent
# UTF-8 text read as Latin-1 leaves these lead characters in front of the next one.
# (cp1252 shows the same bytes as punctuation such as \u2021, so allow that range too)
MOJIBAKE = re.compile("[\u00c2-\u00c5\u00e2][\u0080-\u00bf\u0152\u0160\u0178\u017d\u0153\u0161\u017e\u2013-\u203a\u20ac\u02c6\u02dc\u0192]")


class FakeResponse(SimpleNamespace):
    """A server reply that declares no charset, so requests would guess ISO-8859-1."""

    def raise_for_status(self):
        pass


def test_fetch_html_decodes_utf8_without_declared_charset(monkeypatch, tmp_path):
    html = "<table><td>Jovana Nogić</td><td>Noémie Brochant</td></table>"
    body = html.encode("utf-8")
    resp = FakeResponse(status_code=200, headers={}, content=body, encoding="ISO-8859-1",
                        text=body.decode("ISO-8859-1"))
    monkeypatch.setattr(fetch, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(fetch.requests, "get", lambda *a, **k: resp)
    got = fetch.fetch_html(2026, cache_ttl_min=0, refresh=True)
    assert "Jovana Nogić" in got and "Noémie" in got
    assert "Nogić" in (tmp_path / "2026_totals.utf8.html").read_text(encoding="utf-8")


def test_committed_csvs_have_no_mojibake():
    bad = []
    for path in (REPO / "data").rglob("*.csv"):
        for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if MOJIBAKE.search(line):
                bad.append(f"{path.relative_to(REPO)}:{n}")
    assert not bad, bad[:10]


def test_every_committed_csv_row_has_a_sound_player_id():
    """Replaces the accent-spelling checks (issue #47): spellings no longer identify anyone."""
    data = REPO / "data"
    ids, pairs = {}, {}
    for path in sorted(data.rglob("*.csv")):
        name = path.relative_to(data).as_posix()
        df = pd.read_csv(path, dtype=str, keep_default_na=False)
        if name == "PlayerNames.csv":                      # spellings per ID, not stat rows (issue #55)
            assert df["PlayerID"].str.fullmatch(r"[a-z0-9.'_-]+").all(), name
            assert not df.duplicated().any(), name
            continue
        df = df[df["Player"] != "Player"]                  # repeated header rows in data/Raw
        assert len(df) and df["PlayerID"].str.fullmatch(r"[a-z0-9.'_-]+").all(), name
        # one row per player, except where the file holds several teams or seasons
        key = ["PlayerID"]
        if name.startswith("Raw/") or "TeamData" in name or "TeamMetrics" in name:
            key.append("Team")
        if name == "Metrics/AllPlayersMetrics.csv":
            key.append("Season")
        assert not df.duplicated(key).any(), name
        ids[name] = set(df["PlayerID"])
        # "*" is the source's Hall of Fame marker; only data/Raw keeps it
        names = df["Player"].str.replace(r"\s*\*+$", "", regex=True)
        pairs[name] = set(zip(names, df["PlayerID"]))
    # nobody is lost or invented on the way from the scrape to the files the site reads
    for season in sorted(p.name[:4] for p in (data / "Raw").glob("*.csv")):
        for name in (f"Cleaned/{season}Data.csv", f"Cleaned/{season}TeamData.csv",
                     f"Metrics/{season}Metrics.csv", f"Metrics/{season}TeamMetrics.csv"):
            assert ids[name] == ids[f"Raw/{season}Data.csv"], name
            assert pairs[name] <= pairs[f"Raw/{season}Data.csv"], name      # ID on the right name
    # the combined and current-season files repeat what the season files say
    everyone = pd.read_csv(data / "Metrics/AllPlayersMetrics.csv", dtype=str)
    for season, rows in everyone.groupby("Season"):
        assert set(zip(rows["Player"], rows["PlayerID"])) == pairs[f"Metrics/{season}Metrics.csv"]
    current = max(everyone["Season"])
    for name in (n for n in pairs if n.startswith("Metrics/CurrentSeasonTeams/")):
        assert pairs[name] <= pairs[f"Metrics/{current}Metrics.csv"], name


def test_stale_cache_from_old_code_is_ignored(monkeypatch, tmp_path):
    (tmp_path / "2026_totals.html").write_text("<td>NogiÄ\x87</td>", encoding="utf-8")   # old cache name
    body = "<td>Nogić</td>".encode("utf-8")
    resp = FakeResponse(status_code=200, headers={}, content=body)
    monkeypatch.setattr(fetch, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(fetch.requests, "get", lambda *a, **k: resp)
    assert "Nogić" in fetch.fetch_html(2026, cache_ttl_min=30)


def test_invalid_utf8_page_stops_with_a_clear_message(monkeypatch, tmp_path):
    resp = FakeResponse(status_code=200, headers={}, content=b"<td>Jos\xe9</td>")
    monkeypatch.setattr(fetch, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(fetch.requests, "get", lambda *a, **k: resp)
    with pytest.raises(SystemExit, match="not valid UTF-8"):
        fetch.fetch_html(2026, cache_ttl_min=0, refresh=True)
    assert not list(tmp_path.glob("*.html"))
