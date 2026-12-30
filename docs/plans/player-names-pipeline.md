# Phase 1: record player names in the pipeline (#55)

Design and requirements: [player-names.md](player-names.md). Covers R1-R7 and the data layout part of R13. Branch `feature/player-names-pipeline`.

## Where it goes

- `write.py` owns paths under `data/`. Derive the names path from `RAW_DIR.parent` at call time, so tests that point the data folders at a temp directory never write to the repo.
- `pipeline.build_season` records names after `clean.clean` succeeds and before `write.write_raw`. That order is what gives R3 and R4.
- A season that fails to clean records nothing.

## Tasks

- [ ] Failing tests in `tests/test_player_names.py`: rename of a player whose only season is overwritten; second run is byte-identical; failure after recording keeps the old spelling; edge cases 1, 2, 3, 5, 6, 7. At least one test drives `pipeline.main`, with the download faked.
- [ ] Implement until they pass.
- [ ] Add the file to `ALLOWED_DATA`; extend `test_pipeline_outputs_are_all_allowed` so it proves the file was written.
- [ ] Seed `data/PlayerNames.csv` with the six `OLD_NAMES` entries, run `--from-raw` for 2023-2026, commit the 12-row result.
- [ ] README: add the file to the data layout.

## Done when

Each of these passes: `check_repo_files.py`; `pytest -q`; `node --test tests/site/*.test.js`; `pipeline.py --season 2023 2024 2025 2026 --from-raw` followed by an empty `git status --porcelain -- data`.
