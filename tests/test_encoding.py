"""Issue #13: non-ASCII player names must survive the scrape and stay clean in the data."""
import re
from pathlib import Path
from types import SimpleNamespace

import pytest

import pipeline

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
    monkeypatch.setattr(pipeline, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(pipeline.requests, "get", lambda *a, **k: resp)
    got = pipeline.fetch_html(2026, cache_ttl_min=0, refresh=True)
    assert "Jovana Nogić" in got and "Noémie" in got
    assert "Nogić" in (tmp_path / "2026_totals.utf8.html").read_text(encoding="utf-8")


def test_committed_csvs_have_no_mojibake():
    bad = []
    for path in (REPO / "data").rglob("*.csv"):
        for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if MOJIBAKE.search(line):
                bad.append(f"{path.relative_to(REPO)}:{n}")
    assert not bad, bad[:10]


def test_2026_names_match_earlier_spelling():
    names = (REPO / "data/Metrics/2026Metrics.csv").read_text(encoding="utf-8")
    assert "Nogić" in names and "Noémie Brochant" in names


def test_stale_cache_from_old_code_is_ignored(monkeypatch, tmp_path):
    (tmp_path / "2026_totals.html").write_text("<td>NogiÄ\x87</td>", encoding="utf-8")   # old cache name
    body = "<td>Nogić</td>".encode("utf-8")
    resp = FakeResponse(status_code=200, headers={}, content=body)
    monkeypatch.setattr(pipeline, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(pipeline.requests, "get", lambda *a, **k: resp)
    assert "Nogić" in pipeline.fetch_html(2026, cache_ttl_min=30)


def test_invalid_utf8_page_stops_with_a_clear_message(monkeypatch, tmp_path):
    resp = FakeResponse(status_code=200, headers={}, content=b"<td>Jos\xe9</td>")
    monkeypatch.setattr(pipeline, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(pipeline.requests, "get", lambda *a, **k: resp)
    with pytest.raises(SystemExit, match="not valid UTF-8"):
        pipeline.fetch_html(2026, cache_ttl_min=0, refresh=True)
    assert not list(tmp_path.glob("*.html"))
