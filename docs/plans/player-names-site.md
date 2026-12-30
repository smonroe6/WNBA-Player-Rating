# Phase 2: use recorded names on the site (#56)

Design and requirements: [player-names.md](player-names.md). Covers R8-R12 and the rest of R13. Branch `feature/player-names-site`, from the finished phase 1 branch.

## Where it goes

- `assets/data.js`: a loader for `data/PlayerNames.csv` giving ID to spellings. `playerIndex` and `filterRows` take that map as an argument, so they stay pure.
- Callers: `assets/player.js` and `assets/players.js`. Search every asset for other uses of names before finishing.
- `assets/site.js`: `Name` joins `TEXT_COLUMNS`.
- R11 follows the season-loading rule already in `player.js`: 404 is skipped, other failures show the error with "Try again".

## Tasks

- [ ] Failing tests in `tests/site/data.test.js`: each former `OLD_NAMES` link resolves from the committed CSV (also garbled, and through `legacy.js`); search of a season holding the **old** name finds the player by the **new** one and the reverse; edge case 4. The existing old-name tests move to the CSV and keep every case they assert.
- [ ] Implement until they pass; delete `OLD_NAMES`.
- [ ] `browser_check.js`: keep the old-name link check; add a players-page search by an old name; check R11 both ways by intercepting the request.
- [ ] README: update the sentence on old name links and say search accepts past names.

## Done when

The phase 1 "done when" checks pass, plus `node tests/site/browser_check.js` with 0 problems.
