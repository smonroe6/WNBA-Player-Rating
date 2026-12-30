# Phase 2: use recorded names on the site (#56)

Design and requirements: [player-names.md](player-names.md). Covers R8-R12 and the rest of R13. Branch `feature/player-names-site`, from the finished phase 1 branch.

## Where it goes

- `assets/data.js`: a loader for `data/PlayerNames.csv` giving ID to spellings. `playerIndex` and `filterRows` take that map as an argument, so they stay pure.
- Callers: `assets/player.js` and `assets/players.js`. Search every asset for other uses of names before finishing.
- `assets/site.js`: `Name` joins `TEXT_COLUMNS`.
- R11 follows the season-loading rule already in `player.js`: 404 is skipped, other failures show the error with "Try again".

## Tasks

- [x] Failing tests in `tests/site/data.test.js`: each former `OLD_NAMES` link resolves from the committed CSV (also garbled, and through `legacy.js`); search of a season holding the **old** name finds the player by the **new** one and the reverse; edge case 4. The existing old-name tests move to the CSV and keep every case they assert.
- [x] Implement until they pass; delete `OLD_NAMES`.
- [x] `browser_check.js`: keep the old-name link check; add a players-page search by an old name; check R11 both ways by intercepting the request.
- [x] README: update the sentence on old name links and say search accepts past names.

## Changes found while building

The requirements are unchanged.

- The "404 means no extra spellings" rule is in `fetchNames`, in the pure part of `data.js`, so Node can test R11 (R12). `loadNames` is the browser wrapper.
- A file that loads but is not the names file (wrong header, blank ID or name, an HTML page) counts as a load failure and is shown (R11).
- The players page had no "Try again" at start-up. It has one now, for a failed season load too, and the message reads "The player data could not be loaded." for both.
- The players page ignores typing in the search box after a failed start, which would otherwise raise a script error.
- `tests/site/site.test.js` also covers `Name` staying text.
- "Every old-name entry is for a player in the data" now checks the six former entries. The file holds current spellings too, so the check cannot cover every row.

- From review: the site rejects what the pipeline's reader rejects (wrong or reordered columns, a row without two values, broken quoting, a bare `*`, bytes that are not UTF-8). `parseCSV` now reports `badQuotes` and `uneven` for this; other data files are read as before.
- From review: `parseCSV` treats a quote inside an unquoted field as text, as the pipeline's reader does, instead of dropping it.
- From review: `browser_check.js` types in the search box on the broken-names players page.

## Done when

The phase 1 "done when" checks pass, plus `node tests/site/browser_check.js` with 0 problems.
