"""Issue #13: non-ASCII player names must survive the scrape and stay clean in the data."""
import re
from pathlib import Path
from types import SimpleNamespace

import pytest

import pipeline

REPO = Path(__file__).resolve().parent.parent
# UTF-8 text read as Latin-1 leaves these lead characters in front of the next one.
MOJIBAKE = re.compile("[\u00c2-\u00c5\u00e2][\u0080-\u00bf]")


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
    assert "Nogić" in (tmp_path / "2026_totals.html").read_text(encoding="utf-8")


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
