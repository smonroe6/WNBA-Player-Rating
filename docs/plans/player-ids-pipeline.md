# Match players by ID in the pipeline (#47)

Spec: [player-ids.md](player-ids.md). Requirements R4-R7 and the column half of R12. Branch `feature/player-ids-pipeline`, from the finished #46 branch.

## Task 1: cleaning matches by ID

**Files:** modify `clean.py`; test `tests/test_player_ids.py`.

**Interfaces:** `clean.EXPECTED_RAW` includes `"PlayerID"`. `clean.clean` and `clean.clean_team_rows` keep their signatures. TOT selection, `Partial` and the duplicate warning use `PlayerID`.

- [ ] Failing test on a synthetic raw frame: two players named `Sam Lee` (ids `leesa01w`, `leesa02w`), the first traded (two team rows plus TOT), the second not; one player spelled `Ana Nogic` on a team row and `Ana Nogić` on the TOT row. Expect `clean` to give exactly 3 rows (one per ID), both Sam Lees present, and `clean_team_rows` to mark only `leesa01w` and the two-spelling player `Partial`.
- [ ] `test_raw_without_player_id_is_rejected`: ValueError mentioning `PlayerID`; from the CLI the message names the season.
- [ ] Implement, test, commit.

## Task 2: every output file has the ID

**Files:** modify `pipeline.py` (column lists and docstring), `write.py`, `README.md`, `tests/test_team_rows.py`, `tests/test_encoding.py`.

**Interfaces:** scored frames are `["Player", "PlayerID", "Team", "Pos", *CONTEXT_COLUMNS, *METRIC_COLUMNS]`; `AllPlayersMetrics.csv` is `Player, PlayerID, Season, Pos, ...`. `write_combined` rejects a season file without `PlayerID`, like it does for missing `G`/`MP`.

- [ ] Failing test: run the pipeline `--from-raw` on the synthetic season in `tmp_path`; every written CSV has `PlayerID` with no blanks, and `AllPlayersMetrics` keeps both Sam Lees.
- [ ] Re-key `tests/test_team_rows.py` on `PlayerID`. Replace `test_2026_names_match_earlier_spelling` with a sanity check over `data/`: every row of every CSV has a well-formed ID, unique per season in the one-row-per-player files. The mojibake tests stay.
- [ ] Implement; rebuild `data/` with `--from-raw`; confirm the only change to each CSV is the added column.
- [ ] README: say what `PlayerID` is under "How the data files are written".
- [ ] Tests pass; second rebuild leaves `data/` unchanged; `check_repo_files.py` passes. Commit.
