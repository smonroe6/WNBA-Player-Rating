# Faster browser checks

`tests/site/browser_check.js` visits 162 pages one at a time. It takes 4 to 5 minutes, both on a Mac and in CI.

## Measured (2026-12-21, 10-core Mac, throwaway copy of the script)

| Where the time goes (one at a time, 267 s total) | Seconds |
|---|---|
| Loading pages (`networkidle0` waits for 500 ms of quiet) | 160 |
| Fixed 300 ms pause on every page | 49 |
| axe accessibility scan | 29 |
| Tabbing through 80 focus stops | 20 |
| Everything else | 9 |

In CI the browser step is 5 min 12 s of a 5 min 18 s job. Nothing else in CI takes more than 20 s.

| Browsers at once (Mac) | Total |
|---|---|
| 1 | 267 s |
| 2 | 136 s |
| 4 | 70 s |
| 6 | 51 s |
| 8 | 41 s |

A naive 8-browser version checked 169 pages instead of 162: the order pages finish in changed which player links got followed. A version that reads links in queue order checked the same 162 pages in the same order as today.

## Approaches

1. **Several browsers inside the one script (chosen, pending approval).** Speeds up both local and CI runs, no new dependencies, same checks.
2. **Split CI into several jobs.** Only helps CI. The script finds pages by crawling, so the jobs would need a shared page list first.
3. **Shorten the waits.** Could save much of the 209 s spent loading and pausing, but changes what "page is ready" means and risks flaky failures. Left for later.

## Requirements

- **R1** Pages are checked by several workers at once. The default is 4, or the number of CPU cores if that is lower.
- **R2** `--workers N` sets the number. `--workers 1` behaves like today.
- **R3** A missing, zero, negative or non-numeric value for `--workers` prints a clear message and exits 2.
- **R4** The same pages are checked, reported in the same order, whatever the number of workers. This includes the 25-link limit on player pages.
- **R5** Each worker has its own browser, so keyboard focus checks can't interfere with each other.
- **R6** Every check, the report format and exit codes (0 pass, 1 problems, 2 crash) stay as they are.
- **R7** If any page visit throws, the run stops, closes every browser and exits 2. It never hangs or passes.
- **R8** `CHECK_PAGES` still checks only the listed pages.
- **R9** A real problem on a page is reported the same way with 1 worker and with 4.
- **R10** Five runs in a row pass on an unchanged site (no flakiness).
- **R11** The CI browser job finishes in under 3 minutes; a local run takes under 90 seconds on this Mac.
- **R13** (added after QA) Ctrl-C, a signal or a crash leaves no Chrome running.
- **R12** CONTRIBUTING.md mentions the option and how long a run takes.

## Phases

### Phase 1: the page queue (R4, R7, R8)

- [x] Failing tests first in `tests/site/crawl.test.js`, using fake visits that finish out of order. No Chrome needed, so CI's JavaScript job runs them.
- [x] Move the queue and link-following rules into `tests/site/crawl.js`.

**Done when:** `node --test tests/site/*.test.js` passes, and the new tests failed before the code existed.

**Result:** all 10 new tests failed against an empty stub, then passed. 70 JavaScript tests pass.

### Phase 2: parallel browsers (R1, R2, R3, R5, R6, R9)

- [x] `browser_check.js` starts one browser per worker and uses the queue.
- [x] Parse and validate `--workers`.
- [x] Compare the output with 1 and with 4 workers, on a clean site and with faults planted in a temporary copy (console error, missing favicon, invisible focus ring, sideways scroll).

**Done when:** the outputs match line for line in both cases.

**Result:**
- Clean site: 1 and 4 workers both match the old script's output line for line (162 pages, 0 problems). 268 s with 1, 70 s with 4.
- Planted faults in a copy (console error, sideways scroll, missing focus ring): 85 problems, identical with 1 and 4 workers. A planted missing favicon was not a fault, because `assets/site.js` adds one.
- A page that hangs gives exit 2 with no Chrome left running. `--workers 0` and a wrong Chrome path also exit 2.

### Phase 3: timing, stability and docs (R10, R11, R12)

- [x] Run five times in a row locally and record the times.
- [x] Update CONTRIBUTING.md.

**Done when:** five passes, each under 90 s.

**Result:** five passes at 69.4, 69.5, 70.3, 69.6 and 70.7 s.

### Phase 4: QA, review and pull request (R1 to R13)

- [x] A subagent QA tests the script (bad arguments, broken Chrome path, planted faults, interrupted runs, repeat runs).
- [x] Self-review of the diff.
- [x] Independent review by a fresh subagent; fix valid findings.
- [ ] Open an issue for this work (CONTRIBUTING asks for one) and a pull request that closes it. No README line, since it is not a site feature.
- [ ] Record the CI time on the pull request (R11).

**QA result (2026-12-21):** the queue, checks and output held up. QA found that Ctrl-C or a crash with several browsers left headless Chrome running (reproduced: up to 21 processes; the old script left none). Fixed in `tests/site/browsers.js` with tests; the same repro now leaves none. Also fixed from QA: `--workers` is limited to 64 and the message says to use a space.

Left as they are, because the old script behaves the same: unknown options are ignored, odd `CHECK_PAGES` entries are not trimmed, and `kill -9` leaves Chrome running. Also seen: the order of two error lines within one page can vary between runs.

**Review result (2026-12-21):** R1 to R12 met (CI timing still to come), R13 partly met: a second Ctrl-C during startup left Chrome running, SIGTERM and SIGHUP still used Puppeteer's handling, and exited browsers were signalled again. All three fixed with tests. Checked with real Chrome: SIGINT, SIGTERM and SIGHUP at five points in a run, once and twice, 4 and 8 workers, left no Chrome or temporary profiles. Output still matches the old script line for line, 71 s.

**Done when:** all checks on the pull request pass and the browser job took under 3 minutes. Merging waits for your go-ahead.

## Known limits

- CI timing is a prediction until the first run: the runner has fewer cores than this Mac. If it misses 3 minutes, the next step is approach 2 or 3, and I will ask first.
- This Mac has Node 20.16; `package.json` asks for 22.12 or newer. The script runs anyway. CI uses Node 22.
