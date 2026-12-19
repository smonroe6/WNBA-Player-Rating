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
- **Not covered here:** the temporary test page was deleted, not committed. Real pages arrive in Phases 2-4. Characters outside the Latin subset fall back to the system font.

### Phase 2: Home (R3, R4, R5, R9, R12)
- [ ] `index.html` with live leaderboard, metric switcher, explainers, seasons, teams
- [ ] Remove `index.md`, theme line in `_config.yml`
- **Done when:** loaded from a local static server, leaderboard matches `2026Metrics.csv` top 10 at 300 MP; switcher changes ranking; no console errors.

### Phase 3: Season table (R6, R4, R9, R10)
- [ ] `players.html` with sort, search, filters, season switcher
- **Done when:** all four seasons load; sort, search and filters give correct row counts against the CSVs; keyboard-only run-through works.

### Phase 4: Player and team pages (R7, R8)
- [ ] `player.html`, `team.html`, empty states
- **Done when:** A'ja Wilson shows four seasons; all 15 current teams load; a bad name/team shows the empty state.

### Phase 5: Legacy URLs, cleanup, docs (R11, R12, R17)
- [ ] Redirect stubs for old pages; delete duplicated team/season HTML and unused CSS in `visuals/styles`
- [ ] README and fix dead notebook link
- **Done when:** every old URL listed in README returns a working page or redirect.

### Phase 6: Quality pass (R13, R15, R18)
- [ ] Link checker and console-error script
- [ ] Lighthouse and 375/768/1280 screenshots
- **Done when:** targets in R13 met; script output pasted into PR.

### Phase 7: PR and review (global workflow steps 4 and 5)
- [ ] Push, `gh pr create`, self-review, independent subagent review against R1–R18, fix findings
- **Done when:** PR open, review findings resolved or surfaced. Merge only on your go-ahead.

## Coverage check

R1 P1 · R2 P1 · R3 P2 · R4 P2,P3 · R5 P2 · R6 P3 · R7 P4 · R8 P4 · R9 P2,P3 · R10 P1,P3 · R11 P5 · R12 P2,P5 · R13 P6 · R14 P1 · R15 P1,P6 · R16 (no work; verified in P6 by diff) · R17 P5 · R18 P6.
Every requirement appears in at least one phase.

## Decisions so far

1. **Wordmark:** keep "WNBA Player Rating" for now.
2. **Team marks:** 3-letter chips, no logos, for now.
3. **Fonts:** Archivo + Public Sans as mocked. Hosting recommendation: self-host (two variable woff2 files in `assets/fonts/`, roughly 100-150 KB once subset to Latin). Faster (no extra connection to Google), no third-party request, works offline, still free. Costs one folder in the repo. Google Fonts is one line of HTML but adds an external dependency. Pending your OK.
4. **Minimum minutes:** 7 x games each team has played so far (median across teams), from `data/Cleaned/*.csv`. Pipeline untouched.
5. **Old URLs / clean repo:** delete the 17 team pages, 4 season pages, nav pages and `visuals/styles`; add one `404.html` that maps old paths to the new pages (GitHub Pages serves it for any missing URL), so old links still land somewhere useful without leaving stub files behind. README gets a short "repo map". Decided: clean repo.
6. **Palette: decided, B (Charlotte Sting 1997-2003).** Deep teal main, purple on team chips, lavender highlight (tokens in `docs/mockups/mock.css`, theme `sting97`). History: teal and purple 1997-2003; orange and blue 2004-06 under the Bobcats. Colors only, no logos; hex values are my reading of the logos, not official. Court teal and the 2004-06 palette stay in the mockups for reference only. Phase 1 must re-check focus-ring and small-text contrast with the lavender highlight (R13).
