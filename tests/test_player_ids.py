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


# ---- Issue #47: the pipeline matches players by ID ----

def _raw_row(name, pid, team, g=10, mp=200, pts=50):
    return dict(zip(["Player", "PlayerID", "Team", "Pos", "G", "MP", "GS", "FG", "FGA", "FT",
                     "FTA", "ORB", "TRB", "AST", "STL", "BLK", "TOV", "PF", "PTS"],
                    [name, pid, team, "G", g, mp, 0, 20, 40, 5, 6, 3, 12, 8, 4, 1, 5, 9, pts]))


def _same_names_raw() -> pd.DataFrame:
    """Two players called Sam Lee (one traded) and one player with two spellings (traded)."""
    return pd.DataFrame([
        _raw_row("Sam Lee", "leesa01w", "TOT", g=20, mp=400),
        _raw_row("Sam Lee", "leesa01w", "ATL", g=12, mp=250),
        _raw_row("Sam Lee", "leesa01w", "CHI", g=8, mp=150),
        _raw_row("Sam Lee", "leesa02w", "DAL", g=30, mp=900),
        _raw_row("Ana Nogić", "nogican01w", "TOT", g=15, mp=300),
        _raw_row("Ana Nogic", "nogican01w", "IND", g=9, mp=180),
        _raw_row("Ana Nogić", "nogican01w", "LVA", g=6, mp=120),
    ])


def test_same_named_players_stay_apart_and_two_spellings_stay_one_player():
    whole = clean.clean(_same_names_raw())
    assert sorted(whole["PlayerID"]) == ["leesa01w", "leesa02w", "nogican01w"]
    by_id = whole.set_index("PlayerID")
    assert by_id["Team"].to_dict() == {"leesa01w": "TOT", "leesa02w": "DAL", "nogican01w": "TOT"}
    assert by_id["MP"].to_dict() == {"leesa01w": 400, "leesa02w": 900, "nogican01w": 300}


def test_team_rows_mark_only_the_traded_ids_partial():
    rows = clean.clean_team_rows(_same_names_raw())
    got = sorted(zip(rows["PlayerID"], rows["Team"], rows["Partial"]))
    assert got == [("leesa01w", "ATL", 1), ("leesa01w", "CHI", 1), ("leesa02w", "DAL", 0),
                   ("nogican01w", "IND", 1), ("nogican01w", "LVA", 1)]


def test_same_names_are_not_reported_as_duplicates(capsys):
    clean.clean(_same_names_raw())
    assert "WARNING" not in capsys.readouterr().out


def test_one_id_on_two_rows_without_a_total_is_reported(capsys):
    raw = pd.DataFrame([_raw_row("Sam Lee", "leesa01w", "ATL"),
                        _raw_row("Samantha Lee", "leesa01w", "CHI")])
    clean.clean(raw)
    out = capsys.readouterr().out
    assert "WARNING" in out and "leesa01w" in out


def test_same_named_players_with_identical_stat_lines_are_both_kept():
    raw = pd.DataFrame([_raw_row("Sam Lee", "leesa01w", "ATL"),
                        _raw_row("Sam Lee", "leesa02w", "ATL")])
    assert len(clean.clean(raw)) == 2


@pytest.mark.parametrize("cleaner", [clean.clean, clean.clean_team_rows])
def test_raw_without_player_id_is_rejected(cleaner):
    with pytest.raises(ValueError, match="PlayerID"):
        cleaner(_same_names_raw().drop(columns="PlayerID"))


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    for name, sub in (("RAW_DIR", "Raw"), ("CLEAN_DIR", "Cleaned"), ("METRICS_DIR", "Metrics"),
                      ("TEAMS_DIR", "Metrics/CurrentSeasonTeams")):
        monkeypatch.setattr(write, name, tmp_path / sub)
    write.make_dirs()
    return tmp_path


def test_from_raw_without_player_id_names_the_season_and_writes_nothing(sandbox):
    _same_names_raw().drop(columns="PlayerID").to_csv(sandbox / "Raw/2025Data.csv", index=False)
    with pytest.raises(ValueError, match=r"2025.*PlayerID"):
        pipeline.main(["--season", "2025", "--from-raw"])
    assert [p.name for p in sandbox.rglob("*") if p.is_file()] == ["2025Data.csv"]


def test_every_written_file_has_an_id_on_every_row(sandbox):
    _same_names_raw().to_csv(sandbox / "Raw/2026Data.csv", index=False)
    assert pipeline.main(["--season", "2026", "--from-raw"]) == 0
    written = {p.relative_to(sandbox).as_posix(): pd.read_csv(p) for p in sandbox.rglob("*.csv")
               if p != write.names_path()}        # PlayerID,Name: its own shape (issue #55)
    assert {"Cleaned/2026Data.csv", "Cleaned/2026TeamData.csv", "Metrics/2026Metrics.csv",
            "Metrics/2026TeamMetrics.csv", "Metrics/AllPlayersMetrics.csv",
            "Metrics/CurrentSeasonTeams/2026Metrics.csv",
            "Metrics/CurrentSeasonTeams/DAL.csv"} <= set(written)
    for name, df in written.items():
        assert df.columns.tolist()[:2] == ["Player", "PlayerID"], name
        assert df["PlayerID"].notna().all(), name
    everyone = written["Metrics/AllPlayersMetrics.csv"]
    assert sorted(everyone["PlayerID"]) == ["leesa01w", "leesa02w", "nogican01w"]


def test_combined_file_refuses_a_season_file_without_ids(sandbox):
    _same_names_raw().to_csv(sandbox / "Raw/2026Data.csv", index=False)
    pipeline.main(["--season", "2026", "--from-raw"])
    path = sandbox / "Metrics/2026Metrics.csv"
    pd.read_csv(path).drop(columns="PlayerID").to_csv(path, index=False)
    with pytest.raises(ValueError, match=r"2026Metrics\.csv.*PlayerID"):
        write.write_combined()


@pytest.mark.parametrize("blank", ["", "  "])
def test_combined_file_refuses_a_blank_id(sandbox, blank):
    _same_names_raw().to_csv(sandbox / "Raw/2026Data.csv", index=False)
    pipeline.main(["--season", "2026", "--from-raw"])
    path = sandbox / "Metrics/2026Metrics.csv"
    df = pd.read_csv(path)
    df.loc[0, "PlayerID"] = blank
    df.to_csv(path, index=False)
    with pytest.raises(ValueError, match=r"2026Metrics\.csv.*blank PlayerID"):
        write.write_combined()


def test_no_name_in_the_data_the_site_reads_ends_with_a_marker():
    files = [*(REPO / "data/Cleaned").glob("*.csv"), *(REPO / "data/Metrics").rglob("*.csv")]
    starred = [(f.name, n) for f in files
               for n in pd.read_csv(f).get("Player", pd.Series(dtype=str)) if str(n).endswith("*")]
    assert files and not starred
