# 🏀 WNBA Player Rating System

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

This project creates a custom WNBA player evaluation system inspired by ESPN's NBA Player Efficiency Rating (PER). It calculates and compares four performance metrics — **Efficiency**, **Win Score**, a NBA **PER rating**, and a custom weighted **WNBA PER** — using publicly available WNBA season totals.

---

## 📌 Project Purpose

- Evaluate WNBA player performance using multiple rating formulas
- Normalize for playing time and team changes
- Provide a transparent, reproducible workflow for analysis

---

## 🚀 Live Website

Explore the interactive site here:  
👉 [https://smonroe6.github.io/WNBA-Player-Rating/](https://smonroe6.github.io/WNBA-Player-Rating/)

Pages: [Teams](https://smonroe6.github.io/WNBA-Player-Rating/team.html) ·
[Players](https://smonroe6.github.io/WNBA-Player-Rating/players.html) ·
[How the ratings work](https://smonroe6.github.io/WNBA-Player-Rating/index.html#method).
Season tables use the format `players.html?season=2025`, team pages `team.html?team=LVA`,
and player pages `player.html?name=A'ja Wilson`.

Links from the earlier version of the site (`visuals/League/2024Metrics.html`,
`visuals/CurrentSeason/LVA.html`, `visuals/player.html?name=...`) still work: `404.html`
sends them to the matching new page.

---

## 📂 Project Structure

```
📁 data/
 ├── Raw/        → Unmodified data scraped from Basketball-Reference
 ├── Cleaned/    → One row per player ("TOT" row when traded), plus {year}TeamData.csv with one row
                   per player per team (traded players split by team)
 └── Metrics/    → Final metrics by player and year (2023–present), {year}TeamMetrics.csv for the
                   per-team rows, AllPlayersMetrics.csv, and per-team files for the current season.
                   Every ratings file has G (games) and MP (minutes) next to the ratings

metrics.py       → The four metric formulas (single source of truth)
pipeline.py      → Runs the steps below in order (the command you run); holds no rules itself
fetch.py         → Download a season's page from Basketball-Reference (the only network code)
clean.py         → Raw scrape → one row per player, and one row per player per team
seasons.py       → Which season is "current" (the calendar rules)
write.py         → Every file written under data/, the current-season team files, and the combined file
tests/           → Python tests for the formulas and cleaning; tests/site/ has JavaScript tests
requirements.txt

index.html       → Home: leaderboard and how the ratings work
players.html     → Player table with season, team and minutes filters
player.html      → One player, season by season
team.html        → One team's roster
404.html         → Page not found, and redirects for old addresses
assets/          → site.css, the page scripts, self-hosted fonts, favicon
R/               → The write-up of how the WNBA PER weights were fit
docs/            → Design plan and mockups (not published on the site)
```

The site is plain HTML, CSS and JavaScript with no build step; it reads the CSV files in `data/`
in the browser. To run it, test it, or see how traded players are counted, see [How to Run](#-how-to-run)
and [How the data files are written](#how-the-data-files-are-written).

## 📈 Metrics Explained

Formulas live in [`metrics.py`](metrics.py). All metrics are computed per game (or per minute for PER), and adjusted to remove duplicate entries for multi-team players.

### 🔹 1. Efficiency

A basic per-game productivity measure:

Efficiency = (PTS + TRB + AST + STL - TOV - (FGA - FG) - (FTA - FT)) / G

### 🔹 2. Win Score

A weighted version of box score stats:

WinScore = (PTS + TRB + STL + 0.5 × AST + 0.5 × BLK - FGA - TOV - 0.5 × FTA - 0.5 × PF) / G

### 🔹 3. NBA PER

A minute-adjusted composite score using weighted coefficients:

PER = 0.68 + (1 / MP) × [ 26.77 × FG - 35.58 × FGA + 26.32 × FT - 25.47 × FTA + 42.74 × ORB + 11.45 × DRB + 29.70 × AST + 47.30 × STL + 38.00 × BLK - 47.90 × TOV - 18.80 × PF + 41.10 × PTS]

These weights are loosely modeled after NBA PER logic

### 🔹 4. Custom WNBA PER

A minute-adjusted composite score using weighted coefficients:

PER = 0.3289 + (1 / MP) × [ 53.35 × FG - 29.28 × FGA + 15.27 × FT - 25.34 × FTA + 47.72 × ORB + 10.95 × DRB + 31.61 × AST + 50.72 × STL + 50.68 × BLK - 45.88 × TOV - 61.23 × PF + 41.10 × PTS]

See how these were computed on my site [here](https://smonroe6.github.io/WNBA-Player-Rating/R/NBAVsWNBA.html)

## 🚀 How to Run

The `data/` folder is already committed, so you can look at the site (step 4) without running the
pipeline. Run the pipeline (step 3) when you want fresh numbers. Commands use `python3`.

### 1. Clone the repo

```bash
git clone https://github.com/smonroe6/WNBA-Player-Rating.git
cd WNBA-Player-Rating
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

This installs pandas, lxml (for `read_html`), requests, and pytest.

### 3. Run the pipeline

Most people only need this one command. It downloads the current season from Basketball-Reference
and rebuilds every file for it:

```bash
python3 pipeline.py
```

"Current season" means this year from May on, and last year before that (or if this year has no
players yet). A new season needs no code edits.

Other options, added to the same command:

| Option | What it does | Example |
|---|---|---|
| `--season YEAR [YEAR ...]` | Build specific seasons instead (1997 up to this year) | `python3 pipeline.py --season 2025 2026` |
| `--from-raw` | No network: rebuild from the files already in `data/Raw` | `python3 pipeline.py --season 2026 --from-raw` |
| `--min-minutes N` | Drop players with fewer than N total minutes from every ratings file, including `AllPlayersMetrics.csv` (default 0 keeps everyone) | `python3 pipeline.py --season 2026 --min-minutes 100` |
| `--refresh` | Ignore the page cache and download again | `python3 pipeline.py --refresh` |

These commands write into the committed `data/` folder. If you only wanted to try one (especially
`--min-minutes`, which writes a filtered dataset), undo it with `git restore data`.

Two more are rarely needed: `--cache-ttl MINUTES` (how long a cached page is reused, default 30) and
`--delay SECONDS` (pause between seasons when downloading, default 4).

**What you should see.** A successful run prints one block per season, then the combined file.
For `python3 pipeline.py --season 2026 --from-raw` (the counts change as the season goes on):

```
[2026]
  238 players scored
  260 player-team rows scored
AllPlayersMetrics.csv: seasons [2023, 2024, 2025, 2026]
```

A download run can also print `using cached page`, a retry line, or a `WARNING:` line. The run
ends with no error and the command returns to the prompt. Then `git status` shows which files
changed:

- `data/Raw/{year}Data.csv`: the new scrape (download runs only)
- `data/Cleaned/` and `data/Metrics/`: the cleaned and rated files for that season, and `AllPlayersMetrics.csv`
- `data/Metrics/CurrentSeasonTeams/`: one file per team for the newest season (see below)
- `data/Metrics/last_updated.txt`: the refresh time (download runs only)

The page cache in `data/.cache` is ignored by git, so it never shows up there.

A `--from-raw` rebuild of seasons already in the repo changes nothing; that is how the checks on
each pull request confirm that the code and the data still agree. For what each file holds and
how old team files are cleaned up, see [How the data files are written](#how-the-data-files-are-written).

### 4. View the site

The site is plain HTML, CSS and JavaScript with no build step. It reads the CSV files in `data/`
in the browser, so a data refresh updates the site without touching any page.

```bash
python3 -m http.server
```

Then open http://localhost:8000.

### 5. Test

```bash
python3 -m pytest
```

JavaScript tests (Node 20 or newer; the `*.test.js` pattern matters, because Node 22 no longer
accepts a bare folder):

```bash
node --test tests/site/*.test.js
```

Browser checks (console errors, failed requests, internal links, page metadata and an axe
accessibility scan across the site). They need Node 22.12 or newer, your installed Chrome, and two
dev-only npm packages:

```bash
npm ci
node tests/site/browser_check.js        # add --chrome "/path/to/chrome" if Chrome is elsewhere
```

Pull requests to `main` run all of these automatically (`.github/workflows/pr-checks.yml`):

- the Python tests
- the JavaScript tests on Node 22
- a `--from-raw` rebuild that must leave `data/` unchanged
- the browser checks

## How the data files are written

**Which files each season gets.** For every season the pipeline writes `data/Raw/{Y}Data.csv`
(unmodified scrape), `data/Cleaned/{Y}Data.csv` (one row per player) and `data/Cleaned/{Y}TeamData.csv`
(one row per player per team), `data/Metrics/{Y}Metrics.csv` and `data/Metrics/{Y}TeamMetrics.csv`,
and, for the newest season only, the `data/Metrics/CurrentSeasonTeams/` files. `AllPlayersMetrics.csv` combines every season found in `data/Metrics`.

**Downloading.** Pages are cached in `data/.cache` for 30 minutes (`--refresh` bypasses the cache),
requests retry with backoff, and the scraper checks that the expected columns are present.

**Filtering small samples.**
- Every ratings file (`{year}Metrics.csv`, `{year}TeamMetrics.csv`, `AllPlayersMetrics.csv` and the
  `CurrentSeasonTeams/` files) has `G` and `MP` columns, so you can filter without joining anything.
- Per-minute ratings are noisy on tiny samples (in 2026 the top PER came from 3 games and 18
  minutes), so a leaderboard should require a minimum. For example `df[df["MP"] >= 200]`.
- The site uses 7 minutes per team game played so far.
- `--min-minutes` drops those players when the files are written. The default keeps everyone, so
  the published tables are unchanged. The per-team rows are never filtered.

**Zero-minute players** (a player who appeared in a game without playing a minute):
- They are kept, with `G` and `MP` filled in and an empty `NBAPER` and `WNBAPER`, because a
  per-minute rating does not exist for them.
- `WinScore` and `Efficiency` are per game, so they are still filled in.
- Each build prints a line naming these players, and the site treats an empty rating as "no rating".

**Traded players.**
- The player table, rankings and `{year}Metrics.csv` count each player once, using the combined "TOT" row.
- Team pages use `{year}TeamData.csv` and `{year}TeamMetrics.csv` instead, where a traded player
  has one row per team with only the stats earned there (shown as a "partial season").
- The pipeline test checks that a traded player's team rows add up to the TOT row in every season.

**The `CurrentSeasonTeams/` folder.**
- It normally holds only the highest season the data knows about: the seasons already in
  `data/Metrics` plus the ones you pass, never later than the current calendar year.
- Rebuilding an older year on its own (for example `--season 2024`) never touches it.
- When the current season is rebuilt, team files from earlier seasons or teams that no longer exist
  are removed, but only after everything else has been written.
- That cleanup runs only if the new season has at least 80% as many teams as the folder already
  holds. If it has fewer, which usually means a partial scrape, the run prints a warning and
  leaves the old files in place, so for a while the folder can hold files from two seasons.
  Rerun once the scrape is complete.

## ✅ Future Enhancements

- Add per-possession and pace-adjusted stats
- Compare two players side by side
- Extend the player page into a career summary (it already charts WNBA PER by season)
- Enable the scheduled refresh in `.github/workflows/update-metrics.yml` (the cron is currently commented out)
- Test the site in Safari and Firefox, and with NVDA and TalkBack

## Accessibility

The site should work with a keyboard, a screen reader, zoom, and high-contrast or reduced-motion settings. I'm aiming for WCAG 2.2 AA. I haven't had it audited by anyone else, so this is what I've checked myself.

**Checked by the tests.** Every pull request runs an axe-core scan on each page of the site (not the R write-up). The same run fails if any of the first 80 Tab stops on a page has no focus ring of at least 3:1 contrast, if a button, field or toggle is smaller than 24 pixels, if a form field's border is under 3:1, or if a page scrolls sideways or clips text at 320 pixels wide with extra text spacing.

**Checked by hand.** Keyboard-only use of every main page, zoom to 200% and 400%, forced colors and reduced motion, and one VoiceOver pass in Safari on the home, players, player and team pages (it found nothing to fix, but I didn't keep step-by-step notes). The steps are in [docs/accessibility-testing.md](docs/accessibility-testing.md).

**Known gaps.**
- I've only used VoiceOver. I haven't tried NVDA, JAWS, TalkBack or VoiceOver on an iPhone.
- On the player chart in forced-colors mode, the ring marking the current season is small, so the caption "large ring" doesn't match what you see.
- The tables scroll sideways inside their own box on narrow screens. The page itself doesn't.
- `R/NBAVsWNBA.html` is generated by R and hasn't been checked.

**If something doesn't work for you,** [open an accessibility issue](https://github.com/smonroe6/WNBA-Player-Rating/issues/new?template=accessibility_problem.yml) and say which page, what you were using (browser, device, screen reader), and what happened.

---

## 🤝 Connect

Have ideas, feedback, or want to collaborate on WNBA analytics?  
Feel free to reach out or open a pull request!  
📧 [sdmonroe1999@gmail.com](mailto:sdmonroe1999@gmail.com)  
[![LinkedIn](https://img.shields.io/badge/LinkedIn-blue?logo=linkedin&logoColor=white)](https://www.linkedin.com/in/stephenmonroe)

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to help, [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for how we treat each other, and [SECURITY.md](SECURITY.md) to report a security problem.

---

## 📜 License

This project is licensed under the [MIT License](LICENSE).  
You are free to use, modify, and distribute this project with attribution.  
See the full license text in the [LICENSE](LICENSE) file.
