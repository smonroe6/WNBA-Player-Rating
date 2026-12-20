# Traded players on team rosters (issue #6)

## Requirements
1. A traded player appears on every team they played for, with that team's games, minutes and ratings.
2. Team rows come from per-team stats (`data/Cleaned/{Y}TeamData.csv`, `data/Metrics/{Y}TeamMetrics.csv`); each partial row is labelled.
3. The minutes threshold is the league rule; each row is judged on its own team minutes (below it: muted, sorted last).
4. League views, rankings and `AllPlayersMetrics` are unchanged; a traded player stays one row ("Multiple teams").
5. Team rows add up to the TOT row for every additive stat.
6. Existing data files are byte-identical after a rebuild.
7. The team page note explains the behaviour.

## Phases (all done)
- [x] Pipeline: `clean_team_rows`, team data and metrics files (R1, R2, R5, R6). Done when `pytest` passes and `--from-raw` leaves existing files unchanged.
- [x] Site: `joinStints`, `rosterRows`, team page labels and note (R1–R4, R7). Done when `node --test tests/site/*.test.js` passes.
- [x] Browser check: Phoenix and Atlanta pages show Bonner with the correct partial labels (R1, R3). Done when `node tests/site/browser_check.js` reports 0 problems.
