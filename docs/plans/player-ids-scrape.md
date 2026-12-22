# Capture player IDs when scraping (#46)

Spec: [player-ids.md](player-ids.md). Requirements R1-R3. Branch `feature/player-ids-scrape`.

## Changes after checking the code and data

Checked against `fetch.py`, `clean.py`, the cached 2026 page (no network) and pandas 2.3.3.

1. `extract_links="body"` works on the real page: same shape and column names as the plain read, every player cell is `(name, "/wnba/players/<letter>/<id>.html")`, and the 13 repeated header rows are `("Player", None)`. The approach stands.
2. The ID is taken only from a link of the exact form `/wnba/players/<letter>/<id>.html`. A player row with any other link (a team page, a changed URL scheme) stops the run like a missing link does, instead of storing something that is not a player ID.
3. A page with a header and no rows (season not started) must still reach `clean` and raise `SeasonNotStarted`, or the default-season fallback breaks. Added a test.
4. If the `Player` column is gone, `parse_raw` leaves the table alone so `clean` reports the missing column as it does today.
5. R1 says nothing is written with a blank ID. The parser covers downloads, but a `--from-raw` rebuild could still read a raw file with an empty `PlayerID` cell and write it on. `clean` now rejects blank IDs when the column exists. (A raw file with no column at all is phase 2, review focus 4.)
6. `Cleaned/` gains `PlayerID` in this phase, because cleaning passes every column through. The site reads those files by header name, so it is unaffected; `node --test` is part of "done when". `Metrics/` is phase 2.
7. Download: `fetch_html` retries 403 and 429. The one-off run goes through `pipeline.main` with a guard that exits on the first 403 or 429. If parsing fails part way, the pages already fetched are reused from `data/.cache` (run without `--refresh`, large `--cache-ttl`); nothing is fetched twice.
8. The download review also compares the column list and name spellings, not only rows and cells.

## Task 1: parse the ID

**Files:** modify `fetch.py`, `clean.py`; test `tests/test_player_ids.py` (new).

**Interfaces:** `fetch.parse_raw(html: str) -> pd.DataFrame` gains `PlayerID` after `Player`. `clean.TEXT_COLS` includes `"PlayerID"` so cleaning keeps it as text.

Approach: keep the current `pd.read_html` call for the values, so nothing else in the raw files changes. Read the table a second time with `extract_links="body"` and take only the links of the `Player` column, row for row.

- [x] Failing tests on a small inline HTML table: `test_parse_raw_adds_id_from_player_link` (`alexaka01w`); `test_repeated_header_rows_have_no_id_and_do_not_fail`; `test_player_row_without_link_raises` (RuntimeError naming the player); `test_values_match_plain_read_html` (every other column identical); `test_clean_keeps_player_id_as_text`; `test_link_that_is_not_a_player_page_raises`; `test_page_with_no_rows_is_still_an_unstarted_season`; `test_missing_player_column_is_left_for_clean_to_report`; `test_clean_rejects_a_blank_id`.
- [x] Implement; `.venv/bin/python -m pytest -q` passes; `--from-raw` on the old raw files still leaves `data/` unchanged.
- [x] Commit.

## Task 2: download again and review

**Files:** `data/**`, this file.

- [x] Run `.venv/bin/python pipeline.py --season 2023 2024 2025 2026 --refresh` **once** (4 pages from basketball-reference.com, 4 s apart). If it fails on HTTP 429 or 403, stop and report; do not retry in a loop.
- [x] Compare each new raw file with `git show main:data/Raw/{Y}Data.csv`, ignoring `PlayerID`: rows added, rows removed, cells changed. Write the result under "Download review" below, including name spelling changes.
- [x] Check every player row in all four raw files has an ID, and add `test_committed_raw_files_have_an_id_on_every_player_row`. Also check one ID never maps to two different people, and list any name shared by two IDs.
- [x] Tests pass; `--from-raw` rebuild leaves `data/` unchanged; `python check_repo_files.py` passes.
- [x] Commit.

## Download review

Downloaded 2026-12-22, one request per season (2023-2026), all HTTP 200. Each new raw file was compared with `git show main:data/Raw/{Y}Data.csv`, ignoring `PlayerID`, matching rows on (name, team).

| Season | Player rows (before and after) | Cells changed (besides names) | Names changed | Row order |
|---|---|---|---|---|
| 2023 | 175 | 5 (`Pos` only) | 4 | changed |
| 2024 | 183 | 6 (`Pos` only) | 2 | changed |
| 2025 | 234 | 5 (`Pos` only) | 3 | changed |
| 2026 | 281 | 0 | 0 | same |

The column list is unchanged in all four files. No player was really added or removed, and no statistic changed. The rating values in every `Metrics` and `TeamMetrics` file are the same as on main; only names, positions and row order differ.

**Positions** (before -> after):

- 2023: Austin C-F -> C, Bonner G-F -> F-G, Boston F-C -> C-F, Milic F -> C, Sabally C -> F
- 2024: Austin C-F -> C, Bonner G-F -> F-G, Boston F-C -> C-F, Mack F -> F-C, Sabally C -> F, Samuelson F -> G
- 2025: Austin F-C -> C, Sabally C -> F, Bonner G-F -> F-G (TOT, IND and PHO rows)

**Names.** The source now shows one spelling per player in all four seasons:

| ID | Before | After | Seasons changed |
|---|---|---|---|
| `gustame01w` | Megan Gustafson | Megan DiLeo | 2023-2025 (2026 already had it) |
| `coffeni01w` | Nia Coffey | Nia Brodie | 2023-2025 (2026 already had it) |
| `geiselu01w` | Luisa Geiselsoder | Luisa Geiselsöder | 2025 |
| `parkeca01w` | Candace Parker | Candace Parker* | 2023 |
| `delleel01w` | Elena Delle Donne | Elena Delle Donne* | 2023 |

The `*` is the source's Hall of Fame marker. It stays in `data/Raw/` (the unmodified scrape); `clean` now strips it, so the files the site reads keep the plain names. Test added.

Geiselsöder was the one known accent drift in `tests/site/data.test.js`, so that list is now empty.

**IDs.** All 873 player rows have one. 335 distinct IDs. No name is shared by two IDs, no ID has two names in any season or across seasons, and no (ID, team) pair repeats within a season.

**Open for phase 3 (R9).** "Megan Gustafson" and "Nia Coffey" are no longer in any data file, so an old `player.html?name=` link with either name cannot be resolved from the data. Phase 3 needs a small old-name list, or a decision that these two links may show the not-found page. This starts as soon as this phase's data is merged.

**Also for phase 3.** `PlayerID` is not in `TEXT_COLUMNS` in `assets/site.js`. Every current ID has letters, so nothing is read as a number today; add it when the site starts joining on the ID.
