# Minutes and games in every ratings file (issue #19)

> **For agentic workers:** use superpowers:executing-plans. Tick boxes only after the check has run.

**Goal:** Every ratings CSV carries `G` and `MP`, and a player with 0 minutes is handled on purpose, so anyone reading the files can filter out tiny samples.

**Spec:** GitHub issue #19 (https://github.com/smonroe6/WNBA-Player-Rating/issues/19). Position in the backlog: step 2 in `docs/plans/backlog-order.md`.

**Branch:** `fix/minutes-games-in-ratings`

## Where things stand today (checked 2026-12-20)

- `pipeline.build_season` keeps only `Player, Team, Pos` plus the four metric columns, so `G` and `MP` are dropped. `data/Cleaned/*` still has them, and the site joins them back by name (`assets/data.js` `joinSeason`, `joinStints`).
- Files affected: `{Y}Metrics.csv` and `{Y}TeamMetrics.csv` for 2023-2026, `AllPlayersMetrics.csv`, and `CurrentSeasonTeams/{Y}Metrics.csv` plus `{TEAM}.csv` (same source frame, so they must match).
- Zero-minute rows: Lauren Cox (2023, CON, 1 G, 0 MP) and Kyra Lambert (2025, IND, 1 G, 0 MP). They appear in both the season file and the team file, so 2023 and 2025 each have one NaN row in both. `AllPlayersMetrics.csv` has 2.
- The NaN comes from `0 * (1/0)` by accident. If a 0-minute row ever had a non-zero stat it would give `inf`, not blank.
- `tests/test_team_rows.py:73` asserts the exact `TeamMetrics` column list, so it must change with the shape.
- No other reader depends on column position (the R notebook reads its own xlsx files; the site reads CSVs by header name).

## Decisions to confirm

- **D1 Zero-minute players are kept, with a blank PER, by design** (not dropped). Why: dropping would remove them from the site's player list and make `player.html?name=...` return "not found", which breaks "the site shows the same numbers". WinScore and Efficiency stay (they are per game, so 0 is a real value). A log line names them on every build. *Alternative:* drop with a log line. Say so if you prefer it.
- **D2 Column order:** `Player, [Team,] Pos, G, MP, WinScore, Efficiency, NBAPER, WNBAPER` (and `Player, Season, Pos, G, MP, ...` for the combined file). Context columns first, metrics last.
- **D3 No site change.** `joinSeason` overwrites `G`/`MP` with the same values from `Cleaned/`, so the pages are unchanged. Switching the site to read them from the metrics files is a later cleanup, not part of this PR.

## Requirements

- **R1** `{Y}Metrics.csv`, `{Y}TeamMetrics.csv`, `AllPlayersMetrics.csv`, and the `CurrentSeasonTeams` files include integer `G` and `MP` columns, in the order in D2.
- **R2** The four metric columns are byte-identical to today for every row that has minutes (only the two new columns are added).
- **R3** A player with `MP == 0` keeps `G` and `MP` and gets an empty `NBAPER` and `WNBAPER` (never `inf`, even with non-zero counting stats); `WinScore` and `Efficiency` are still computed.
- **R4** The pipeline prints a log line naming each zero-minute player and season/team.
- **R5** A test covers R3 and R4 (unit test on `add_metrics`, plus one through the pipeline into the written CSV).
- **R6** `--min-minutes` still filters the season file and the combined file, and the surviving rows still carry `G` and `MP`.
- **R7** `write_combined` fails with a clear message (not a `KeyError`) if a season file on disk lacks `G` or `MP`, so a half-migrated `data/Metrics` cannot produce a wrong combined file.
- **R8** The site shows the same numbers as before: `node --test tests/site/*.test.js` and the browser check pass unchanged.
- **R9** Data is rebuilt and committed in the same PR; `python pipeline.py --season 2023 2024 2025 2026 --from-raw` then leaves `data/` unchanged (the CI "rebuild leaves data unchanged" check).
- **R10** A test asserts, for every committed metrics file, that `G` and `MP` exist and that `MP` is present on every row, so a future change cannot drop them again.
- **R11** README documents the new columns, the zero-minute rule, and how to filter small samples (with the site's rule of 7 minutes per team game as the reference).
- **R12** Process: self-review, then the independent review, are finished and fixed **before** the PR is opened; full local checks pass first, so CI runs once.

## Files

- Modify `metrics.py`: `_weighted_per` blank for `MP <= 0`; new constant `CONTEXT_COLUMNS = ["G", "MP"]`.
- Modify `pipeline.py`: `build_season` column lists, `write_combined` column list and the R7 check, zero-minute log helper.
- Modify `tests/test_metrics.py`, `tests/test_team_rows.py` (column list at line 73), add tests for R3-R7, R10.
- Regenerated: all files under `data/Metrics/` listed in R1.
- Modify `README.md`.
- Create this plan.

## Phases

### Phase 1: Pipeline and tests (R1, R3, R4, R5, R6, R7)

- [x] Test first: `test_zero_minutes_blank_per` in `tests/test_metrics.py` (a row with `MP=0` and all-zero stats, and one with `MP=0` but `PTS=5`; both give NaN PER, finite WinScore/Efficiency, no `inf`). Run it and see it fail on the second row.
- [x] Implement the blank-PER rule in `metrics._weighted_per`.
- [x] Test: `test_outputs_include_games_and_minutes` in `tests/test_team_rows.py` (sandbox pipeline run on 2026; every output file has `G`, `MP`, in D2 order, integer dtype; update the line-73 column list). Fails first.
- [x] Add `G`, `MP` to the column selections in `pipeline.build_season` (season and team frames) and `write_combined`.
- [x] Test: zero-minute through the pipeline using a small raw fixture containing one 0-MP row: CSV has the row with empty PER, and `capsys` shows the log line (R4, R5).
- [x] Add the log line (one line per build listing the names).
- [x] Test: `--min-minutes` run keeps `G`/`MP` and drops the small sample (R6).
- [x] Test and implement: `write_combined` raises `SystemExit`/`ValueError` naming the file when `G` or `MP` is missing (R7).

**Done when:** `python -m pytest -q` passes, and the new tests fail if the matching change is reverted. *Verified: all new tests failed before the change (32 failures) and pass after; 105 passed in total.*

### Phase 2: Rebuild data, prove nothing else moved, docs (R2, R8, R9, R10, R11)

- [x] Compare against `main` with `git show main:path` (no copies needed).
- [x] Run `python pipeline.py --season 2023 2024 2025 2026 --from-raw`.
- [x] Old-vs-new check: for every file, drop `G`/`MP` from the new one and compare to the old one. Expected: identical in all four metric columns; the only differences are the two new columns. Record the result in the PR (R2).
- [x] Rerun the pipeline; `git status --porcelain data` shows no further change (R9).
- [x] Add the data-shape test over the committed files (R10): `tests/test_metrics_files.py`.
- [x] README: file-tree note, a "Filtering small samples" paragraph, zero-minute rule (R11).
- [x] Run `node --test tests/site/*.test.js` and `node tests/site/browser_check.js` (R8).
- [x] `python check_repo_files.py` passes.

**Done when:** all of the above pass locally and the old-vs-new comparison shows only the added columns.
*Verified: 26 metrics CSVs compared with `main`, exact match after dropping `G`/`MP`; second rebuild changes nothing; node tests 60/60; browser check 162 pages, 0 problems; `check_repo_files.py` ok.*
*Notes: (1) a first version changed the PER arithmetic order and shifted the last digit in the one unrounded file; restored the original `(1/MP)*total` form so values are bit-identical. (2) `tests/site/site.test.js` pinned the old 2026 header; updated it to the new layout (shape change by design) and added numeric checks for `G`/`MP`. (3) The "R7" test checks the new message by file name and column.*

### Phase 3: QA before the PR (R12)

- [x] Run everything CI runs (the steps in `.github/workflows/pr-checks.yml`) and get it green.
- [x] Self-review `git diff main...HEAD`; fix what it finds.
- [x] Independent review by a fresh subagent given only the branch, the base and this plan path (per CLAUDE.md section 4). Fix valid findings, rerun local checks. If a fix is large, review again.
- [x] **Only then** push and open the PR with the template filled in: plan link, old-vs-new result, review results, known gaps. No further commits are expected after CI starts.

*Results: self-review found that the zero-minute log skipped traded players' stints and hid rows under `--min-minutes`; fixed (log now reads the per-team rows) with a test. Independent review (fresh subagent, branch + base + this plan only): R1-R11 met, no high or medium findings. Its two low test findings were fixed: the committed-file test no longer demands `G >= 1`, and the pipeline fixture's zero-minute player now has a non-zero stat (blank, not `inf`). Its other two notes needed no change (log names a traded player's 0-minute stint under that team, which is intended). Browser check was run by me, not the reviewer: 162 pages, 0 problems.*

**Done when:** both reviews are clean and the local run of CI's steps is green.

## Coverage check

R1: P1 · R2: P2 · R3: P1 · R4: P1 · R5: P1 · R6: P1 · R7: P1 · R8: P2 · R9: P2 · R10: P2 · R11: P2 · R12: P3. Every requirement is in at least one phase.

## Not in this PR

- Switching the site to read `G`/`MP` from the metrics files (D3).
- Player IDs (#20) and the pipeline split (#21), which follow in the backlog.
