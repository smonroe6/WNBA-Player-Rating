# Match players by ID in the pipeline (#47)

Spec: [player-ids.md](player-ids.md). Requirements R4-R7 and the column half of R12. Branch `feature/player-ids-pipeline`, from the finished #46 branch.

## Changes after checking the code and data

1. **The #17 check is a JavaScript test.** PR #17 added `names that differ only by accents across seasons are all on the known list` (`tests/site/data.test.js`, with `KNOWN_ACCENT_DRIFT`). The Python test R7 names, `test_2026_names_match_earlier_spelling`, came from the #13 encoding fix. Both are accent-spelling checks over `data/`, so both are replaced by the one ID sanity check in Python, which covers every CSV. The other two #17 tests (search finds either spelling; suggestions list it once) test site behaviour and stay.
2. `AllPlayersMetrics.csv` has one row per player *per season*, so IDs are unique there per (`PlayerID`, `Season`). `CurrentSeasonTeams/TOT.csv` and the other team files are one row per player.
3. The "names the season" error for a raw file without `PlayerID` is raised by `write.read_raw`: it knows the season and the path, and `pipeline.py` may not name file paths (`test_pipeline_holds_no_file_paths`). `clean` also lists `PlayerID` among missing columns, which makes its blank-ID check unconditional.
4. Existing tests with synthetic raw frames or exact column lists need the new column: `tests/test_minutes_games.py`, `tests/test_team_rows.py`, `tests/site/site.test.js` (header list of a committed metrics file). Only the column is added; no assertion is loosened.
5. README, the `pipeline.py` docstring and `write.write_raw` called `data/Raw` the unmodified scrape. It is the page's values plus the `PlayerID` column read from the links; say so.

## Task 1: cleaning matches by ID

**Files:** modify `clean.py`, `write.py` (`read_raw`); test `tests/test_player_ids.py`.

**Interfaces:** `clean.EXPECTED_RAW` includes `"PlayerID"`. `clean.clean` and `clean.clean_team_rows` keep their signatures. TOT selection, `Partial` and the duplicate warning use `PlayerID`.

- [x] Failing test on a synthetic raw frame: two players named `Sam Lee` (ids `leesa01w`, `leesa02w`), the first traded (two team rows plus TOT), the second not; one player spelled `Ana Nogic` on a team row and `Ana Nogić` on the TOT row. Expect `clean` to give exactly 3 rows (one per ID), both Sam Lees present, and `clean_team_rows` to mark only `leesa01w` and the two-spelling player `Partial`.
- [x] `test_raw_without_player_id_is_rejected`: ValueError mentioning `PlayerID`; from the CLI the message names the season.
- [x] Implement, test, commit.

## Task 2: every output file has the ID

**Files:** modify `pipeline.py` (column lists and docstring), `write.py`, `README.md`, `data/**`, `tests/test_team_rows.py`, `tests/test_encoding.py`, `tests/test_minutes_games.py`, `tests/site/data.test.js`, `tests/site/site.test.js`.

**Interfaces:** scored frames are `["Player", "PlayerID", "Team", "Pos", *CONTEXT_COLUMNS, *METRIC_COLUMNS]`; `AllPlayersMetrics.csv` is `Player, PlayerID, Season, Pos, ...`. `write_combined` rejects a season file without `PlayerID`, like it does for missing `G`/`MP`.

- [x] Failing test: run the pipeline `--from-raw` on the synthetic season in `tmp_path`; every written CSV has `PlayerID` with no blanks, and `AllPlayersMetrics` keeps both Sam Lees.
- [x] Re-key `tests/test_team_rows.py` on `PlayerID`. Replace `test_2026_names_match_earlier_spelling` with a sanity check over `data/`: every row of every CSV has a well-formed ID, unique per season in the one-row-per-player files. Remove the JavaScript accent-drift test. The mojibake tests stay.
- [x] Implement; rebuild `data/` with `--from-raw`; confirm the only change to each CSV is the added column.
- [x] README: say what `PlayerID` is under "How the data files are written".
- [x] Tests pass; second rebuild leaves `data/` unchanged; `check_repo_files.py` passes. Commit.

## Independent review

A fresh reviewer found R4-R7 and the column part of R12 met, with no functional or security bugs. Fixed: the data check now also verifies that each ID is on the right name in every derived file; `write_combined` rejects a blank ID, not only a missing column. Left as they are:

- A multi-season `--from-raw` run stops at the first bad raw file, after writing earlier seasons (as any per-season error already does).
- The blank-ID error for a raw file does not name the season; the `[season]` line printed just above it does.
- The zero-minutes log line shows name and team only.
