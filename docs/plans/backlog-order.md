# Backlog order

Open issues: #22 (process), #19 (data), #21 (pipeline split), #20 (player IDs), #7 (compare page).
Decided not to do (from the review): keep `CurrentSeasonTeams/` and `AllPlayersMetrics.csv`; site is 2023 onward by design; the refresh stays a manual Stream Deck run; the PER formula comes from the book Scorecasting.

## Requirements
1. Every open issue has a place in the order, with a reason.
2. Each step can be finished and verified on its own.
3. Each step leaves `main` working (all PR checks green).
4. Work that changes data shape goes before work that builds on that data.

## Order

- [ ] **1. #22 Catch problems before the PR** (R2, R3). Small and helps every later PR: checklist, junk-file check, labels. Done when: the template shows on a new PR, and CI fails on a planted `.DS_Store`.
- [ ] **2. #19 Minutes and games in every ratings file** (R3, R4). Changes the data shape, so do it before anything reads those files. Done when: all metrics files have `G` and `MP`, a zero-minute test passes, and the rebuild check is green.
- [ ] **3. #21 Split pipeline.py** (R2, R3). No behaviour change; makes the next step easier because fetch and clean are separate. Done when: tests pass and `--from-raw` leaves `data/` identical.
- [ ] **4. #20 Player IDs** (R3, R4). The biggest change and touches data and site. Needs a short spec first. Done when: IDs in every file, site joins use them, same-name test passes.
- [ ] **5. #7 Compare two players** (R3, R4). Last, so it is built once on IDs and the new minutes columns instead of being reworked. Done when: the issue's own checklist passes.

## Why this order
#22 first because it reduces the "second QA commit" pattern for everything after it. #19 before #21 and #20 because both read the metrics files. #21 before #20 so the ID change lands in small, separate modules. #7 last because it depends on #19 and #20.
