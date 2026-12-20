# Clean up the README "How to Run" (issue #26)

> **For agentic workers:** use superpowers:executing-plans. Tick boxes only after the check has run.

**Goal:** A new reader can go from `git clone` to the site running locally using only the README, and step 3 ("Run the pipeline") leads with the one command most people need.

**Spec:** GitHub issue #26 (https://github.com/smonroe6/WNBA-Player-Rating/issues/26). Docs only. The backlog order file does not list it; the issue says it can go in at any point.

**Branch:** `docs/readme-how-to-run` (already created from up-to-date `main`, 2e222f5). Per your global rule the prefix is normally `feature/` or `fix/`; say so if you want it renamed.

## Where things stand today (checked 2026-12-20)

`README.md` is 188 lines. "How to Run" is lines 116-165:

- Steps 1, 2 and 4 are bare lines (`git clone ...`, `pip install ...`, `python -m pytest`), not code blocks. Step 1's two lines end in trailing double spaces to force a line break.
- Step 3 has five commands as bare lines, then one 4-line paragraph (cache, retries, column check, `--min-minutes`), then three more paragraphs: "Filtering small samples", "Zero-minute players", and one 9-line paragraph on `CurrentSeasonTeams/` pruning that also holds the 80% rule and the `--season` range (1997 to the current year).
- No step says what a successful run prints, or which files change.
- Nothing connects "run the pipeline" to "see the site". The only local-site instructions are in "Project Structure" (`python3 -m http.server`, line ~66), far from How to Run.
- Commands say `python`, but on this machine only `python3` exists (`python: command not found`), and the site instructions already say `python3`.
- Other README spots with the same problems: the "Traded players" paragraph and the "Pull requests to `main`" paragraph (both long, in the middle of Project Structure); the four metric formulas are bare lines, but the issue says to leave the formula and metric explanations as they are.

## Decisions to confirm

- **D1 Which is "the one command"?** Recommendation: `python3 pipeline.py`. It refreshes the current season, which is what the Stream Deck script and the workflow do. Note the committed `data/` already makes the site work with no pipeline run at all, so the first-run path is install, `python3 -m http.server`, open the page, and the pipeline is the optional "refresh the data" step. *Alternative:* lead with `--from-raw` (offline, safe, no scraping).
- **D2 `python` becomes `python3` in every README command.** Matches this machine and the existing `http.server` line. *Alternative:* keep `python`.
- **D3 New "How the data files are written" section goes right after "How to Run"** (before Future Enhancements), holding the `CurrentSeasonTeams/` rules, the 80% pruning rule, the partial-scrape warning and the cache/retry details. *Alternative:* a separate `docs/data-files.md`; rejected as more places to keep in step.
- **D4 "Filtering small samples" and "Zero-minute players" move to that same new section** (they describe the output files, not steps), shortened to bullets. Wording stays; no facts removed.
- **D5 Success output.** I capture the real lines from a `--from-raw` run and paste them. The lines a live fetch adds (page download, retry) I would take from reading `fetch.py`/`pipeline.py` rather than a real scrape, unless you say a single live scrape of one season is fine. I'll mark which is which.
- **D6 Other README problems:** I fix the two long paragraphs in Project Structure (move "Traded players" under the data-files section as a short list; turn the PR-checks paragraph into a 4-item list). Anything bigger gets listed in the PR, as the issue allows.

## Requirements

- **R1** Steps 1, 2, 3 and 4 each show every command in a fenced ```` ```bash ```` block, one command per block or one block per step, copyable with no trailing text.
- **R2** Step 3 opens with the single most-used command (D1) in its own block, then a table of the other options with one line each: `--season`, `--from-raw`, `--min-minutes`, `--refresh`. Flag names and defaults match `python3 pipeline.py --help` exactly (including `--cache-ttl` and `--delay`, either in the table or noted as "rarely needed").
- **R3** Step 3 no longer contains the pruning, 80% rule, partial-scrape, `CurrentSeasonTeams/` or file-writing details. Those live in a new section "How the data files are written" below How to Run, with every fact from the old paragraphs kept (80% threshold, warning and old files kept on a partial scrape, prune happens after everything else is written, rebuilding an older year never touches the folder, 1997 to current-year season range).
- **R4** Step 3 says what success looks like: the console output lines, and which files change under `data/` (a short list: `Raw`, `Cleaned`, `Metrics`, `last_updated.txt`).
- **R5** A "view the site" step after the pipeline step gives the local-site commands (`python3 -m http.server`, then the URL), so the README flows clone, install, run, view, test. The duplicate instructions in Project Structure are replaced by a link to it.
- **R6** A clean-checkout run proves it: clone the branch into a fresh directory, create a venv, follow the README steps literally (using `--from-raw` for the pipeline step so no scraping), start the server and fetch `/index.html` and one CSV with `curl`; all commands work unmodified.
- **R7** Keep unchanged, byte for byte: the Scorecasting formula note wherever it appears, and the "Metrics Explained" section (lines 84-114).
- **R8** The rest of the README is audited for the same problems (paragraphs over about 5 lines or 80 words, commands outside code blocks); each is either fixed or listed in the PR under Known gaps. The audit result is recorded in this plan file.
- **R9** No facts are lost or invented: every behavioural claim in the new text is checked against `pipeline.py --help`, `fetch.py`, `write.py` or `clean.py`, and the checks are listed in the PR.
- **R10** Docs only: `git diff main...HEAD --stat` shows only `README.md` and `docs/plans/readme-how-to-run.md`; `python3 check_repo_files.py`, `python3 -m pytest -q`, `node --test tests/site/*.test.js` and the `--from-raw` rebuild (`git status --porcelain -- data` empty) all pass, because CI runs them on every PR.
- **R11** Process: self-review of `git diff main...HEAD`, then an independent fresh-subagent review (no session history; given only branch, base and this plan path), are both finished and their valid findings fixed **before** anything is pushed or a PR is opened. All CI checks are run locally first, so CI runs once on reviewed code. The PR uses `.github/pull_request_template.md`; "Old vs new output compared" is answered with the old/new README fact comparison from R9.

## Phases

Each phase is small enough to finish in one sitting and leaves the README valid.

### Phase 1: Capture facts (no README edits) - covers R4, R9
- [x] Run `python3 pipeline.py --help` and save it to the scratchpad as the source for every flag line.
- [x] Run `python3 pipeline.py --season 2026 --from-raw`, copy the exact output lines, then confirm `git status --porcelain -- data` is empty (a rebuild changes nothing).
- [x] Read `fetch.py` and `write.py` and list the extra lines a live run prints (D5).
- [x] Write the fact list (every claim in old step 3 and where it is true in code) into a "Facts checked" section at the bottom of this file.
- **Done when:** the Facts section lists each old claim with its source file/line, and the `data/` status check printed nothing.

### Phase 2: Rewrite steps 1-4 - covers R1, R2, R4, R5, R7
- [x] Steps 1, 2 and 4 into code blocks; `python` to `python3` (D2).
- [x] Step 3: lead command, options table, "what you should see" with the captured output and changed-files list.
- [x] Add "View the site" step; replace Project Structure's duplicate local-run text with a link.
- **Done when:** (a) `awk` over the How to Run section finds no command line outside a fence; (b) every flag in the README is in the `--help` output and every flag in `--help` is in the README; (c) `git diff main...HEAD -- README.md` shows no change inside lines 84-114 (Metrics Explained).

### Phase 3: Move maintainer details - covers R3, R7
- [x] Create "How the data files are written" after How to Run: current-season folder, 80% rule, partial scrape, pruning order, cache and retries, small-sample filtering, zero-minute players, traded players (D3, D4).
- [x] Shorten the old paragraphs to bullets without dropping a fact.
- **Done when:** each fact in the Phase 1 list appears in exactly one place in the README (checked by listing the old sentence and its new location in the Facts section), and Step 3 no longer mentions `CurrentSeasonTeams`, `80%` or `prune`.

### Phase 4: Audit the rest and verify from a clean checkout - covers R6, R8
- [x] Audit: list paragraphs over 5 lines and commands outside fences across the whole README (`awk` script in the scratchpad), fix them or list them under "Audit result" in this file (D6).
- [x] Clean checkout in the scratchpad: `git clone <repo> --branch docs/readme-how-to-run`, `python3 -m venv .venv`, `.venv/bin/pip install -r requirements.txt`, then follow the README commands exactly, `--from-raw` for step 3, start the server on a spare port, `curl -sf` the home page and `data/Metrics/AllPlayersMetrics.csv`, stop the server.
- [x] Record each command and its result in "Clean-checkout run" in this file; any step that needed a fix goes back into the README.
- **Done when:** every command ran unmodified and the curl calls returned 200, and the audit list is either empty or fully listed in this file.

### Phase 5: Local CI and reviews, then PR - covers R10, R11
- [x] Run everything CI runs locally: `python3 check_repo_files.py`, `python3 -m pytest -q`, `node --test tests/site/*.test.js`, the `--from-raw` rebuild with `git status --porcelain -- data` empty, `git diff main...HEAD --stat` limited to the two docs files, and `npm ci && node tests/site/browser_check.js` if the browser check passes on this machine (otherwise say it was not run).
- [x] Self-review `git diff main...HEAD`; fix what I find.
- [x] Independent review: a fresh general-purpose subagent given only the branch, base `main`, and the plan path; told to grade each R1-R11 as met, partly met or missing, check every README command against the code, run the tests and report only. Fix valid findings, re-run local checks, and re-review if the fix was substantial.
- [ ] Only then push the branch and open the PR from the template (links this plan, review results, known gaps). Do not merge; you say when.
- **Done when:** both reviews are finished and fixed, local checks are green, and only after that is there a pushed branch or PR. CI then runs once.

## Requirement coverage

R1: P2 · R2: P2 · R3: P3 · R4: P1, P2 · R5: P2 · R6: P4 · R7: P2, P3 · R8: P4 · R9: P1 · R10: P5 · R11: P5. Every requirement appears in at least one phase.

## Known risks

- Wording drift: moving facts between sections can quietly drop one. The Facts table in Phase 1 and the check in Phase 3 exist for that.
- The success-output lines can go stale if `pipeline.py` logging changes later; I'll say they are examples ("you should see lines like").

## Facts checked (Phase 1, 2026-12-20, main at 2e222f5)

`python3 pipeline.py --season 2026 --from-raw` printed exactly this, and `git status --porcelain -- data` was empty afterwards:

```
[2026]
  238 players scored
  260 player-team rows scored
AllPlayersMetrics.csv: seasons [2023, 2024, 2025, 2026]
```

A live run (no `--from-raw`) can also print `  using cached page (N min old)`, `  attempt N failed (...); sleeping Ns`, and the season-has-no-data fallback `  YYYY has no data yet (...); using YYYY-1 instead`. Any run can print the zero-minute line, `WARNING:` lines (non-numeric rows dropped, duplicate names, partial scrape) and `removed stale XXX.csv`. These are taken from the code, not from a live scrape.

| # | Claim in the old README | Where it is true |
|---|---|---|
| F1 | No code edits for a new season; default is the current season, last year until May | `seasons.default_season` (month >= 5), falls back to last year if no players yet (`pipeline.main`) |
| F2 | Pages cached in `data/.cache` for 30 minutes; `--refresh` bypasses | `fetch.CACHE_DIR`, `--cache-ttl` default 30, `--refresh` |
| F3 | Requests retry with backoff | `fetch.fetch_html`, 4 attempts, sleep 10, 20, 40s, honors `Retry-After` |
| F4 | Scraper checks expected columns | `clean.EXPECTED_RAW`, `fetch.parse_raw` |
| F5 | `--min-minutes` drops small-sample players; default keeps everyone | `--min-minutes` default 0; per-team rows are never filtered (`pipeline.build_season`) |
| F6 | `--season` accepts 1997 to the current year | `seasons.FIRST_SEASON`, `pipeline.main` range check |
| F7 | Every ratings file has G and MP; the site uses 7 minutes per team game so far | `metrics.CONTEXT_COLUMNS`; `assets/data.js` line 72, `assets/home.js` line 44 |
| F8 | Zero-minute players kept, NBAPER/WNBAPER blank, WinScore/Efficiency filled, a line is printed | `pipeline._log_zero_minutes` |
| F9 | `CurrentSeasonTeams/` holds only the highest known season; older-year rebuild never touches it | `write.known_seasons`, `pipeline.main` (`is_current`) |
| F10 | Pruning happens after everything is written, only if new season has at least 80% as many teams, else warning and old files kept | `write.prune_team_files`, `write.MIN_TEAM_FRACTION`; prune is last in `pipeline.main` |
| F11 | **New, not in old README:** `--from-raw` does not write `last_updated.txt`; only live runs do | `pipeline.main` (`if not args.from_raw`) |
| F12 | **New:** `--delay` (default 4s) is the pause between seasons when fetching live | `pipeline.main` |

F11 matters for R4: "which files change" differs for a live run and a `--from-raw` run.

## Phase 2-3 results

- Step 3 flags equal `--help` flags (only `|---|` table separator differs from the grep). Metrics Explained section identical to main. No `CurrentSeasonTeams`, `80%` or `prune` in step 3. No command outside a fence.
- Decision made while building: the Test step (new step 5) now holds the JS tests, browser checks and the PR-checks list that used to sit in Project Structure; Project Structure keeps one pointer sentence. The new data-files heading has no emoji so its anchor is `#how-the-data-files-are-written`.
- Fact placement: F1 step 3 · F2 data-files "Downloading" · F3 same · F4 same · F5 data-files "Filtering" + step 3 table · F6 table · F7/F8 data-files · F9/F10 data-files "CurrentSeasonTeams" · F11 step 3 "changed files" · F12 step 3.

## Audit result (Phase 4)

Paragraphs over 5 lines or 80 words, whole README: only the Project Structure file tree, the options table and two bullet lists in the data-files section (all intended). No prose paragraph over 5 lines. No command outside a fence. The four metric formulas are bare lines; left alone as the issue says. Nothing to list as a known gap, except that the formulas stay unfenced by decision.

## Clean-checkout run (Phase 4)

Fresh `git clone --branch docs/readme-how-to-run` into the scratchpad, `python3 -m venv .venv`, `pip install -r requirements.txt` (ok), `python3 pipeline.py --season 2026 --from-raw` printed exactly the four lines shown in the README and left `git status --porcelain -- data` empty, `python3 -m http.server 8765` served `index.html`, `players.html` and `data/Metrics/AllPlayersMetrics.csv` with HTTP 200, and `python3 -m pytest` gave 112 passed. A live download (no `--from-raw`) was not run; its output lines come from the code.

## Review results (Phase 5)

Self-review of `git diff main...HEAD`: no defects found. Browser check not run (Node 20.16 here, needs 22.12+).

Independent review (fresh subagent, branch + base + plan path only): R1-R10 met, R11 in progress at the time, no high or medium findings, five low:
1. `--min-minutes 100` example overwrites committed `data/` with no warning. **Fixed:** note with `git restore data`.
2. `--min-minutes` row lost "applies to every metrics file including AllPlayersMetrics.csv". **Fixed.**
3. Changed-files list omitted `CurrentSeasonTeams/` and that `data/.cache` is git-ignored. **Fixed.**
4. `pipeline.py` docstring and `--help` still say `python`, README says `python3`. **Not fixed: code is out of scope for this docs-only branch.** Listed as a known gap.
5. New heading has no emoji. **Kept:** deliberate, gives a reliable anchor.
