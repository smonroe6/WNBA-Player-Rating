# Accessibility

> For agentic workers: use superpowers:executing-plans. Tick boxes only after the check has run.

**Goal:** Make the site usable with a keyboard, a screen reader, zoom, and high-contrast or reduced-motion settings, and keep it that way. Standard: WCAG 2.2 AA.

**Branch:** `feature/accessibility`

## Where things stand (checked 2026-12-20)

The site is already in better shape than most. I did not expect that, and it changes the plan: this is a short fix-and-lock-in job, not a rebuild.

Already there:

- A skip link, a `lang` attribute, one `h1` per page, and labeled landmarks.
- Labeled filter controls, sortable column buttons with `aria-sort`, a table caption, and a scrollable table that can take keyboard focus.
- A live region that announces sorting and search results. I tried it: sorting says "Sorted by Player, ascending. Showing 152 of 238 players." and searching "wil" says "Showing 6 of 238 players."
- A text version of the player chart, abbreviations spelled out for screen readers, `prefers-reduced-motion` and `forced-colors` styles.
- `tests/site/browser_check.js` already runs axe (WCAG 2.0, 2.1 and 2.2 AA plus best practice) on every page. All 162 pages pass today.
- No sideways scrolling at 320 px wide on the four main pages.

What I found that axe does not catch:

1. **No visible focus on the home page metric buttons** (WNBA PER, NBA PER, Win Score, Efficiency). `.seg button` uses `all:unset` (`assets/site.css:40`), which wipes the focus outline set at line 14. A keyboard user can't see where they are. This is a real WCAG 2.4.7 failure.
2. **The "#" sort button in the table header is 14 px wide** on the players and team pages. WCAG 2.2 wants at least 24 px.

What nobody has done yet: a real screen reader pass, a keyboard walkthrough of every page, a 200% zoom and text-spacing check, and a check of non-text contrast (chart lines, bar tracks). Automated tools catch roughly a third of problems, so those still matter.

## Decisions

- **D1 Screen reader testing.** I can't run VoiceOver and listen to it. I'll write a short script for you to follow on the four main pages (about 15 minutes) and you tell me what it said. Fine?
- **D2 Where to say it.** I recommend a short "Accessibility" section on the home page footer or the README, with what is done, what is known to be rough, and how to report a problem. No badge or claim of "fully compliant". OK?
- **D3 Order.** The issue form for accessibility reports and the line in `CONTRIBUTING.md` depend on the community-standards branch, which is not merged yet. I'll do those last, after it merges.

## Requirements

- **R1** Every interactive element shows a visible focus indicator with at least 3:1 contrast against what is around it, on every page. Includes the home metric buttons.
- **R2** Every click target is at least 24 by 24 CSS px, or has enough space around it. Includes the "#" header button.
- **R3** Keyboard only: every page can be used start to finish (nav, filters, sort, team and player links, season chips, "how it works"). Tab order follows the reading order and nothing traps focus.
- **R4** Page content reflows at 320 px wide and at 200% zoom with no sideways scrolling, except the data table, which scrolls inside its own region.
- **R5** With text spacing increased (line height 1.5, letter spacing 0.12em, word spacing 0.16em), nothing is cut off or overlaps.
- **R6** Non-text contrast is at least 3:1: chart line and points, bar fills, the average marker, form control borders, the active nav and chip states. (Bar tracks are left out: the fill, the marker and a printed number carry the information. Decided in phase 3.)
- **R7** Screen reader pass in VoiceOver on `index.html`, `players.html`, a player page and a team page. Headings, landmarks, table headers, sort state and the live announcements read sensibly. Problems get fixed or written down in the plan.
- **R8** `forced-colors: active` and `prefers-reduced-motion: reduce` both checked on all four pages with the browser's emulation.
- **R9** Every page has a clear page title, and the title changes with the content (season, team, player).
- **R10** Error and empty states ("No players match", unknown player, unknown team, 404) are announced to screen readers, not only shown.
- **R11** Tests keep the fixes from slipping back: `browser_check.js` tabs through each page and fails if any focused element has no visible indicator, and fails if a button or link is smaller than 24 px with no spacing.
- **R12** A short accessibility note exists (per D2) that says what is covered, what is not, and how to report a problem. It makes no claim the checks above don't back up.
- **R13** `CONTRIBUTING.md` mentions the accessibility checks, and the issue forms include an accessibility option (after the community-standards PR merges).
- **R14** All prose follows the unslop checklist. No code behavior changes beyond what R1, R2, R9 and R10 need.

## Phases

### Phase 1: Fix the two known problems and lock them in (R1, R2, R11)

- [x] Write the failing tests first: the browser check tabs through each of the four main pages and reports any focus stop with no visible indicator, and any target under 24 px.
- [x] Confirm they fail today on the metric buttons and the "#" button.
- [x] Fix `.seg button` focus (drop `all:unset` or add an explicit `:focus-visible` rule) and give the "#" header button a 24 px minimum.
- [x] Look at both with a screenshot in the browser pane.

**Done when:** `node tests/site/browser_check.js` passes with the new checks, and passed only after the fix.

**Result (2026-12-20):** Before the fix the new checks failed with 131 "click target under 24px" hits (the "#" button) and 3 "no visible keyboard focus" hits (the metric buttons). A third problem turned up: the "Show the formula" `summary` elements had only the browser's 1px default ring, so I gave them the same 3px ring as links. After the fix: 162 pages, 0 problems, 112 Python tests and 60 JS tests pass. I looked at the focused metric button in a screenshot and the ring is clearly visible. Decision D1 to D3 were approved as written.

### Phase 2: Keyboard, zoom and text spacing (R3, R4, R5)

- [x] Walk every page by keyboard. Record tab stops and anything odd in the plan.
- [x] Emulate 320 px and 200% zoom, and apply the text-spacing styles, on the four main pages.
- [x] Fix what breaks, with a test where a test makes sense.

**Done when:** each page has a "pass" or a listed fix in this plan, and the probe shows no page-level horizontal overflow.

**Result (2026-12-20):**
- Keyboard: on index, players, player, team (with and without a team) and 404, tab order follows the page order. No positive `tabindex`, no CSS reordering. Enter and Space work on the formula toggles, metric buttons and sort buttons, and Enter follows player links. Not tested here: changing the team filter with the keyboard (headless Chrome does not act on arrow keys in a closed select). That goes in the VoiceOver script in phase 4, where a person can try it.
- Zoom: 200% (640px) and 400% (320px) show no sideways page scroll and no clipped text.
- Text spacing: at 320px, the header nav pushed the page 23px past the edge on every page, and the Connecticut Sun team page was 2px too wide. Fixed by letting the nav wrap and letting the page heading blocks shrink (`assets/site.css`).
- New check in `browser_check.js`: every page, at 320px with the text-spacing styles, must not scroll sideways. It failed on the nav before the fix. Now 162 pages, 0 problems; 112 Python and 60 JS tests pass.

### Phase 3: Contrast, motion, forced colors, titles, empty states (R6, R8, R9, R10)

- [x] Measure non-text colors against their neighbors and list ratios.
- [x] Emulate `forced-colors` and `prefers-reduced-motion` and screenshot each page.
- [x] Check page titles and the unknown player, unknown team and empty-search states with the live region.
- [x] Fix failures.

**Done when:** ratios are in the plan and every one is 3:1 or better, or fixed.

**Result (2026-12-20):**
- Non-text contrast: the form field borders (Season, Team, Minimum minutes, search) were 1.19:1 and are now 3.87:1 on the page and 4.2:1 on white. Chart line and points 7.95:1, average marker 13.4:1, bar fills 3.3 to 4.8:1 against their tracks. The bar tracks themselves are faint (1.08:1 on the panel on the player page), but the fill, the average marker and a printed number carry the information, so I left them. Card, panel and chip borders are decoration, not the only way to find the control, so they are left as they were.
- Forced colors and reduced motion: both emulated on all four main pages. Text, links, chart, bars and the pressed metric button stay visible in forced colors. Under reduced motion there are no running animations and smooth scroll is off. One rough spot: in forced colors the ring that marks the current season on the player chart is small and filled, so the caption "The large ring marks 2026" is a bit off. Not fixed; listed under known gaps.
- Titles: they change with season, team and player. The unknown-team page said "Teams"; it now says "Team not found". Unknown player and 404 already had the right titles.
- Empty states: a search with no matches is announced ("Showing 0 of 238 players."), and unknown player, unknown team and 404 are full page loads, so the new title is what a screen reader hears first.
- New checks in `browser_check.js`: form field borders need 3:1, and the two error pages must say "not found" in the title. Both failed before the fixes (256 field-border hits, 1 title hit). Now 162 pages, 0 problems; 112 Python and 60 JS tests pass.

### Phase 4: Screen reader pass (R7)

- [x] Write a short VoiceOver script (what to open, what to press, what it should say). It is [docs/accessibility-testing.md](../accessibility-testing.md); every "should say" line comes from the page text I read in the browser, not from memory.
- [x] You run it and report. I fix or record each finding.

**Done when:** you have run it on all four pages and each finding is fixed or listed under known gaps. This phase needs you; it can't be ticked without your report.

**Result (2026-12-20):** you ran the script in Safari with VoiceOver against the local site on this branch and reported that everything worked fine. That was one summary for all four pages, not step-by-step notes, so I have no per-step record and no findings to fix. The team filter by keyboard (step 2.3) is covered by that summary. If a specific step felt off later, add it under known gaps.

### Phase 5: Say it and keep it (R12, R13, R14)

- [x] Add the accessibility note (per D2). README section "Accessibility", plus an "Accessibility" link in the site footer that points to it on GitHub. The link goes to the README on `main`, so it lands on the section only after this branch merges.
- [x] After the community-standards PR merges (PR 29, merged): add an "Accessibility problem" issue form and a short paragraph in `CONTRIBUTING.md`. Added `.github/ISSUE_TEMPLATE/accessibility_problem.yml`, created the `accessibility` label it applies, added two lines to `CONTRIBUTING.md`, and pointed the README note at the form. GitHub's API does not list YAML forms, so rendering was confirmed for the existing forms by looking at the issue chooser; this new form is the same kind and gets the same look after merge.
- [x] Unslop pass on the new prose (no em dashes, plain words, sentence-case heading, no emoji; `grep` on the new section prints 0).

**Done when:** the note is live, links work, and `grep -c '—'` prints 0 on the new files.

**R13 (done after the community PR merged):** see the form task above.

### Phase 6: Review and ship (R1 to R14)

- [ ] `python3 -m pytest`, `node --test tests/site/*.test.js`, `node tests/site/browser_check.js`, `python3 check_repo_files.py`.
- [ ] Self-review `git diff main...HEAD`.
- [ ] Independent review by a fresh subagent against R1 to R14.
- [ ] Push and open the PR from the template, linking this plan.

**Done when:** all checks pass locally, the review findings are fixed, and the PR's CI is green on the first run.

## Requirement coverage

R1 P1 · R2 P1 · R3 P2 · R4 P2 · R5 P2 · R6 P3 · R7 P4 · R8 P3 · R9 P3 · R10 P3 · R11 P1 · R12 P5 · R13 P5 · R14 P5, P6

## Out of scope

Rewriting the R write-up pages (`R/NBAVsWNBA.html` is generated), translating the site, and a formal third-party audit.

## Independent review (2026-12-20)

A fresh agent reviewed the branch against R1 to R14 and ran every check (all green). Its findings and what I did:

- **Focus test only checked that an outline existed, not its color (R1, R11).** Fixed. The check now fails on a transparent ring or one under 3:1 against what it sits on, runs on the 404 page too, and counts `summary` in the size check. I proved each new check can fail by breaking the CSS on purpose (transparent ring, 1.6:1 ring, clipped heading text, 10px toggle) and watching it report each one, then restored the CSS.
- **Text-spacing test only measured sideways scroll (R5).** Fixed. It now also fails on text clipped by `overflow:hidden`.
- **README overclaimed.** Rewritten to say what the checks actually do (first 80 Tab stops, 3:1 ring, 24px, not the R write-up) and that the VoiceOver pass was one pass with no step-by-step notes. The old "test with VoiceOver" line under future work now asks for NVDA and TalkBack instead.
- **Unknown player and unknown team pages did not announce (R10).** Fixed: both now announce through the live region, as well as having the right title.
- **Bar tracks at 1.08:1 versus R6.** Not a code issue. R6 now says tracks are excluded and why.
- **Footer link lands on the README of `main`.** It points at an anchor that exists only after this merges. Left as is; same time window as the merge.
- **Reflow block ran before the link-following step.** Moved to the end of the page visit.
- **Not fixed, by decision:** R3 (keyboard) and R8 (forced colors, reduced motion) are recorded here from manual runs and have no automated test. R7 rests on one summary from the owner.

**Update:** the accessibility note later moved from the README into `ACCESSIBILITY.md` (see `docs/plans/accessibility-file.md`), and the footer link now points there.
