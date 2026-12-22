"""Issue #46: the scraper keeps Basketball-Reference's player ID from the page links."""
from io import StringIO
from pathlib import Path

import pandas as pd
import pytest

import clean
import fetch
import pipeline
import write

HEADER = ["Player", "Team", "Pos", "G", "MP", "GS", "FG", "FGA", "FT", "FTA",
          "ORB", "TRB", "AST", "STL", "BLK", "TOV", "PF", "PTS"]


def _header_row() -> str:
    return "<tr>" + "".join(f"<th>{c}</th>" for c in HEADER) + "</tr>"


def _row(name: str, href: str = None, team: str = "ATL") -> str:
    cell = f"<strong><a href='{href}'>{name}</a></strong>" if href else name
    stats = ["2", "40", "1", "3", "7", "3", "4", "4", "11", "2", "1", "1", "4", "4", "9"]
    cells = [f"<a href='/wnba/teams/{team}/2026.html'>{team}</a>", "C", *stats]
    return f"<tr><th>{cell}</th>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>"


def _page(*rows: str) -> str:
    return f"<table><thead>{_header_row()}</thead><tbody>{''.join(rows)}</tbody></table>"


ALEX = "/wnba/players/a/alexaka01w.html"
ALLEN = "/wnba/players/a/allenre01w.html"


def test_parse_raw_adds_id_from_player_link():
    raw = fetch.parse_raw(_page(_row("Kayla Alexander", ALEX), _row("Rebecca Allen", ALLEN)))
    assert raw.columns.tolist()[:3] == ["Player", "PlayerID", "Team"]
    assert raw["PlayerID"].tolist() == ["alexaka01w", "allenre01w"]
    assert raw["Player"].tolist() == ["Kayla Alexander", "Rebecca Allen"]


def test_repeated_header_rows_have_no_id_and_do_not_fail():
    raw = fetch.parse_raw(_page(_row("Kayla Alexander", ALEX), _header_row(),
                                _row("Rebecca Allen", ALLEN)))
    assert raw["Player"].tolist() == ["Kayla Alexander", "Player", "Rebecca Allen"]
    assert raw["PlayerID"].isna().tolist() == [False, True, False]
    assert clean.clean(raw)["PlayerID"].tolist() == ["alexaka01w", "allenre01w"]


def test_player_row_without_link_raises():
    with pytest.raises(RuntimeError, match="Rebecca Allen"):
        fetch.parse_raw(_page(_row("Kayla Alexander", ALEX), _row("Rebecca Allen")))


@pytest.mark.parametrize("href", [
    "/wnba/teams/ATL/2026.html",
    "/wnba/players/a/.html",
    "/wnba/players/alexaka01w",
])
def test_link_that_is_not_a_player_page_raises(href):
    with pytest.raises(RuntimeError, match="Kayla Alexander"):
        fetch.parse_raw(_page(_row("Kayla Alexander", href)))


def test_bad_page_writes_nothing_and_leaves_existing_files_alone(tmp_path, monkeypatch):
    for name in ("RAW_DIR", "CLEAN_DIR", "METRICS_DIR", "TEAMS_DIR"):
        monkeypatch.setattr(write, name, tmp_path / name)
    write.make_dirs()
    (tmp_path / "RAW_DIR" / "2026Data.csv").write_text("the stored scrape\n")
    page = _page(_row("Kayla Alexander", ALEX), _row("Rebecca Allen"))
    monkeypatch.setattr(fetch, "fetch_html", lambda *a, **k: page)
    with pytest.raises(RuntimeError, match="Rebecca Allen"):
        pipeline.main(["--season", "2026"])
    assert {p.name: p.read_text() for p in tmp_path.rglob("*") if p.is_file()} == {
        "2026Data.csv": "the stored scrape\n"}


def test_values_match_plain_read_html():
    html = _page(_row("Kayla Alexander", ALEX), _header_row(), _row("Rebecca Allen", ALLEN, "TOT"))
    pd.testing.assert_frame_equal(fetch.parse_raw(html).drop(columns="PlayerID"),
                                  pd.read_html(StringIO(html))[0])


def test_page_with_no_rows_is_still_an_unstarted_season():
    raw = fetch.parse_raw(_page())
    with pytest.raises(clean.SeasonNotStarted):
        clean.clean(raw)


def test_missing_player_column_is_left_for_clean_to_report():
    raw = fetch.parse_raw("<table><tr><th>Name</th></tr><tr><td>Kayla</td></tr></table>")
    with pytest.raises(ValueError, match="missing columns"):
        clean.clean(raw)


def test_clean_keeps_player_id_as_text():
    raw = fetch.parse_raw(_page(_row("Kayla Alexander", ALEX)))
    for rows in (clean.clean(raw), clean.clean_team_rows(raw)):
        assert rows["PlayerID"].tolist() == ["alexaka01w"]


@pytest.mark.parametrize("blank", [None, "", "  "])
@pytest.mark.parametrize("cleaner", [clean.clean, clean.clean_team_rows])
def test_clean_rejects_a_blank_id(cleaner, blank):
    raw = fetch.parse_raw(_page(_row("Kayla Alexander", ALEX), _row("Rebecca Allen", ALLEN)))
    raw.loc[1, "PlayerID"] = blank
    with pytest.raises(ValueError, match="Rebecca Allen"):
        cleaner(raw)


@pytest.mark.parametrize("cleaner", [clean.clean, clean.clean_team_rows])
def test_hall_of_fame_marker_is_not_part_of_the_name(cleaner):
    raw = fetch.parse_raw(_page(_row("Candace Parker*", ALEX), _row("Rebecca Allen *", ALLEN)))
    assert cleaner(raw)["Player"].tolist() == ["Candace Parker", "Rebecca Allen"]
    assert raw["Player"].tolist()[0] == "Candace Parker*"         # the scrape is left as it was


REPO = Path(__file__).resolve().parent.parent


def _player_rows(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path, dtype=str, keep_default_na=False)
    return df[df["Player"] != "Player"]                           # repeated header rows


@pytest.mark.parametrize("season", [2023, 2024, 2025, 2026])
def test_committed_raw_files_have_an_id_on_every_player_row(season):
    rows = _player_rows(REPO / f"data/Raw/{season}Data.csv")
    assert len(rows) > 100
    assert rows["PlayerID"].str.fullmatch(r"[a-z0-9.'_-]+").all()


def test_one_id_is_one_player_within_a_season():
    """Across seasons a name may change; within one season it may not."""
    for season in (2023, 2024, 2025, 2026):
        rows = _player_rows(REPO / f"data/Raw/{season}Data.csv")
        assert rows.groupby("PlayerID")["Player"].nunique().max() == 1
        assert not rows.duplicated(["PlayerID", "Team"]).any()


def test_no_name_in_the_data_the_site_reads_ends_with_a_marker():
    files = [*(REPO / "data/Cleaned").glob("*.csv"), *(REPO / "data/Metrics").rglob("*.csv")]
    starred = [(f.name, n) for f in files
               for n in pd.read_csv(f).get("Player", pd.Series(dtype=str)) if str(n).endswith("*")]
    assert files and not starred
