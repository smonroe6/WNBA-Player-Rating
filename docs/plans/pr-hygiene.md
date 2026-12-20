# Catch problems before the PR (issue #22)

> **For agentic workers:** use superpowers:executing-plans (or subagent-driven-development). Tick boxes as each step is verified.

**Goal:** Stop the "second QA commit" pattern: a PR template, a CI junk-file check, branch auto-delete, and complete labels.

**Spec:** GitHub issue #22 (https://github.com/smonroe6/WNBA-Player-Rating/issues/22).

**Branch:** `feature/pr-hygiene-checks`

## Where things stand today (checked 2026-12-20)

- Labels `bug`, `design`, `process`, `site` already exist, and all 11 issues (open and closed) carry one. Only a re-check is left.
- The leftover branch `fix/default-season` is already gone: `git ls-remote --heads origin` lists only `main`.
- `.github/pull_request_template.md` does not exist.
- CI (`.github/workflows/pr-checks.yml`) has no junk-file step. `.DS_Store` is in `.gitignore`, but ignoring does not stop `git add -f` or an older commit.
- `delete_branch_on_merge` is `false`. The user (`smonroe6`) has ADMIN, so this is theirs to approve.

## Requirements

- **R1** `.github/pull_request_template.md` has a short checklist: plan link (anything beyond a one-file fix), "old vs new output compared" (rewrites), edge cases tested (dates, accents, empty data), no stray files, independent review done.
- **R2** The checklist wording says the independent review happens **before** the PR is opened (the new workflow), so checks run once.
- **R3** CI fails on tracked OS/editor junk anywhere in the repo (`.DS_Store`, `Thumbs.db`, `._*`, `__pycache__/`, `*.pyc`).
- **R4** CI fails on any tracked file in `data/` that the pipeline does not produce. Allowed: `Raw/{Y}Data.csv`, `Cleaned/{Y}Data.csv`, `Cleaned/{Y}TeamData.csv`, `Metrics/{Y}Metrics.csv`, `Metrics/{Y}TeamMetrics.csv`, `Metrics/AllPlayersMetrics.csv`, `Metrics/last_updated.txt`, `Metrics/CurrentSeasonTeams/{TEAM}.csv`, `Metrics/CurrentSeasonTeams/{Y}Metrics.csv`.
- **R5** CI fails when `CurrentSeasonTeams/` holds more than one `{Y}Metrics.csv` (the stray 2024 team file case: the name looks valid, but only the latest season belongs there).
- **R6** The error message lists each offending path and says why, so the fix is obvious from the CI log.
- **R7** The allowed-file list cannot silently drift from the pipeline: a test rebuilds from `data/Raw` in a temp dir and asserts every file written matches the allowed patterns.
- **R8** The check passes on the repo as it is today (no false positive on `main`).
- **R9** GitHub setting "Automatically delete head branches" is on (needs the user's yes).
- **R10** The leftover remote branch is gone (re-verify; already true).
- **R11** Labels `bug`, `design`, `process`, `site` exist and every open and closed issue has one (re-verify; already true).
- **R12** Process: all QA (self-review + independent review) is finished and fixed **before** the PR is opened, and the full check suite passes locally first, so the PR's CI run is the only one.

## Files

- Create `check_repo_files.py` (repo root, next to `pipeline.py`): `find_problems(paths: list[str]) -> list[str]`, and a `main()` that reads `git ls-files` and exits 1 with the messages.
- Create `tests/test_repo_files.py`.
- Create `.github/pull_request_template.md`.
- Modify `.github/workflows/pr-checks.yml` (new step in the `python` job).
- Modify `.gitignore` (add `Thumbs.db`, `._*`).

## Phases

### Phase 1: the junk-file check (R3, R4, R5, R6, R8)

- [x] Write failing tests in `tests/test_repo_files.py` against `find_problems`:
  - `test_clean_repo_passes`: a realistic path list returns `[]`.
  - `test_ds_store_anywhere_fails` (`.DS_Store`, `data/Metrics/.DS_Store`): one message each.
  - `test_other_junk_fails`: `Thumbs.db`, `assets/._site.css`, `pipeline.pyc`, `tests/__pycache__/x.pyc`.
  - `test_unknown_data_file_fails`: `data/Metrics/notes.txt`, `data/Metrics/2024TeamFile.csv`, `data/.cache/x.html`.
  - `test_two_current_season_files_fails`: `CurrentSeasonTeams/2024Metrics.csv` and `2026Metrics.csv` together.
  - `test_message_names_path_and_reason`.
  - `test_real_tracked_files_pass`: runs against `git ls-files` of this checkout (R8).
- [x] Run, confirm FAIL (module missing).
- [x] Implement `find_problems` and `main()` in `check_repo_files.py`: regexes for the allowed `data/` names, a junk-name list, the one-season rule.
- [x] Run `python -m pytest tests/test_repo_files.py -q`, confirm PASS.
- **Done when:** that command passes, and `python check_repo_files.py` exits 0 on the branch.

### Phase 2: pipeline-drift test and CI step (R4, R7, R3)

- [ ] Add `test_pipeline_outputs_are_all_allowed` to `tests/test_repo_files.py`: copy `data/Raw` into a tmp sandbox (same monkeypatch approach as `tests/test_default_season.py`), run `pipeline.main(["--season", "2025", "2026", "--from-raw"])`, list every file written, assert `find_problems` is empty for them under a `data/` prefix.
- [ ] Add step "Fail on junk or unexpected files" to the `python` job in `.github/workflows/pr-checks.yml`: `run: python check_repo_files.py` (stdlib only; place it before pytest so it fails fast).
- [ ] Add `Thumbs.db` and `._*` to `.gitignore`.
- [ ] Prove it bites (R3, R4, R5): in a throwaway copy via `git stash`-free method: `git worktree add` a temp worktree, `git add -f` a `.DS_Store` and a `data/Metrics/stray.csv`, run `python check_repo_files.py`, confirm exit 1 and both paths listed; remove the worktree.
- **Done when:** full `python -m pytest -q` passes and the planted-file run fails as described.

### Phase 3: PR template (R1, R2)

- [ ] Create `.github/pull_request_template.md` with sections: What and why; Plan link; checklist of the five items from R1 (each with a short "n/a because" hint), with the independent-review line worded "done and findings fixed *before* opening this PR"; How it was tested.
- [ ] Check the file is valid Markdown with GitHub task-list syntax (`- [ ]`) and fits roughly one screen.
- **Done when:** the file is committed on the branch; the real "shows on a new PR" check happens in Phase 6 (note: `gh pr create --body` replaces the template, so the PR body will paste the checklist in by hand).

### Phase 4: repo settings and labels (R9, R10, R11)

- [ ] Re-verify R10: `git ls-remote --heads origin` shows only `main` and this feature branch (once pushed).
- [ ] Re-verify R11: `gh issue list --state all --limit 200 --json number,labels` has no issue with an empty label list; `gh label list` has the four names.
- [ ] R9: **ask the user first**, then run `gh api -X PATCH repos/smonroe6/WNBA-Player-Rating -F delete_branch_on_merge=true` and confirm `gh api repos/smonroe6/WNBA-Player-Rating --jq .delete_branch_on_merge` prints `true`.
- **Done when:** all three checks print the expected output. The setting is outside the diff, so the PR body states it.

### Phase 5: full local check, then both QA reviews, before any PR (R12)

Purpose: nothing is pushed until it is already clean, so CI runs once.

- [ ] Run everything CI runs, locally: `python check_repo_files.py`, `python -m pytest -q`, `node --test tests/site/*.test.js`, `python pipeline.py --season 2023 2024 2025 2026 --from-raw` followed by `git status --porcelain -- data` (must be empty), and `node tests/site/browser_check.js --chrome "<local Chrome>"` if Chrome is available (otherwise say so).
- [ ] Self-review: read `git diff main...HEAD` in full. Look for false positives on legitimate files (a new season file, `last_updated.txt`), regex gaps (case, nested paths), and a template that is too long.
- [ ] Independent review: start a fresh subagent (not a fork) with no session history. Give it only the branch name `feature/pr-hygiene-checks`, the base `main`, and the plan path `docs/plans/pr-hygiene.md`; no PR exists yet, so it reviews `git diff main...feature/pr-hygiene-checks`. It judges each of R1 to R12 as met, partly met or missing, hunts for bugs and weak tests, runs the tests itself, and reports file, line, severity and a concrete failing case. Report only, no edits.
- [ ] Fix valid findings and re-run the Phase 5 local checks. A substantial fix gets a second fresh review. Disagreements go to the user with a reason.
- **Done when:** both reviews are clean or answered, and the local suite is green after the last change.

### Phase 6: push, open the PR, confirm first-run green (R1, R12)

- [ ] Commit per phase as built (plan and code together), then `git push -u origin feature/pr-hygiene-checks`.
- [ ] `gh pr create` with: what and why, how tested (including the planted-file proof and the Phase 5 results), link to this plan, the settings change, and the filled-in checklist.
- [ ] Watch the three CI jobs; they should pass on the first run with no follow-up commit.
- [ ] Confirm the template text appears when opening the "new PR" page for the branch (GitHub's compare view), or record that the template can only be confirmed after merge, since GitHub reads it from the default branch.
- **Done when:** PR open and checks green. Then stop: merge only on the user's explicit go-ahead, squash and delete branch.

## Coverage check

R1 → P3 · R2 → P3 · R3 → P1, P2 · R4 → P1, P2 · R5 → P1, P2 · R6 → P1 · R7 → P2 · R8 → P1 · R9, R10, R11 → P4 · R12 → P5, P6.

## Review focus (inputs most likely to bite)

1. A legitimate new season (`2027Metrics.csv`, `2027Data.csv`) must pass; the allowed patterns are year-generic.
2. Windows-style or nested junk (`assets/sub/.DS_Store`) must be caught.
3. A partial or in-progress season leaving two `CurrentSeasonTeams/{Y}Metrics.csv` is a real failure, not a pass.
4. `git ls-files` includes deleted-but-staged paths in odd cases; the check only runs on a clean CI checkout, so this is accepted.
5. Pipeline adds a new output file later: the drift test (R7) fails with a clear message, forcing the allowed list to be updated in the same PR.

## Decisions to confirm

- Check lives in a stdlib-only root script (no new dependency, runs before `pip install` finishes caching). Alternative: put it inside pytest only. The script is better because the failure shows as its own named CI step.
- QA reviews happen before the PR, per your instruction. CLAUDE.md sections 4 and 5 were updated (2026-12-20) to match: review first, then open the PR. The independent reviewer gets the branch and plan instead of a PR number.
