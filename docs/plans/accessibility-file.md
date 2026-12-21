# ACCESSIBILITY.md for the Community Standards checklist

> For agentic workers: use superpowers:executing-plans. Tick boxes only after the check has run.

**Goal:** GitHub's Community Standards page lists "Accessibility" as an additional community file. Ours is a README section, which GitHub does not count. Add a real `ACCESSIBILITY.md`.

**Branch:** `feature/accessibility-file`

**Source:** GitHub's docs, "Adding an accessibility page to your repository". GitHub recognizes `ACCESSIBILITY.md` in the repo root, `.github/` or `docs/`, and suggests covering priorities, supported environments, known barriers, contributor expectations, how to report, ownership and upkeep.

## Requirements

- **R1** `ACCESSIBILITY.md` exists at the repo root and GitHub's community profile lists it.
- **R2** It covers: what we aim for, what is checked and how, supported environments, known barriers, what contributors should do, how to report a problem, who looks after it.
- **R3** Nothing in it claims more than the tests and hand checks back (same honesty as the README note). The known gaps are carried over, not dropped.
- **R4** The README keeps one short pointer to it instead of a second full copy, so there is a single place to update.
- **R5** The site footer "Accessibility" link opens the file, not the README anchor.
- **R6** `CONTRIBUTING.md` links to the file where it mentions accessibility.
- **R7** Prose follows the unslop checklist (no em dashes, plain words, sentence-case headings, no decorative emoji).
- **R8** Docs and one footer link only. No other site behavior changes; all existing checks still pass.

## Phase 1: Add the file and move the links (R1 to R8)

- [x] Write `ACCESSIBILITY.md`.
- [x] Replace the README section with a three-line pointer.
- [x] Point the footer link in `assets/site.js` at the file.
- [x] Link it from `CONTRIBUTING.md`.
- [x] Run `check_repo_files.py`, pytest, the JS tests and the browser check. (162 pages 0 problems, 112 and 60 tests pass, repo files clean.)
- [x] Self-review, independent review, PR.
- [ ] After merge: confirm the community profile lists it (`gh api repos/smonroe6/WNBA-Player-Rating/community/profile`) and that the Community Standards page no longer shows "Add" next to Accessibility (owner checks; needs a GitHub sign-in).

**Done when:** all checks pass locally and the footer link opens the file on GitHub.

## Independent review (2026-12-20)

A fresh agent checked every claim in `ACCESSIBILITY.md` against the repo and found no high or medium problems. R1 can only be confirmed after merge; R5's footer link returns 404 until the file is on `main`. Fixed three small overclaims: forced colors and reduced motion were checked with browser emulation, not real OS settings; the title check covers the unknown-player and unknown-team pages, not "all not-found pages"; and the size and focus checks were described more broadly than they run (inline links are skipped, the ring must be an outline of at least 2px, player pages are sampled).
