# Site redesign plan

Branch: `feature/site-redesign`. Mockups: [`docs/mockups/`](../mockups/index.html) (open `index.html`, `season.html`, `player.html` in a browser).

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

## Hosting constraint

Static files only: plain HTML, CSS and vanilla JS served by GitHub Pages. No build step, no paid service, no framework install.
Data stays in the committed CSVs and is fetched client-side (as today). jQuery, Bootstrap and DataTables are dropped (~300 KB less).
Fonts: loaded from Google Fonts in mockups; production self-hosts the two woff2 files (R14) so there is no third-party request.

## Requirements

- **R1** One shared stylesheet (`assets/site.css`) with design tokens; no inline colour styles.
- **R2** Shared header, nav and footer on every page (one JS include or small template), current page highlighted.
- **R3** Home page: hero with the top-10 leaderboard for the current season, switchable between WNBA PER, NBA PER, Win Score, Efficiency; shows data freshness (`last_updated.txt`).
- **R4** Leaderboard and tables apply a minimum-minutes qualifier (default 300 MP) so 3-game players stop topping the list. Needs `G`/`MP` from `data/Cleaned/<year>Data.csv`. Selectable: 300 / 100 / none.
- **R5** Home page sections: metric explainers (all four, formulas match `metrics.py`), season links, team grid, license and non-affiliation disclaimer.
- **R6** Season table page (`players.html?season=YYYY`): sortable columns, name search, team filter, minimum-minutes filter, season switcher, default sort WNBA PER desc, sticky header, horizontal scroll on mobile. Works with keyboard and screen readers (`aria-sort`, labelled controls).
- **R7** Player page (`player.html?name=...`): current-season ratings with rank, bars versus league average, rating-by-season chart (inline SVG), all-seasons table from `AllPlayersMetrics.csv`. Unknown name shows a helpful empty state with search.
- **R8** Team page (`team.html?team=ATL`): roster ranked by rating from `CurrentSeasonTeams/<TEAM>.csv`; one template replaces 17 near-identical HTML files.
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
- [ ] You approve plan and mockups (or request changes)

### Phase 1: Foundation (R1, R2, R10, R14, R15)
- [ ] `assets/site.css` tokens and base components
- [ ] `assets/site.js`: header/footer include, CSV loader/parser, last-updated helper
- [ ] Self-host fonts, favicon
- **Done when:** a blank test page renders header, footer and fonts offline (no external requests), CSV parser unit-checked on a quoted-field sample.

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

## Open questions for you

1. **Name/branding:** keep "WNBA Player Rating" as the wordmark (descriptive use), or pick a project name of your own?
2. **Logos:** I propose 3-letter team chips instead of team logos (trademark risk). OK, or keep logos?
3. **Old URLs:** keep via redirect stubs (my default), or break them for a cleaner repo?
4. **Default minimum minutes:** 300 MP (default here), or keep today's "everyone" default?
5. **Fonts:** self-host (default), or accept Google Fonts for simplicity?
6. **Minutes need `Cleaned/` data:** OK for the site to read `data/Cleaned/*.csv` too, or should I add `G`/`MP` to the Metrics CSVs (touches the pipeline, would need your OK)?
