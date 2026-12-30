# Name load errors in the page title (issue #57)

## Problem

When a page cannot load its data it shows an error, but the browser tab keeps the normal title (WCAG 2.4.2).

## Design

Each error handler sets `document.title` to what the page says failed, then ` | WNBA Player Rating`.

| Page and failure | Title before the suffix |
|---|---|
| `player.html` | `Player data could not be loaded` |
| `team.html` | `Team data could not be loaded` |
| `players.html`, at start | `Player data could not be loaded` |
| `players.html`, one season | `<year> ratings could not be loaded` |
| `index.html` | `Leaders could not be loaded` |

`player.html` and `team.html` retry by reloading, so their titles recover on their own. The players page puts its original title back when a season starts loading, and sets the season's title on each successful render. The home page retries in place and never set a title, so `load()` in `assets/home.js` puts the original one back.

## Requirements

- **R1** The player page's load-error state is named in the title.
- **R2** The team page's load-error state is named in the title.
- **R3** The players page's start-up load error is named in the title.
- **R4** A failed season load on the players page is named in the title.
- **R5** The home page's load-error state is named in the title.
- **R6** A successful "Try again" on the home or players page restores the normal title. The failure title is also gone while loading again (from review).
- **R7** `browser_check.js` checks R1-R6.
- **R8** The player page's exemption from the title rule in `browser_check.js` is removed.
- **R9** `ACCESSIBILITY.md` lists the new check.
- **R10** (found while building) The home page's "Try again" button meets contrast. It was white text on the browser's default grey button, which the new check's axe scan reported.

## Phase 1: checks, then titles

Covers R1-R10. Files: `tests/site/browser_check.js`, `assets/{player,players,team,home}.js`, `assets/site.css`, `ACCESSIBILITY.md`.

- [x] `browser_check.js`: add failing pages for the home page, the team page and one players season; require "could not be loaded" in every failing page's title; remove the exemption; click "Try again" on the home and players pages and check the title recovers.
- [x] Run it and see the new title checks fail.
- [x] Set the titles in the four scripts.
- [x] Update `ACCESSIBILITY.md`.

**Done when:** `node --test tests/site/*.test.js` passes and `node tests/site/browser_check.js` reports 0 problems.
