# Split pipeline.py into fetch, clean and write modules (issue #21)

> **For agentic workers:** use superpowers:executing-plans. Tick boxes only after the check has run.

**Goal:** `pipeline.py` (346 lines doing everything) becomes small modules with one job each, and `pipeline.py` only wires them together. No behaviour change.

**Spec:** GitHub issue #21 (https://github.com/smonroe6/WNBA-Player-Rating/issues/21). Backlog position: step 3 in `docs/plans/backlog-order.md` ("Done when: tests pass and `--from-raw` leaves `data/` identical").

**Branch:** `feature/split-pipeline`

## Where things stand today (checked 2026-12-20, main at 4b9d2b7)

`pipeline.py` mixes five jobs:

| Job | Today's names |
|---|---|
| Fetch | `URL`, `USER_AGENT`, `CACHE_DIR`, `fetch_html`, `parse_raw` |
| Clean | `EXPECTED_RAW`, `CORE_STATS`, `TEXT_COLS`, `SeasonNotStarted`, `_prepare`, `_finish`, `clean`, `clean_team_rows` |
| Write | `RAW_DIR`, `CLEAN_DIR`, `METRICS_DIR`, `TEAMS_DIR`, `CSV_KW`, `MIN_TEAM_FRACTION`, `known_seasons`, `prune_team_files`, `write_outputs`, `write_combined`, plus the three inline `to_csv` calls in `build_season` |
| Season calendar | `FIRST_SEASON`, `SEASON_START_MONTH`, `_today`, `default_season` |
| Wiring | `build_season`, `_log_zero_minutes`, `main` |

`metrics.py` already stands alone and does not change.

**What makes this riskier than it looks: the tests patch module attributes.** 7 test files use `monkeypatch.setattr(pipeline, "RAW_DIR" | "CLEAN_DIR" | "METRICS_DIR" | "TEAMS_DIR" | "CACHE_DIR" | "_today" | "fetch_html" | "parse_raw", ...)` and `pipeline.requests`. A patch only works on the module whose code reads the name, so after the move those patches would silently stop redirecting writes and **tests could write into the real `data/`**. Rule that prevents it: every consumer reads these names as `module.NAME` at call time (never `from x import NAME`), and the tests are retargeted in the same phase that moves the name.

## Decisions to confirm

- **D1 Module names:** `fetch.py`, `clean.py`, `write.py`, `seasons.py` at the repo root, next to `metrics.py` (flat layout, no package, so `python pipeline.py` and `pythonpath = .` keep working). *Alternative:* a `wnba/` package; rejected as more change than the issue asks for.
- **D2 `seasons.py` is a fourth module.** The issue lists fetch, clean and write, but its Problem section names "the season-calendar rules" as one of the things mixed in. The calendar needs no I/O, so it is the cheapest to pull out. *Alternative:* leave it in `pipeline.py`; say so if you prefer three modules.
- **D3 Where the directories live:** `write.py` owns `RAW_DIR`, `CLEAN_DIR`, `METRICS_DIR`, `TEAMS_DIR`, `CSV_KW`; `fetch.py` owns `CACHE_DIR`. `build_season` reads/writes through `write.*` helpers, so `pipeline.py` holds no paths.
- **D4 Test edits are retargeting only** (`pipeline.X` becomes `write.X` / `fetch.X` / `seasons.X`). No assertion is changed, weakened or removed. I will list every changed line in the PR.
- **D5 `pipeline.py` keeps the CLI docstring and the order of operations** (build all seasons, then `write_combined`, then prune, then `last_updated.txt`). That order is what keeps a failed run from deleting files.

## Requirements

- **R1** `fetch.py` holds `URL`, `USER_AGENT`, `CACHE_DIR`, `fetch_html`, `parse_raw`, and is the only module that imports `requests`. No writes outside `CACHE_DIR`.
- **R2** `clean.py` holds `EXPECTED_RAW`, `CORE_STATS`, `TEXT_COLS`, `SeasonNotStarted`, `clean`, `clean_team_rows` (and their private helpers). Pure DataFrame in, DataFrame out: no network, no file paths, no `requests`.
- **R3** `write.py` holds the four directories, `CSV_KW`, `MIN_TEAM_FRACTION`, `known_seasons`, `prune_team_files`, `write_outputs`, `write_combined`, and new `read_raw`, `write_raw`, `write_cleaned`, `write_team_cleaned`, `make_dirs` and `write_last_updated`, which replace the three inline `to_csv` calls. Every file it writes keeps the same name, columns, rounding and line endings.
- **R4** `seasons.py` holds `FIRST_SEASON`, `SEASON_START_MONTH`, `_today`, `default_season`. No I/O.
- **R5** `pipeline.py` keeps only the docstring, `build_season`, `_log_zero_minutes` and `main` (argument parsing and sequencing). It defines no cleaning rule, no path and no file-name pattern.
- **R6** No behaviour change: all 106 existing tests pass with the same assertions, and `python pipeline.py --season 2023 2024 2025 2026 --from-raw` leaves `git status --porcelain -- data` empty. Console output and CLI flags/help text are unchanged.
- **R7** Write order inside `build_season` is unchanged: the raw file is saved only after `clean()` succeeds (the issue #18 rule: no stray raw file for an empty season), and the 0-minute log line still prints after the team rows are scored.
- **R8** Tests that patch module attributes still redirect everything to `tmp_path`: running the full test suite leaves `git status --porcelain` empty (nothing written to the real `data/`).
- **R9** A boundary test fails if the split erodes: `clean.py` does not import `requests` or `pathlib`, and only `fetch.py` imports `requests`.
- **R10** `update_wnba.sh`, `.github/workflows/update-metrics.yml` and `.github/workflows/pr-checks.yml` still work unchanged (`python pipeline.py ...` is still the entry point); `check_repo_files.py` / `tests/test_repo_files.py` still pass.
- **R11** README "Project Structure" lists the new modules with one line each; the `pipeline.py` line says it only wires them together. The `pipeline.py` docstring output list stays accurate.
- **R12** Process: self-review of `git diff main...HEAD`, then an independent fresh-subagent review, are both finished and their valid findings fixed **before** anything is pushed or a PR is opened. All CI checks are run locally first, so CI runs once on reviewed code.

## Files

- Create `seasons.py`, `fetch.py`, `clean.py`, `write.py`, `tests/test_module_boundaries.py`.
- Modify `pipeline.py` (shrinks to wiring), `README.md`.
- Modify (retarget patches only) `tests/test_current_season_teams.py`, `tests/test_default_season.py`, `tests/test_encoding.py`, `tests/test_metrics.py`, `tests/test_minutes_games.py`, `tests/test_repo_files.py` and `tests/test_team_rows.py` (the 7 files that mention `pipeline`).
- Unchanged: `metrics.py`, everything under `data/`, `assets/`, workflows, `update_wnba.sh`.

## Phases

Each phase ends with the full test suite green and the byte-for-byte rebuild check, so any phase could be the last.

### Phase 0: Baseline (R6, R8)

- [x] Record `python3 -m pytest -q` result (106 passed on main) and `git status --porcelain` clean.
- [x] Run `python pipeline.py --season 2023 2024 2025 2026 --from-raw`; confirm `git status --porcelain -- data` is empty. This is the reference the later phases must match.

**Done when:** both commands behave as above on a clean `feature/split-pipeline`.

### Phase 1: `seasons.py` and `fetch.py` (R1, R4, R6, R8)

- [x] Move the calendar names to `seasons.py`; `pipeline.py` calls `seasons.default_season()` and `seasons._today()`.
- [x] Move the fetch names to `fetch.py`; `build_season` calls `fetch.fetch_html` / `fetch.parse_raw` as attributes.
- [x] Retarget tests: `_today` patches to `seasons`, `CACHE_DIR` / `requests` / `fetch_html` / `parse_raw` patches to `fetch`.
- [x] `known_seasons` stays in `pipeline.py` for now and uses `seasons._today()` (moves in Phase 3).

**Done when:** `python -m pytest -q` passes, `git status --porcelain` is empty after it (R8), and the `--from-raw` rebuild leaves `data/` unchanged.

### Phase 2: `clean.py` (R2, R6, R7, R9)

- [x] Move the clean names to `clean.py`; `build_season` calls `clean.clean(raw)` and `clean.clean_team_rows(raw)`. `SeasonNotStarted` is imported where `main` catches it.
- [x] Update test imports (`from pipeline import clean` becomes `from clean import clean`, `pipeline.SeasonNotStarted` becomes `clean.SeasonNotStarted`).
- [x] Add `tests/test_module_boundaries.py`: parses `clean.py` and asserts it imports neither `requests` nor `pathlib`; asserts `requests` is imported only by `fetch.py` among the root modules. Run it first against the unsplit tree and see it fail.

**Done when:** full tests pass, `git status --porcelain` empty, rebuild unchanged.

### Phase 3: `write.py`, slim `pipeline.py`, README (R3, R5, R7, R8, R10, R11)

- [x] Move the write names and `known_seasons` to `write.py`; add `write_raw` and `write_cleaned` and call them from `build_season` in the same order as today.
- [x] Retarget the `RAW_DIR` / `CLEAN_DIR` / `METRICS_DIR` / `TEAMS_DIR` patches to `write` in every test file that has them.
- [x] Check `pipeline.py` against R5: no paths, no file-name patterns, no cleaning rules left.
- [x] README Project Structure: add the four modules; update the `pipeline.py` line. Re-check the `pipeline.py` docstring still matches the files written.
- [x] Confirm `update_wnba.sh` and both workflows need no edit (grep for `pipeline`); run `python check_repo_files.py`.

**Done when:** full tests pass, `git status --porcelain` empty after them, rebuild unchanged, `python pipeline.py --help` text identical to main's (diff the two outputs), `check_repo_files.py` exits 0.

### Phase 4: Reviews, then PR (R12)

- [x] Run everything CI runs, locally: `python check_repo_files.py`; `python -m pytest -q`; the `--from-raw` rebuild with the network blocked (`HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9`) and the `data/` unchanged check; `node --test tests/site/*.test.js`; the browser check if Chrome is available (otherwise record that it was not run locally).
- [x] Self-review `git diff main...HEAD`; fix findings. (Found: missing blank line before `_log_zero_minutes`. Browser check ran locally with Chrome: 162 pages, 0 problems.)
- [x] Independent review by a fresh subagent (no high/medium findings; 3 low findings fixed: stronger boundary tests, direct tests for `make_dirs`/`write_last_updated`, removed the module-existence filter) given only the branch, the base and this plan path (per CLAUDE.md section 4). Fix valid findings, re-run the local checks, re-review if the fix was substantial. Disagreements go to you, not dismissed.
- [ ] **Only after both reviews are clean:** push and open the PR with the review results, the retargeted test-line list (D4) and a link to this plan. Do not merge without your go-ahead.

**Done when:** both reviews are clean and the local checks are green before the first push, so CI runs once.

## Review focus (failure modes the tasks above must be checked against)

1. A test patches a name on the wrong module and writes into the real `data/` (R8; checked by `git status` after the suite).
2. `from write import RAW_DIR` style imports sneak in and freeze the path before a patch applies (R3, R8).
3. A write-order change leaves a stray raw file for an empty season, or prunes team files before a failure (R7, D5).
4. Circular imports (`write` needing `seasons`, nothing needing `pipeline`); imports go one way: `pipeline` → the rest.
5. A changed log line or `--help` text, which would mean "no behaviour change" was not true (R6).
