# Use player IDs on the site (#48)

Spec: [player-ids.md](player-ids.md). Requirements R8-R11 and the URL half of R12. Branch `feature/player-ids-site`, from the finished #47 branch.

## Changes after checking the code and data

Checked against `assets/*.js`, `tests/site/*`, the data files and the history of `data/` on main.

1. **Old names (R9).** Some published names are in no data file any more, so an old `?name=` link cannot be resolved from the data. `data.js` gets `OLD_NAMES` (ID -> earlier spellings), which `playerIndex` adds to that player's `names`. Found by listing every `Player` value in every commit on main that no current name matches (ignoring case and accents):

   | Old name | ID | Now | When |
   |---|---|---|---|
   | Megan Gustafson | `gustame01w` | Megan DiLeo | #46 download |
   | Nia Coffey | `coffeni01w` | Nia Brodie | #46 download |
   | Eliška Hamzová | `hamzoel01w` | Eliška Joklová | site data, Sep 2026 |
   | Kadidja Diaby | `diabyka01w` | Kariata Diaby | site data, Jul 2025 |
   | Monique Akoa-Makani | `akoamo01w` | Monique Akoa Makani | site data, Jul 2025 |
   | Raquel Carrera Quintana | `carrera01w` | Raquel Carrera | site data, Sep 2026 |

   The other changes in the download review need no entry: Geiselsöder differs only by an accent, and the `*` markers never reached the files the site reads.
2. The same history shows garbled names ("Dorka JuhÃ¡sz") in the site's files from 18 to 19 Dec 2026 (#13). `resolvePlayer` retries a name that matches nothing after reading its characters as UTF-8 bytes, rather than listing each one.
3. **`crawl.js` limits player pages by matching `player.html?name=`.** With `?id=` links the limit would stop applying and the browser check would visit every player and season. The pattern now matches `id` or `name`, with a unit test.
4. The player page showed the selected season's spelling. It now shows the newest name everywhere (review focus 2).
5. Two same-named players with the same team and seasons would get identical notes (review focus 5). Those notes also show the ID.
6. `findPlayer` and `suggestNames` are removed in task 2, with the pages that use them, so each commit works. Their tests move to the new helpers.
7. `browser_check.js` skipped the "title not set" check for every `?name=` page. It now applies to every player page.
8. An unknown `?id=` with no name said "Find a player" and "No names contain that text". The page now says the link matches no player.

## Task 1: data helpers

**Files:** modify `assets/data.js`, `assets/site.js` (`TEXT_COLUMNS` gets `PlayerID`), `tests/site/data.test.js`.

**Interfaces** (all pure, exported):
- `joinSeason` keys on `PlayerID`; `joinStints` on `PlayerID` + `Team`.
- `playerIndex(seasons: [{season, rows}]) -> [{id, name, names, seasons, team}]`: `name` and `team` from the newest season, `names` every spelling, `seasons` ascending.
- `findById(rows, id) -> row | null` (replaces `findPlayer`).
- `idsByName(index, name) -> [entry]`: any spelling, ignoring case and accents.
- `suggestPlayers(index, query, limit) -> [{id, name, note}]` (replaces `suggestNames`): one per ID; `note` (team and seasons) is non-empty only when two entries share a name.
- `resolvePlayer(index, id, name) -> {id} | {choices: [entry]} | {}`.
- `playerHref(id, season) -> "player.html?id=...[&season=...]"`.
- `sortRows` breaks ties on name, then ID.
- `OLD_NAMES` (see change 1).

- [x] Failing tests for each, including: two `Sam Lee` IDs join to their own totals; `resolvePlayer` with a valid id, unknown id plus good name, shared name (two choices), one player with two spellings (one id), nothing.
- [x] Implement, test, commit.

## Task 2: pages

**Files:** modify `assets/player.js`, `assets/players.js`, `assets/team.js`, `assets/home.js`, `assets/site.css` (only if needed), `README.md`.

- [x] Every player link is built with `Data.playerHref`.
- [x] `player.js`: resolve `?id=` / `?name=`; on success replace the URL with `?id=&season=`; on several matches show a list of links to each (heading names the shared name, each entry shows team and seasons, page title and announcement say so); otherwise the not-found page with suggestions.
- [x] `crawl.js`: the player-page limit covers `?id=` links, with a test.
- [x] Old names and garbled names resolve; a test covers each row of the table above, through `legacy.js` too.
- [x] `legacy.js` still maps `visuals/player.html?name=` to `player.html?name=`; keep its tests.
- [x] README: player URL becomes `player.html?id=wilsoa01w`; say old `?name=` links still work.
- [x] `node --test tests/site/*.test.js` passes. Commit.

## Task 3: browser checks

**Files:** modify `tests/site/browser_check.js`.

- [x] Add seeds: `player.html?id=<A'ja Wilson's ID>`, `player.html?id=nobody` (title says not found), and keep the `?name=` seeds; expect the player's name on both the `id` and `name` pages.
- [x] The real data has no shared name, so for one seed page intercept the CSV requests and add a second player with an existing name; expect the chooser, and run the same axe, focus and reflow checks on it.
- [x] `node tests/site/browser_check.js` passes (needs `npm ci`). Commit.

## Verification

`check_repo_files.py` clean; 149 Python tests; `--from-raw` rebuild of 2023-2026 leaves `data/` unchanged; 95 JavaScript tests; `browser_check.js` 167 pages, 0 problems. Also opened by hand-written script in Chrome: player by ID, by name, by an old name, through the redirect, the shared-name chooser (injected data), not-found, players, team and home pages. Not tried with a screen reader or in Safari.

## Independent review

A fresh subagent reviewed the branch against R8-R11 and the URL half of R12: all met, no injection found. Its findings, all fixed:

1. `browser_check.js` still passed with `?name=` links broken, because the not-found page repeats the name. Player pages are now checked by title, rewritten address and selected season. Checked by breaking name lookup, the address rewrite and `?season=` in a scratch copy: each now fails.
2. The players-page search did not find old names. `filterRows` now does. It searches the old-name list, not spellings from other seasons (no player has two in the current data).
3. A season that failed to load was dropped, so its players looked missing. Only a 404 is skipped now; other failures show the error with "Try again". Checked by hand with 500 and 404 responses.
4. A CSV without IDs (an old cached copy) joined everyone to one row. The joins now raise an error.
5. The chooser heading could use the wrong spelling for a garbled link. `resolvePlayer` now returns the spelling that matched.
