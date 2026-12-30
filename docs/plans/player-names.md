# Keep old links and search working when a player is renamed (issue #54)

Read this file, then your phase's plan. Requirements and design live here only.

## Problem

Basketball-Reference renames players, and a new download applies the new name to that season. The old spelling then exists nowhere except the hand-kept `OLD_NAMES` in `assets/data.js`.

## Design

`data/PlayerNames.csv`, columns `PlayerID,Name`, holds **every known spelling** of each player who has had two or more, current one included. Sorted by `PlayerID`, then `Name`.

The pipeline owns it. Before it overwrites a raw file, it takes the union of: the names file, every raw file on disk, and the new download. Spellings are only ever added.

Why all spellings, not only past ones: the daily run downloads one season, so older seasons keep the old name. A search of an old season by the new name needs the new name in the file.

Rejected: a list of past names only (misses the case above unless the players page loads every season); a ledger of every player's name (about 335 rows that mostly repeat the data).

## Requirements

- **R1** (#55) The pipeline keeps `data/PlayerNames.csv` as described above.
- **R2** (#55) It is seeded with the six entries of `OLD_NAMES`; the pipeline adds their current names.
- **R3** (#55) A rename on a new download is recorded with no hand editing, including when the season being overwritten is the only one holding the old name.
- **R4** (#55) A run that fails after recording loses no old spelling.
- **R5** (#55) `--from-raw` over the committed data leaves `data/` unchanged.
- **R6** (#55) `check_repo_files.py` allows the file.
- **R7** (#55) Tests cover rename detection (R3), repeat runs (R5) and R4.
- **R8** (#56) The site reads the file; `OLD_NAMES` is gone.
- **R9** (#56) Old `player.html?name=` links resolve, including garbled and `visuals/` redirected ones.
- **R10** (#56) Players-page search finds a player by any spelling in any season.
- **R11** (#56) A missing names file (404) leaves pages working without extra spellings; any other load failure is shown, not silently ignored.
- **R12** (#56) New logic has unit tests and `browser_check.js` passes.
- **R13** README describes the file.

## Edge cases

1. A `*` Hall of Fame marker is not a different spelling.
2. Repeated header rows and blank IDs in raw files contribute nothing.
3. A name with a comma or quote survives the CSV round trip.
4. A renamed player's old name now belonging to someone else leads to the existing chooser.
5. Two renames (A, B, C) keep all three spellings.
6. A missing names file on the first run is created, not an error.
7. A damaged names file (missing column) stops the run; it is never overwritten with less.

## Phases

| Phase | Issue | Plan | Branch | Requirements |
|---|---|---|---|---|
| 1 | #55 | [player-names-pipeline.md](player-names-pipeline.md) | `feature/player-names-pipeline` (from main) | R1-R7, R13 (data layout) |
| 2 | #56 | [player-names-site.md](player-names-site.md) | `feature/player-names-site` (from phase 1) | R8-R12, R13 (links and search) |

- [x] Phase 1 built, reviewed, findings fixed
- [x] Phase 2 built, reviewed, findings fixed
- [x] Whole-issue check of `main...feature/player-names-site` against R1-R13
- [x] Independent review of the whole issue, findings fixed

## Process per phase

1. **Implementer** (subagent): check the plan against the code, record any change in the plan, build test-first, commit.
2. **Reviewer** (fresh subagent, given only branch, base and plan paths): judge each requirement met, partly met or missing; run the checks; report file, line, severity and a failing case; edit nothing.
3. The same implementer fixes the findings. A disagreement goes to Stephen with the reason.

## Constraints

- Python is `.venv/bin/python`. No new dependencies. `metrics.py` does not change.
- Follow CLAUDE.md and CONTRIBUTING.md. Branches stay local until the reviews are clean; then the #55 PR opens first and the #56 PR after it merges. No merge without an explicit go-ahead.

## Whole-issue check

`main...feature/player-names-site` read against R1-R13: all met. One gap fixed: a run killed mid-save could leave `data/PlayerNames.csv.tmp` for `git add data` to commit, so it is now ignored.

Checked beyond the phases:
- All six former `OLD_NAMES` entries opened as `visuals/player.html?name=` links in Chrome, served under `/WNBA-Player-Rating/`: each reached the player.
- A real 2026 download in a scratch clone, with one raw name altered first: the altered spelling was recorded with no hand editing.

Not verified: Python 3.12 (CI's version) and the live site.

## Independent review of the whole issue

R1-R13, the edge cases and each issue's "Done when" met; nothing above low severity.

Fixed:
- Site tests read live data, so a source reverting a rename, or giving an old name to someone else, would have failed an unrelated PR. They now ask that the name leads to the player, directly or through the chooser. The assertion that no old name is in the data is removed: by design that can now happen.
- The site kept a hand-added `*` that the pipeline strips.

Left as is:
- A raw file from before player IDs is downloaded over without recording its names: with no ID there is nothing to file them under. No committed raw file lacks IDs.
- The site accepts a whitespace-only line that the pipeline calls damaged. No name is lost.
- `browser_check.js` still expects today's names (as it already did for this link on main), so a source revert of the DiLeo rename would need its expected text updated.
