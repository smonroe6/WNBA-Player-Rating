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

The site is plain HTML, CSS and JavaScript with no build step. It reads the CSV files in
`data/` in the browser, so a data refresh updates the site without touching any page.
To run it locally: `python3 -m http.server`, then open http://localhost:8000.
JavaScript tests (Node 20 or newer; the `*.test.js` pattern matters, because Node 22 no longer accepts a bare folder):

```bash
node --test tests/site/*.test.js
```

Browser checks (console errors, failed requests, internal links, page metadata and an axe accessibility scan across the site). They need Node 22.12 or newer, your installed Chrome, and two dev-only npm packages:

```bash
npm ci
node tests/site/browser_check.js        # add --chrome "/path/to/chrome" if Chrome is elsewhere
```

Traded players: the player table, rankings and `{year}Metrics.csv` count each player once, using the combined "TOT" row. Team pages use `{year}TeamData.csv` and `{year}TeamMetrics.csv` instead, where a traded player has one row per team with only the stats earned there (shown as a "partial season"). The pipeline test checks that a traded player's team rows add up to the TOT row in every season.

Pull requests to `main` run all of these automatically (`.github/workflows/pr-checks.yml`): the Python tests, the JavaScript tests on Node 22, a `--from-raw` rebuild that must leave `data/` unchanged, and the browser checks.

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

### 1. Clone the repo

git clone https://github.com/smonroe6/WNBA-Player-Rating.git  
cd WNBA-Player-Rating

### 2. Install dependencies

pip install -r requirements.txt

(pandas, lxml for `read_html`, requests, and pytest for the tests.)

### 3. Run the pipeline

python pipeline.py                      # current season (last year until May)
python pipeline.py --season 2026        # a specific season
python pipeline.py --season 2025 2026   # several seasons
python pipeline.py --season 2026 --from-raw   # rebuild from data/Raw, no network
python pipeline.py --season 2026 --min-minutes 100

A new season needs no code edits. Pages are cached in `data/.cache` for 30 minutes
(`--refresh` to bypass), requests retry with backoff, and the scraper checks that the
expected columns are present. `--min-minutes` drops small-sample players (per-minute
metrics such as PER otherwise rank a 3-game player above real starters); the default
keeps everyone so the published tables are unchanged.

**Filtering small samples.** Every ratings file (`{year}Metrics.csv`, `{year}TeamMetrics.csv`,
`AllPlayersMetrics.csv` and the `CurrentSeasonTeams/` files) has `G` and `MP` columns, so you can
filter without joining anything. Per-minute ratings are noisy on tiny samples (in 2026 the top PER
came from 3 games and 18 minutes), so a leaderboard should require a minimum. The site uses
7 minutes per team game played so far; for example `df[df["MP"] >= 200]`.

**Zero-minute players** (a player who appeared in a game without playing a minute) are kept, with
`G` and `MP` filled in and an empty `NBAPER` and `WNBAPER`, because a per-minute rating does not
exist for them. `WinScore` and `Efficiency` are per game, so they are still filled in. Each build
prints a line naming these players, and the site treats an empty rating as "no rating".

`data/Metrics/CurrentSeasonTeams/` normally holds only the highest season the data knows about
(the seasons already in `data/Metrics` plus the ones you pass, never later than the current
calendar year). Rebuilding an older year on its own (for example `--season 2024`) never touches
it. When the current season is rebuilt, team files from earlier seasons or teams that no longer
exist are removed, but only after everything else has been written, and only if the new season
has at least 80% as many teams as the folder already holds. If it has fewer, which usually means
a partial scrape, the run prints a warning and leaves the old files in place, so for a while the
folder can hold files from two seasons; rerun once the scrape is complete. `--season` accepts 1997 up to the current year.

### 4. Test

python -m pytest

## ✅ Future Enhancements

- Add per-possession and pace-adjusted stats
- Compare two players side by side
- Extend the player page into a career summary (it already charts WNBA PER by season)
- Enable the scheduled refresh in `.github/workflows/update-metrics.yml` (the cron is currently commented out)
- Test the site with a screen reader (VoiceOver) and in Safari and Firefox

## 🤝 Connect

Have ideas, feedback, or want to collaborate on WNBA analytics?  
Feel free to reach out or open a pull request!  
📧 [sdmonroe1999@gmail.com](mailto:sdmonroe1999@gmail.com)  
[![LinkedIn](https://img.shields.io/badge/LinkedIn-blue?logo=linkedin&logoColor=white)](https://www.linkedin.com/in/stephenmonroe)

---

## 📜 License

This project is licensed under the [MIT License](LICENSE).  
You are free to use, modify, and distribute this project with attribution.  
See the full license text in the [LICENSE](LICENSE) file.
