# Site redesign plan

Branch: `feature/site-redesign`. Mockups: [`docs/mockups/`](../mockups/index.html) (open `index.html`, `season.html`, `player.html`, `team.html` in a browser). Revision 2 added the team page, the nav and team-name changes, the new minutes rule, and a palette picker (bottom-right) with four palettes to compare. The final palette is still open.

## Why

The live site is the Jekyll "Modernist" theme with emoji headings, plus ~25 hand-written
pages that each repeat Bootstrap + jQuery + DataTables and a mix of blue (`#005bbb`) and
orange (`#ff5910`) inline styles. Navigation is a chain of link-list pages
(`MetricsNav` → `LeagueNav` → `2026Metrics`). It reads as a student project.

Goal: a professional, inviting stats site in the spirit of ESPN and Basketball-Reference
(data first, fast, scannable) without copying anyone's brand. It must stay free to host on GitHub Pages.

## Design direction (original, not derived from ESPN or WNBA branding)

- **Concept:** the leaderboard *is* the front page. The home hero is a live top-10 you can switch between the four metrics.
- **Palette:** Ink `#0e1a2b`, Chalk `#f4f6f9`, Surface `#ffffff`, Court teal `#0b7a75`, Amber `#f2a531` (used only for "the leader" and focus rings), Line `#dde2e9`. No red, no WNBA orange, no team-logo dependence.
- **Type:** Archivo (variable width; condensed heavy for headings and big numerals) + Public Sans for body. Tabular numerals everywhere in tables.
- **Principles:** one memorable element (the ranked bar board); everything else quiet. Numbers right-aligned, the main rating column emphasised. Left-aligned text. Visible keyboard focus, `prefers-reduced-motion` respected, AA contrast, responsive to 375px.
- **Wordmark:** original seam-line ball mark in SVG. Team chips use 3-letter codes, not logos, to avoid trademark use (the existing `visuals/Logos/*.png` are team marks).

## Minimum-minutes rule (R4)

Your rule: minimum = 7 × average games played across the league. The wording has two readings, tested on the 2026 data:

| Reading of "games played" | 2026 threshold | Qualified players |
|---|---|---|
| Average over *players* (28.5 games, dragged down by bench and short-contract players) | 200 minutes | 166 |
| **Team games played so far (median of the 15 teams, 44)** | **308 minutes** | **152** |

Recommendation: use team games played (median across teams, so one postponed game doesn't matter). It equals 7 × the full schedule at season end (about the 300 you called reasonable) and, early in the season, it grows week by week with no big-sample distortion. Same top five either way. The mockups show the 308 version. Easy to switch if you prefer the player-average reading.
Edge cases: before any games are played the threshold is 0 (everyone shown); the page always shows the live number.

## Hosting constraint

Static files only: plain HTML, CSS and vanilla JS served by GitHub Pages. No build step, no paid service, no framework install.
Data stays in the committed CSVs and is fetched client-side (as today). jQuery, Bootstrap and DataTables are dropped (~300 KB less).
Fonts: loaded from Google Fonts in mockups; production self-hosts the two woff2 files (R14) so there is no third-party request.

## Requirements

- **R1** One shared stylesheet (`assets/site.css`) with design tokens; no inline colour styles.
- **R2** Shared header, nav and footer on every page (one JS include or small template), current page highlighted. Nav order: Teams, Players, Methodology. GitHub, data and license links live in the footer only.
- **R3** Home page: hero with the top-10 leaderboard for the current season, switchable between WNBA PER, NBA PER, Win Score, Efficiency; shows data freshness (`last_updated.txt`).
- **R4** Leaderboard and tables apply a minimum-minutes qualifier that scales with the season: **7 minutes × games played so far** (decided by you; see "Minimum-minutes rule" below). Needs `G`/`MP` from `data/Cleaned/<year>Data.csv`. Selectable: qualified / half / everyone. The page states the current threshold and how it is computed.
- **R5** Team grid shows each team as bold location plus smaller nickname for all 15 teams (e.g. Chicago / Sky, New York / Liberty, Golden State / Valkyries). Home page sections: metric explainers (all four, formulas match `metrics.py`), season links, team grid, license and non-affiliation disclaimer.
- **R6** Season table page (`players.html?season=YYYY`): sortable columns, name search, team filter, minimum-minutes filter, season switcher, default sort WNBA PER desc, sticky header, horizontal scroll on mobile. Works with keyboard and screen readers (`aria-sort`, labelled controls).
- **R7** Player page (`player.html?name=...`): the team name and team code are links to that team's page; current-season ratings with rank, bars versus league average, rating-by-season chart (inline SVG), all-seasons table from `AllPlayersMetrics.csv`. Unknown name shows a helpful empty state with search.
- **R8** Team page (`team.html?team=ATL`), reachable from the Teams nav, home team grid and player pages; team switcher chips; roster ranked by rating from `CurrentSeasonTeams/<TEAM>.csv`; one template replaces 17 near-identical HTML files.
- **R9** Last-updated badge on data pages (kept from today, restyled; no emoji).
- **R10** Robust CSV parsing (quoted fields, BOM) instead of `split(",")`; clear error message if a fetch fails.
- **R11** Existing URLs keep working: old `visuals/League/*.html`, `visuals/CurrentSeason/*.html`, `visuals/MetricsNav.html`, `visuals/player.html`, and `R/NBAVsWNBA.html` links redirect or still resolve (README and external links).
- **R12** Replace `index.md` + Jekyll theme with static `index.html`; keep Pages deploying from `main` (no workflow change). Fix dead link to the non-existent `notebooks/Metrics.ipynb`.
- **R13** Responsive 375 / 768 / 1280; Lighthouse accessibility ≥ 95, performance ≥ 90 on the home page; visible focus; reduced-motion respected.
- **R14** Self-hosted fonts (Archivo variable, Public Sans) with `font-display: swap`.
- **R15** Page titles, meta description, Open Graph tags, favicon (SVG seam mark).
- **R16** No change to the data pipeline, `metrics.py`, tests or `update_wnba.sh`. `update_wnba.sh` only commits from `main`, so refreshed data on this branch is not published until merge (note, not a task).
- **R17** README links updated; docs describe the new structure.
- **R18** Verification: automated check that every internal link resolves and every page loads with zero console errors (script run locally and in the PR description); manual pass on mobile and desktop.

### Readability and accessibility requirements (added after Phase 1 review; target WCAG 2.2 AA)

- **R19 Readable text:** body 16px minimum, nothing under 14px; prose lines at most about 75 characters with line-height 1.5 or more; sizes in `rem` so browser font scaling works; no condensed display face below 20px; content reflows at 320px wide and 400% zoom (only data tables scroll sideways, inside their own container).
- **R20 Keyboard:** everything works by keyboard in a logical order; visible focus on every control (at least 3:1 against its background and never clipped); skip-to-content link; no keyboard traps; sortable columns are real `<button>`s inside `<th>`; scrollable table regions are focusable (`tabindex="0"`, labelled).
- **R21 Screen readers:** landmarks (header, nav, main, footer), one `h1` per page and an unbroken heading order; every control has a visible label; tables have a `caption`, `scope` and `aria-sort`; changes without a page load (metric switch, filters, sorting) are announced through the shared live region with counts ("Showing 152 of 238 players"); team chips have full names for screen readers; every chart has a text equivalent (data table or list); decorative bars and icons are hidden from assistive tech; abbreviations (G, MPG, PER) are expanded with `<abbr title>` on first use.
- **R22 Color and contrast:** text 4.5:1, large text and UI parts 3:1; no information by color alone (rank, sort direction and "leader" always have text or a shape too); works in Windows forced-colors mode.
- **R23 Motion:** `prefers-reduced-motion` respected (the one bar-grow animation and smooth scrolling are disabled); nothing moves on its own.
- **R24 Targets:** buttons, links in navigation, inputs and chips are at least 44px tall (WCAG minimum is 24px).
- **R25 Plain language:** explanatory copy aimed at about 9th-grade reading level; each metric explained in a sentence before its formula; no jargon without a definition; errors say what happened and what to do.
- **R26 When things fail:** a `noscript` message on data pages; a failed data load shows a visible, announced error with a retry link, never a blank page.

## Phases

Each phase ends with its "done when" check, a commit of code and this plan together, then the next phase.

### Phase 0: Approval (this phase)
- [x] Review live site and repo
- [x] Branch `feature/site-redesign`
- [x] Plan and three mockups
- [x] Design decisions made (palette, fonts, repo cleanup, minutes rule)
- [ ] You give the final go-ahead to start Phase 1

### Phase 1: Foundation (R1, R2, R10, R14, R15)
- [x] `assets/site.css` tokens and base components (Sting 1997-2003 palette)
- [x] `assets/site.js`: header/footer include, CSV loader/parser, last-updated helper
- [x] Self-host fonts (`assets/fonts/`, 117 KB, Latin subset), favicon (`assets/favicon.svg`)
- **Done when:** a blank test page renders header, footer and fonts offline (no external requests), CSV parser unit-checked on a quoted-field sample.
- **Verified:** served locally, a test page loaded with every request going to localhost only (CSS, JS, two woff2 files, CSVs); both fonts reported loaded; header, footer, nav highlight and the "Updated ... CT" label rendered; a missing CSV produced a clear error message. `node --test tests/site/` passes 7/7 (quoted commas, doubled quotes, newlines in fields, BOM, CRLF, short rows, empty input, real 2026 file with 238 rows, Central-time formatting). Contrast checked: all text pairs meet AA 4.5:1 after lightening the muted-on-dark text; bars meet 3:1; focus ring is dark teal on light surfaces and lavender on dark ones.
- **Accessibility review of Phase 1 (done, committed in the follow-up):** found and fixed (1) mobile nav hid every link except the current one, so phone users could not navigate; (2) rank numerals at 1.85:1 and stat labels at 4.22:1 contrast, caused by leftover hard-coded greys; now all use one token at 6.7:1; (3) text as small as 12px; floor is now 14px; (4) controls shorter than 44px; (5) smooth scrolling ignored reduced-motion; (6) clickable table headers had no keyboard path (styles for real header buttons added); (7) links in tables were color-only; now underlined; (8) bars vanished in forced-colors mode; (9) added a screen reader live region (`Site.announce`). Parser tests unchanged and passing.
- **Not covered here:** the temporary test page was deleted, not committed. Real pages arrive in Phases 2-4. Characters outside the Latin subset fall back to the system font.

### Phase 2: Home (R3, R4, R5, R9, R12, plus R19-R26 for this page)
- [x] `index.html` with live leaderboard, metric switcher, explainers (formula behind "Show the formula"), glossary, seasons, teams
- [x] `assets/data.js` (team list, season loading, minutes qualifier) with unit tests; `assets/home.js`
- [x] Remove `index.md`; Jekyll theme removed from `_config.yml`, internal folders excluded from the published site
- **Done when:** loaded from a local static server, leaderboard matches `2026Metrics.csv` top 10 above the minutes minimum; switcher changes ranking and announces the change; no console errors; keyboard-only run-through works (skip link, nav, metric buttons, links); readable at 320px and 200% zoom; qualifier logic unit-tested.
- **Verified:** `node --test tests/site/` 17/17 pass (adds: median, team games ignore TOT rows, 7 min x games, early-season and zero-games cases, 2026 data = 308 minutes / 152 qualified / Wilson first / Kalani Brown excluded, every player joins to totals, team codes known, position names). Python tests 8/8. In the browser: top 10 shown for WNBA PER matches the data; switching to Efficiency re-ranked (Wilson, Shepard, Stewart), updated the heading and `aria-pressed`, and announced "Top 10 by Efficiency. A'ja Wilson leads with 28.5." in the live region; footnote reads "Minimum 308 minutes: 7 for each of the 44 games teams have played" plus the updated time; 4 season links, 15 team links; one h1, ordered headings, header/nav/main/footer landmarks; no text under 14px; no positive tabindex; Tab goes skip link, brand, 3 nav links, hero buttons, metric buttons, players; the skip link moves focus into main; page does not scroll sideways at 320px.
- **Defects found and fixed during verification:** horizontal overflow at 320px (metric buttons would not wrap), link targets 17-22px tall in the leaderboard and footer (now 25px or more), missing space between footnote sentences for screen readers, skip link did not move focus.
- **Not covered yet:** links to `players.html`, `team.html`, `player.html` lead nowhere until Phases 3-4. Forced-colors, reduced-motion and 400% zoom are covered by CSS but only emulated in Phase 6. No screen reader (VoiceOver) pass yet; Phase 6.

### Phase 3: Season table (R6, R4, R9, R10, plus R19-R26 for this page)
- [x] `players.html` + `assets/players.js`: sort, search, team filter, minutes filter, season switcher; filters and sort kept in the URL so views can be shared
- [x] Sort, filter, per-game and search logic in `assets/data.js` (shared with the team page) with unit tests
- **Done when:** all four seasons load; sort, search and filters give correct row counts against the CSVs; sort headers are buttons with `aria-sort`; result counts are announced; the table scroll region is focusable and labelled; keyboard-only run-through works; a 320px phone width stays usable.
- **Verified:** `node --test tests/site/` 24/24 pass (adds per-game math, accent-insensitive search, combined filters, sort order and ties, zero-minute players last, all four seasons join and give a sensible minimum). Python 8/8. In the browser, row counts for each season match an independent Node calculation: 2023 113 qualified / 126 relaxed, 2024 114 / 130, 2025 130 / 147, 2026 152 / 173, 238 for everyone; the qualified minimum is 280, 280, 308, 308. Default view is WNBA PER descending with A'ja Wilson first. Team filter LVA gave 8, matching the earlier team figure; searching "wilson" gave 1 row; a no-match search showed a message with a "Reset filters" button that restored 152 rows. Sorting by Player toggled ascending/descending and `aria-sort` followed; MPG sorted high to low across all rows. The live region announced each change ("Sorted by Player, ascending. Showing 152 of 238 players."; "Filters reset. Showing 152 of 238 players."). Invalid URL values (season 1999, team XXX, sort bogus, min zzz) fell back to safe defaults. Keyboard: Tab goes from the search box to the table region (focusable, labelled, visible focus ring), then through 12 header buttons, then the first player link, all with visible focus. At 320px the page itself does not scroll sideways, controls are at least 24px tall, the table scrolls inside its own region, and the Player column stays pinned while scrolling sideways (the row-number column is hidden on phones to save room).
- **Defects found and fixed during verification:** sort announcements read "wnba per" in lowercase (now "WNBA PER"); the four filters took most of a phone screen (season and team now share a row); the pinned columns used too much of a phone width; ghost button borders on the teal background were low contrast.
- **Not covered yet:** `player.html` and `team.html` links (Phase 4). The "last updated" time is shown on the home page only; this page says "Current season" or "Final season ratings" instead (R9 is met by the home page label; I can add the time here if you want it). Screen reader (VoiceOver) spot check, forced-colors and 400% zoom are Phase 6.

### Phase 4: Player and team pages (R7, R8)
- [x] `player.html`, `team.html`, empty states
- **Verified (Phase 4):** A'ja Wilson shows four seasons (WNBA PER 35.0, 38.6, 35.9, 37.2; rank 1 of 152 in 2026) in the chart, its text description and the table. All 15 teams load a roster for 2026 (9 to 17 players); Portland and Toronto have no 2023-2025 data, so those seasons show "have no players in the data". Bad team code, `TOT`, no code, and bad season values all fall back safely (picker or latest season). Unknown player name shows suggestions plus a search form (`wils` suggests both Wilsons). Players under the minimum minutes are listed after qualified players on team pages (a 3-game player with a 48.0 WNBA PER no longer tops the roster; found and fixed during verification). No sideways page scroll and no text under 14px at 320px on player, team, picker and empty states (found and fixed: visually hidden header text widened the page, and `<button class="btn">` was 13px). 30 JS tests pass (6 new), 8 Python tests pass.
- **Decisions:** both pages read the same joined season files as the players table (`data/Metrics/<year>Metrics.csv` + `data/Cleaned/<year>Data.csv`) instead of `AllPlayersMetrics.csv` and `CurrentSeasonTeams/<TEAM>.csv`. Same numbers, but it adds team, games and minutes, ranks against the league, and gives team pages a season switcher. The all-seasons table and chart therefore cover 2023 onward as in the data. Not covered yet: VoiceOver, forced-colors and 400% zoom (Phase 6).
- **Done when:** A'ja Wilson shows four seasons; all 15 current teams load; a bad name/team shows the empty state; the season chart has a text equivalent table and does not rely on color; team and player links have clear names for screen readers (R19-R26 for these pages).

### Phase 5: Legacy URLs, cleanup, docs (R11, R12, R17)
- [x] Single `404.html` maps old addresses (`assets/legacy.js`); deleted all of `visuals/` (17 team pages, 4 season pages, 3 nav pages, player page, 15 stylesheets, 16 logo PNGs)
- [x] README: new links, repo map, how to run the site and JS tests. The dead notebook link was already removed with `index.md` in Phase 2.
- **Verified (Phase 5):** served the site under `/WNBA-Player-Rating/` with a server that returns `404.html` for missing paths (as Pages does). Season pages, all team pages including PDX to POR, TOT, player page with an apostrophe name, both nav pages and the old MetricsNav land on the right new page; an unknown path shows the "Page not found" page with links. 5 new JS tests (35 total), 8 Python tests pass. `R/NBAVsWNBA.html` is untouched and still present.
- **Decisions:** the logo PNGs were deleted along with `visuals/` because the new site uses 3-letter chips and they are team trademarks. Not verified: the real GitHub Pages 404 behavior, which can only be checked after merge (the local server imitates it).
- **Done when:** every old URL listed in README returns a working page or redirect.

### Phase 6: Quality pass (R13, R15, R18)
- [x] Link checker and console-error script (`tests/site/browser_check.js`)
- [x] Lighthouse and 375/768/1280 screenshots
- [x] (partly, see below) Accessibility audit of every page: keyboard-only pass, 320px and 400% zoom, forced-colors and reduced-motion emulation, screen reader spot check (VoiceOver), automated scan with axe-core (needs a one-time package download; I will ask first)
- **Done when:** targets in R13 met; R19-R26 each checked per page with results recorded in this file; script output pasted into PR.
- **Results (Phase 6).** Tools (Lighthouse, axe-core, puppeteer-core) were installed in a temp folder outside the repo with your approval; nothing was added to the project. puppeteer-core was not in the list I asked about; it only drives your installed Chrome so axe can run.
  - `tests/site/browser_check.js` (run: `NODE_PATH=<node_modules> node tests/site/browser_check.js`) crawled 155 pages (all 15 teams x seasons, filters, 25 player pages, empty states, 404). Result: 0 problems: no console errors, no failed requests, every internal link resolves, one h1, lang, title, description, Open Graph and favicon on every page, and **axe-core 0 violations** for WCAG 2.0/2.1/2.2 A and AA plus best practices. `R/NBAVsWNBA.html` (generated by R, not part of this work) fails axe and lacks metadata; it is skipped and reported, not fixed (out of scope).
  - Lighthouse (mobile / desktop): home performance 100 / 100, accessibility 100 / 100, best practices 100, SEO 100. Players 99 / 98, player 91 / 100, team 99 / 100; accessibility 100 on all. Targets in R13 (a11y >= 95, performance >= 90 on home) met. First run showed layout shift of 0.5 to 0.75 on players and player pages (footer and header jumping as data arrived); fixed by reserving space. Remaining worst case: player page on mobile, CLS 0.15.
  - At 320, 375, 768 and 1280 px: no sideways page scroll on any page, no text under 14px. Found and fixed: filters overflowed at 320px (a stray `min-width`), metric switch buttons were 40px and the logo link 26px tall (now 44px).
  - Reduced-motion emulation: the bar-grow animation is off and smooth scroll is off. Forced-colors emulation: found and fixed invisible league bars, chart labels in dark teal on black, and an off-palette lavender bar; checked again by screenshot.
  - R16: `git diff main` on `pipeline.py`, `metrics.py`, `update_wnba.sh`, `data/` and the Python tests is empty.
  - **Not done:** a VoiceOver listening test (I cannot operate a screen reader; this still needs a human pass) and an actual 400% browser zoom (320px wide viewport is the equivalent reflow test and passes). Cross-browser (Safari, Firefox) not tested; only Chrome.


### Phase 7: PR and review (global workflow steps 4 and 5)
- [ ] Push, `gh pr create`, self-review, independent subagent review against R1–R18, fix findings
- **Done when:** PR open, review findings resolved or surfaced. Merge only on your go-ahead.
- **Pushed** `feature/site-redesign` to origin. `gh` is not installed, so the PR is opened from the compare URL: https://github.com/smonroe6/WNBA-Player-Rating/compare/main...feature/site-redesign?expand=1
- **Self-review:** every `innerHTML` that takes URL or data text is escaped or built from validated values; the 404 redirect only builds fixed relative paths; no issues found.
- **Independent review** (fresh subagent, given only the branch and this plan). No high findings; no XSS or open redirect. Fixed in this branch:
  - Decimal season (`season=2025.5`) gave an error page: now `Data.cleanSeason` (whole years only) on all three pages.
  - A network or 5xx error loading the current season silently showed last season as current: now falls back only on a 404.
  - `sort=__proto__` / `constructor` were treated as columns: now own-key check.
  - Footer inline colour and SVG hex moved to CSS (R1); Methodology link highlights when its section is open (R2); "Data updated ..." time now in the footer of every page (R9); completed seasons no longer say "have played" (R25); old addresses work without `.html` (R11).
  - New tests: season and key checks, extension-less legacy URLs (38 JS tests); odd-parameter URLs added to `browser_check.js` (159 pages, 0 problems, axe 0 violations).
- **Update (issue #6):** decision (a) below is resolved. Team pages now read per-team rows (`{year}TeamData.csv`, `{year}TeamMetrics.csv`), so a traded player appears on every team they played for, marked "partial season", judged on minutes with that team; league rankings and the player table still use the single TOT row.
- **Open, by decision:** (a) ~~traded players cannot appear on a team roster~~ resolved by issue #6: traded players now appear on every team they played for, marked as a partial season (see `docs/plans/traded-players-on-rosters.md`). (b) No DOM-level unit tests for the page scripts; `browser_check.js` is the DOM check and is not part of `node --test` or CI because it needs packages outside the repo. (c) Player page mobile layout shift 0.15 (home page meets R13). (d) Reviewer could not re-verify Lighthouse, contrast, target size or forced colors; those are recorded in Phase 6 above.


## Coverage check

R1 P1 · R2 P1 · R3 P2 · R4 P2,P3 · R5 P2 · R6 P3 · R7 P4 · R8 P4 · R9 P2,P3 · R10 P1,P3 · R11 P5 · R12 P2,P5 · R13 P6 · R14 P1 · R15 P1,P6 · R16 (no work; verified in P6 by diff) · R17 P5 · R18 P6 · R19-R26 built in P2-P4 and audited in P6 (R19, R20, R22, R23, R24 partly built in P1).
Every requirement appears in at least one phase.

## Decisions so far

1. **Wordmark:** keep "WNBA Player Rating" for now.
2. **Team marks:** 3-letter chips, no logos, for now.
3. **Fonts:** Archivo + Public Sans as mocked. Hosting recommendation: self-host (two variable woff2 files in `assets/fonts/`, roughly 100-150 KB once subset to Latin). Faster (no extra connection to Google), no third-party request, works offline, still free. Costs one folder in the repo. Google Fonts is one line of HTML but adds an external dependency. Pending your OK.
4. **Minimum minutes:** 7 x games each team has played so far (median across teams), from `data/Cleaned/*.csv`. Pipeline untouched.
5. **Old URLs / clean repo:** delete the 17 team pages, 4 season pages, nav pages and `visuals/styles`; add one `404.html` that maps old paths to the new pages (GitHub Pages serves it for any missing URL), so old links still land somewhere useful without leaving stub files behind. README gets a short "repo map". Decided: clean repo.
6. **Palette: decided, B (Charlotte Sting 1997-2003).** Deep teal main, purple on team chips, lavender highlight (tokens in `docs/mockups/mock.css`, theme `sting97`). History: teal and purple 1997-2003; orange and blue 2004-06 under the Bobcats. Colors only, no logos; hex values are my reading of the logos, not official. Court teal and the 2004-06 palette stay in the mockups for reference only. Phase 1 must re-check focus-ring and small-text contrast with the lavender highlight (R13).
