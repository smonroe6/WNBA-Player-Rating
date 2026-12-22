# Identify players by ID (issue #20): spec and overall plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development or superpowers:executing-plans, task by task. Read this file and your sub-issue plan.

**Goal:** Basketball-Reference's player ID, not the display name, identifies a player in every data file, in the pipeline and on the site.

**Architecture:** `fetch.parse_raw` reads each player's ID from the page's links and adds a `PlayerID` column. It flows through cleaning, scoring and writing, and the site joins and links on it. Names are for display and search only.

**Tech stack:** Python (pandas 2.x, lxml<6), plain browser JavaScript, pytest, `node --test`, `browser_check.js`.

## Global constraints

- Column name `PlayerID`, placed immediately after `Player`. Value is the page-link slug, e.g. `/wnba/players/a/alexaka01w.html` -> `alexaka01w`.
- Player page URL: `player.html?id=<PlayerID>&season=<year>`.
- Names are never used as a key once phase 3 is done, except to resolve an old `?name=` link or a search.
- No new runtime dependencies. `metrics.py` formulas do not change.
- Never touch `main`. Follow CONTRIBUTING.md and the CLAUDE.md review steps.
- Python: `.venv/bin/python`. Baseline on main: 112 Python tests and 81 JavaScript tests pass.

## Requirements

- **R1** The scraper reads each player's ID from the page links. A player row with no readable ID stops the run; nothing is written with a blank ID.
- **R2** The 2023-2026 raw files have an ID on every player row.
- **R3** Numbers that changed because of the new download are listed and reviewed (recorded in `player-ids-scrape.md`).
- **R4** Every file the pipeline writes has `PlayerID`.
- **R5** The pipeline matches players by ID (traded/TOT handling, partial flag, duplicate check).
- **R6** A test covers two same-named players (one of them traded) and one player with two spellings.
- **R7** The accent-drift check from #17 (`KNOWN_ACCENT_DRIFT` in `tests/site/data.test.js`) and the Python spelling test `test_2026_names_match_earlier_spelling` are replaced by an ID sanity check.
- **R8** Site joins and the player page use the ID; names are for display and search only.
- **R9** Old `player.html?name=` links, including those redirected from the earlier site (`visuals/player.html?name=`), still work.
- **R10** A name shared by two players leads to a way to pick the right one.
- **R11** `browser_check.js` passes and new site logic has unit tests.
- **R12** README describes the new column and URL.

## Review focus

1. A real player row without a link (site layout change): the run fails loudly, existing files untouched.
2. One ID, different names in different seasons: one player page listing all seasons, showing the newest name; either name finds them.
3. `?id=` unknown, or `id` and `name` both present: a valid `id` wins; an unknown `id` falls back to `name`, else the not-found page.
4. A raw file without `PlayerID` used with `--from-raw`: a clear error naming the season, not a silent blank column.
5. Two same-named players in search suggestions: two distinguishable entries, not one.

## Phases

| Phase | Sub-issue | Plan | Branch | Requirements | Done when |
|---|---|---|---|---|---|
| 1 | #46 | [player-ids-scrape.md](player-ids-scrape.md) | `feature/player-ids-scrape` (from main) | R1-R3 | tests green; `--from-raw` rebuild leaves `data/` unchanged |
| 2 | #47 | [player-ids-pipeline.md](player-ids-pipeline.md) | `feature/player-ids-pipeline` (from phase 1) | R4-R7, R12 (column) | same, plus the R6 test |
| 3 | #48 | [player-ids-site.md](player-ids-site.md) | `feature/player-ids-site` (from phase 2) | R8-R11, R12 (URL) | same, plus `node --test` and `browser_check.js` |

- [x] Phase 1 built and reviewed
- [x] Phase 2 built and reviewed
- [x] Phase 3 built and reviewed
- [ ] Whole-issue review of `main...feature/player-ids-site`

**Process per phase:** a builder subagent revises its plan (recording changes in it), builds test-first, has its own fresh QA subagent review, fixes, and commits. The main session then reviews the branch. A final fresh subagent reviews the whole issue.

**Pull requests:** CI only runs on PRs to `main`, so the branches stay local and stacked until review is done. The #46 PR is opened first; each later one after the one before it merges and it has been rebased onto main. No PR is merged without an explicit go-ahead.
