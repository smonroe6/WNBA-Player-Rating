# Use player IDs on the site (#48)

Spec: [player-ids.md](player-ids.md). Requirements R8-R11 and the URL half of R12. Branch `feature/player-ids-site`, from the finished #47 branch.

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

- [ ] Failing tests for each, including: two `Sam Lee` IDs join to their own totals; `resolvePlayer` with a valid id, unknown id plus good name, shared name (two choices), one player with two spellings (one id), nothing.
- [ ] Implement, test, commit.

## Task 2: pages

**Files:** modify `assets/player.js`, `assets/players.js`, `assets/team.js`, `assets/home.js`, `assets/site.css` (only if needed), `README.md`.

- [ ] Every player link is built with `Data.playerHref`.
- [ ] `player.js`: resolve `?id=` / `?name=`; on success replace the URL with `?id=&season=`; on several matches show a list of links to each (heading names the shared name, each entry shows team and seasons, page title and announcement say so); otherwise the not-found page with suggestions.
- [ ] `legacy.js` still maps `visuals/player.html?name=` to `player.html?name=`; keep its tests.
- [ ] README: player URL becomes `player.html?id=wilsoa01w`; say old `?name=` links still work.
- [ ] `node --test tests/site/*.test.js` passes. Commit.

## Task 3: browser checks

**Files:** modify `tests/site/browser_check.js`.

- [ ] Add seeds: `player.html?id=<A'ja Wilson's ID>`, `player.html?id=nobody` (title says not found), and keep the `?name=` seeds; expect the player's name on both the `id` and `name` pages.
- [ ] The real data has no shared name, so for one seed page intercept the CSV requests and add a second player with an existing name; expect the chooser, and run the same axe, focus and reflow checks on it.
- [ ] `node tests/site/browser_check.js` passes (needs `npm ci`). Commit.
