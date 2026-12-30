"""Issue #55: data/PlayerNames.csv keeps every spelling of each renamed player.

Every test runs against a temp data folder; nothing here touches the repo's data/
except the one that reads the committed file.
"""
import csv
from pathlib import Path

import pandas as pd
import pytest

import clean
import fetch
import pipeline
import write

REPO = Path(__file__).resolve().parent.parent

COLUMNS = ["Player", "PlayerID", "Team", "Pos", "G", "MP", "GS", "FG", "FGA", "FT", "FTA",
           "ORB", "TRB", "AST", "STL", "BLK", "TOV", "PF", "PTS"]


@pytest.fixture
def data(tmp_path, monkeypatch):
    root = tmp_path / "data"
    for name, sub in (("RAW_DIR", "Raw"), ("CLEAN_DIR", "Cleaned"), ("METRICS_DIR", "Metrics"),
                      ("TEAMS_DIR", "Metrics/CurrentSeasonTeams")):
        monkeypatch.setattr(write, name, root / sub)
    write.make_dirs()
    return root


def _row(name, pid, team="ATL"):
    return [name, pid, team, "G", 10, 200, 0, 20, 40, 5, 6, 3, 12, 8, 4, 1, 5, 9, 50]


def _store(data, season, *players):
    """Save a raw file holding (name, id) rows."""
    pd.DataFrame([_row(n, i) for n, i in players], columns=COLUMNS).to_csv(
        data / f"Raw/{season}Data.csv", index=False)


def _page(*players) -> str:
    """A totals page as the site serves it, with the ID in each player's link."""
    head = "".join(f"<th>{c}</th>" for c in COLUMNS if c != "PlayerID")
    body = ""
    for name, pid in players:
        cells = "".join(f"<td>{v}</td>" for v in _row(name, pid)[2:])
        body += f"<tr><th><a href='/wnba/players/{pid[0]}/{pid}.html'>{name}</a></th>{cells}</tr>"
    return f"<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>"


def _download(monkeypatch, season, *players):
    monkeypatch.setattr(fetch, "fetch_html", lambda *a, **k: _page(*players))
    return pipeline.main(["--season", str(season)])


def _rebuild(*seasons):
    return pipeline.main(["--season", *map(str, seasons), "--from-raw"])


def _names(data):
    with open(data / "PlayerNames.csv", encoding="utf-8", newline="") as f:
        rows = list(csv.reader(f))
    assert rows[0] == ["PlayerID", "Name"]
    return [tuple(r) for r in rows[1:]]


def test_rename_is_recorded_when_the_overwritten_season_alone_held_the_old_name(data, monkeypatch):
    _store(data, 2026, ("Ann Old", "annxx01w"), ("Bo Same", "boxxx01w"))
    assert _download(monkeypatch, 2026, ("Ann New", "annxx01w"), ("Bo Same", "boxxx01w")) == 0
    assert "Ann Old" not in (data / "Raw/2026Data.csv").read_text()
    assert _names(data) == [("annxx01w", "Ann New"), ("annxx01w", "Ann Old")]


def test_running_again_leaves_the_file_byte_identical(data, monkeypatch):
    _store(data, 2025, ("Ann Old", "annxx01w"), ("Zed Old", "aaaxx01w"))
    _download(monkeypatch, 2026, ("Ann New", "annxx01w"), ("Zed New", "aaaxx01w"))
    first = (data / "PlayerNames.csv").read_bytes()
    _download(monkeypatch, 2026, ("Ann New", "annxx01w"), ("Zed New", "aaaxx01w"))
    _rebuild(2025, 2026)
    assert (data / "PlayerNames.csv").read_bytes() == first
    # sorted by PlayerID, then Name; Unix line endings like every other data file
    assert first == (b"PlayerID,Name\naaaxx01w,Zed New\naaaxx01w,Zed Old\n"
                     b"annxx01w,Ann New\nannxx01w,Ann Old\n")


@pytest.mark.parametrize("step", ["write_raw", "write_outputs"])
def test_a_run_that_fails_after_recording_keeps_the_old_spelling(data, monkeypatch, step):
    _store(data, 2026, ("Ann Old", "annxx01w"))

    def boom(*a, **k):
        raise OSError("disk full")

    with monkeypatch.context() as broken:
        broken.setattr(write, step, boom)
        with pytest.raises(OSError, match="disk full"):
            _download(broken, 2026, ("Ann New", "annxx01w"))
    assert _names(data) == [("annxx01w", "Ann New"), ("annxx01w", "Ann Old")]
    _download(monkeypatch, 2026, ("Ann New", "annxx01w"))
    assert _names(data) == [("annxx01w", "Ann New"), ("annxx01w", "Ann Old")]


def test_a_failed_save_of_the_names_file_leaves_the_old_one(data, monkeypatch):
    (data / "PlayerNames.csv").write_text("PlayerID,Name\nannxx01w,Ann First\n")
    _store(data, 2026, ("Ann Old", "annxx01w"))

    def boom(*a, **k):
        raise OSError("disk full")

    monkeypatch.setattr(write.os, "replace", boom)
    with pytest.raises(OSError, match="disk full"):
        _download(monkeypatch, 2026, ("Ann New", "annxx01w"))
    assert (data / "PlayerNames.csv").read_text() == "PlayerID,Name\nannxx01w,Ann First\n"
    assert [p.name for p in data.iterdir() if p.is_file()] == ["PlayerNames.csv"]  # no leftovers
    assert "Ann Old" in (data / "Raw/2026Data.csv").read_text()     # raw not overwritten


def test_a_season_that_fails_to_clean_records_nothing(data, monkeypatch):
    _store(data, 2025, ("Ann Old", "annxx01w"))
    with pytest.raises(clean.SeasonNotStarted):
        _download(monkeypatch, 2026)
    assert not (data / "PlayerNames.csv").exists()


def test_missing_file_is_created_even_with_no_renames(data):
    _store(data, 2026, ("Ann Only", "annxx01w"))
    assert _rebuild(2026) == 0
    assert _names(data) == []


def test_hall_of_fame_marker_is_not_a_second_spelling(data, monkeypatch):
    _store(data, 2025, ("Candace Parker*", "parkeca01w"), ("Sue Bird *", "birdsu01w"))
    _download(monkeypatch, 2026, ("Candace Parker", "parkeca01w"), ("Sue Bird", "birdsu01w"))
    assert _names(data) == []


def test_header_rows_and_blank_ids_contribute_nothing(data):
    rows = pd.DataFrame([_row("Ann Only", "annxx01w"), COLUMNS, _row("Player", "PlayerID"),
                         _row("No Id", None), _row("Other Id", "  "), _row(None, "annxx01w")],
                        columns=COLUMNS)
    # asked directly: in the file, a header row's lone "spelling" would never be listed
    assert clean.spellings(rows) == {("annxx01w", "Ann Only")}
    rows.to_csv(data / "Raw/2025Data.csv", index=False)
    _store(data, 2026, ("Ann Only", "annxx01w"))
    _rebuild(2026)
    assert _names(data) == []


def test_commas_and_quotes_survive_the_round_trip(data, monkeypatch):
    old, new = 'Ann "Ace" Lee', "Ann Lee, Jr."
    _store(data, 2026, (old, "leean01w"))
    _download(monkeypatch, 2026, (new, "leean01w"))
    first = (data / "PlayerNames.csv").read_bytes()
    assert sorted(_names(data)) == [("leean01w", old), ("leean01w", new)]
    _rebuild(2026)
    assert (data / "PlayerNames.csv").read_bytes() == first


def test_two_renames_keep_all_three_spellings(data, monkeypatch):
    _store(data, 2026, ("Ann A", "annxx01w"))
    _download(monkeypatch, 2026, ("Ann B", "annxx01w"))
    _download(monkeypatch, 2026, ("Ann C", "annxx01w"))
    assert _names(data) == [("annxx01w", n) for n in ("Ann A", "Ann B", "Ann C")]


def test_entries_already_in_the_file_are_never_dropped(data):
    """A hand-seeded spelling with no raw data behind it stays."""
    (data / "PlayerNames.csv").write_text("PlayerID,Name\ngonexx01w,Gone Player\n")
    _store(data, 2026, ("Ann Only", "annxx01w"))
    _rebuild(2026)
    assert _names(data) == [("gonexx01w", "Gone Player")]


@pytest.mark.parametrize("damaged", [
    "",                                                  # emptied
    "PlayerID\nannxx01w\n",                              # missing column
    "Player,ID\nAnn,annxx01w\n",                         # wrong columns
    "PlayerID,Name,Note\nannxx01w,Ann First,kept\n",     # a column the rewrite would drop
    "PlayerID,Name\nannxx01w\n",                         # truncated row
    "PlayerID,Name\nannxx01w,Ann, First\n",              # unquoted comma
    "PlayerID,Name\nannxx01w,\n",                        # blank name
    "PlayerID,Name\n,Ann First\n",                       # blank ID
    "PlayerID,Name\nannxx01w,*\n",                       # nothing left once the marker is off
    'PlayerID,Name\nannxx01w,"Ann First\n',              # unclosed quote
])
def test_damaged_file_stops_the_run_and_is_not_overwritten(data, monkeypatch, damaged):
    (data / "PlayerNames.csv").write_text(damaged)
    _store(data, 2026, ("Ann Old", "annxx01w"))
    with pytest.raises(ValueError, match="PlayerNames.csv"):
        _download(monkeypatch, 2026, ("Ann New", "annxx01w"))
    assert (data / "PlayerNames.csv").read_text() == damaged
    assert "Ann Old" in (data / "Raw/2026Data.csv").read_text()


def test_hand_edited_spaces_and_markers_are_not_extra_spellings(data):
    (data / "PlayerNames.csv").write_text(
        "PlayerID,Name\nannxx01w, Ann First\nannxx01w,Ann First* \n"
        " beexx01w ,Bee *\nbeexx01w,Bee\n")
    _store(data, 2026, ("Ann First", "annxx01w"), ("Bee", "beexx01w"))
    _rebuild(2026)
    assert _names(data) == [("annxx01w", "Ann First"), ("beexx01w", "Bee")]


# finding 1
@pytest.mark.parametrize("damaged", [
    b"",                                                 # emptied
    b"Player,PlayerID\nAnn,annxx01w\nAnn,annxx01w,x,y\n",  # a row with too many fields
    b"Player,PlayerID\nJos\xe9,josxx01w\n",               # not UTF-8
])
def test_damaged_raw_file_stops_the_run_and_is_named(data, monkeypatch, damaged):
    (data / "Raw/2024Data.csv").write_bytes(damaged)
    _store(data, 2026, ("Ann Old", "annxx01w"))
    with pytest.raises(ValueError, match=r"data/Raw/2024Data\.csv.*restore it from git"):
        _download(monkeypatch, 2026, ("Ann New", "annxx01w"))
    assert "Ann Old" in (data / "Raw/2026Data.csv").read_text()
    assert not (data / "PlayerNames.csv").exists()


def test_byte_order_mark_from_a_spreadsheet_is_not_damage(data):
    (data / "PlayerNames.csv").write_text("\ufeffPlayerID,Name\nannxx01w,Ann First\n",
                                          encoding="utf-8")
    _store(data, 2026, ("Ann Now", "annxx01w"))
    _rebuild(2026)
    assert _names(data) == [("annxx01w", "Ann First"), ("annxx01w", "Ann Now")]


def test_raw_file_from_before_ids_does_not_block_downloading_it_again(data, monkeypatch):
    """write.read_raw tells the user to do exactly this."""
    pd.DataFrame([_row("Ann Old", "x")], columns=COLUMNS).drop(columns="PlayerID").to_csv(
        data / "Raw/2026Data.csv", index=False)
    assert _download(monkeypatch, 2026, ("Ann New", "annxx01w")) == 0
    assert _names(data) == []


def test_committed_file_holds_the_six_seeded_names_and_their_current_ones():
    with open(REPO / "data/PlayerNames.csv", encoding="utf-8", newline="") as f:
        rows = [tuple(r) for r in csv.reader(f)][1:]
    assert set(rows) >= {
        ("gustame01w", "Megan Gustafson"), ("gustame01w", "Megan DiLeo"),
        ("coffeni01w", "Nia Coffey"), ("coffeni01w", "Nia Brodie"),
        ("hamzoel01w", "Eliška Hamzová"), ("hamzoel01w", "Eliška Joklová"),
        ("diabyka01w", "Kadidja Diaby"), ("diabyka01w", "Kariata Diaby"),
        ("akoamo01w", "Monique Akoa-Makani"), ("akoamo01w", "Monique Akoa Makani"),
        ("carrera01w", "Raquel Carrera Quintana"), ("carrera01w", "Raquel Carrera"),
    }
