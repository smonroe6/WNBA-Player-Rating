# Phase 1: record player names in the pipeline (#55)

Design and requirements: [player-names.md](player-names.md). Covers R1-R7 and the data layout part of R13. Branch `feature/player-names-pipeline`.

## Where it goes

- `write.py` owns paths under `data/`. Derive the names path from `RAW_DIR.parent` at call time, so tests that point the data folders at a temp directory never write to the repo.
- `pipeline.build_season` records names after `clean.clean` succeeds and before `write.write_raw`. That order is what gives R3 and R4.
- A season that fails to clean records nothing.

## Tasks

- [x] Failing tests in `tests/test_player_names.py`: rename of a player whose only season is overwritten; second run is byte-identical; failure after recording keeps the old spelling; edge cases 1, 2, 3, 5, 6, 7. At least one test drives `pipeline.main`, with the download faked.
- [x] Implement until they pass.
- [x] Add the file to `ALLOWED_DATA`; extend `test_pipeline_outputs_are_all_allowed` so it proves the file was written.
- [x] Seed `data/PlayerNames.csv` with the six `OLD_NAMES` entries, run `--from-raw` for 2023-2026, commit the 12-row result.
- [x] README: add the file to the data layout.

## Changes found while building

The requirements are unchanged; these fill gaps in the plan.

- Two existing tests assumed every CSV has a `Player` column: `test_every_written_file_has_an_id_on_every_row` and `test_every_committed_csv_row_has_a_sound_player_id`. The names file is `PlayerID,Name`, so both now treat it separately. The second still checks its IDs and rejects repeated rows.
- A player already listed in the names file stays even with one spelling, because spellings are only ever added (R1).
- A raw file with no `Player` or `PlayerID` column is skipped with a warning. It holds nothing to record, and stopping would block the re-download that `write.read_raw` asks for.
- "Damaged" (edge case 7) covers more than a missing column: empty file, wrong or extra columns, a row without exactly two non-blank values, broken quoting or bad UTF-8. Rewriting any of these could drop data. A byte-order mark is accepted.
- The names file is written to `PlayerNames.csv.tmp` and then swapped in, so a failed save cannot shorten it (R4).
- README and the `pipeline.py` docstring said every CSV file has `PlayerID` after `Player`; both now describe the names file as the exception.

- From review: a raw file that cannot be read (empty, ragged or not UTF-8) still stops the run, and the error now names the file and says to restore it from git.
- From review: spellings read from the names file have outer spaces and the `*` marker removed, like raw names, so a hand edit cannot add a second copy (edge case 1).

## Done when

Each of these passes: `check_repo_files.py`; `pytest -q`; `node --test tests/site/*.test.js`; `pipeline.py --season 2023 2024 2025 2026 --from-raw` followed by an empty `git status --porcelain -- data`.
