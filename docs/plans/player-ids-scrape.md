# Capture player IDs when scraping (#46)

Spec: [player-ids.md](player-ids.md). Requirements R1-R3. Branch `feature/player-ids-scrape`.

## Task 1: parse the ID

**Files:** modify `fetch.py`, `clean.py`; test `tests/test_player_ids.py` (new).

**Interfaces:** `fetch.parse_raw(html: str) -> pd.DataFrame` gains `PlayerID` after `Player`. `clean.TEXT_COLS` includes `"PlayerID"` so cleaning keeps it as text.

Approach: keep the current `pd.read_html` call for the values, so nothing else in the raw files changes. Read the table a second time with `extract_links="body"` and take only the links of the `Player` column, row for row.

- [ ] Failing tests on a small inline HTML table: `test_parse_raw_adds_id_from_player_link` (`alexaka01w`); `test_repeated_header_rows_have_no_id_and_do_not_fail`; `test_player_row_without_link_raises` (RuntimeError naming the player); `test_values_match_plain_read_html` (every other column identical); `test_clean_keeps_player_id_as_text`.
- [ ] Implement; `.venv/bin/python -m pytest -q` passes; `--from-raw` on the old raw files still leaves `data/` unchanged.
- [ ] Commit.

## Task 2: download again and review

**Files:** `data/**`, this file.

- [ ] Run `.venv/bin/python pipeline.py --season 2023 2024 2025 2026 --refresh` **once** (4 pages from basketball-reference.com, 4 s apart). If it fails on HTTP 429 or 403, stop and report; do not retry in a loop.
- [ ] Compare each new raw file with `git show main:data/Raw/{Y}Data.csv`, ignoring `PlayerID`: rows added, rows removed, cells changed. Write the result under "Download review" below, including name spelling changes.
- [ ] Check every player row in all four raw files has an ID, and add `test_committed_raw_files_have_an_id_on_every_player_row`. Also check one ID never maps to two different people, and list any name shared by two IDs.
- [ ] Tests pass; `--from-raw` rebuild leaves `data/` unchanged; `python check_repo_files.py` passes.
- [ ] Commit.

## Download review

(filled in by task 2)
