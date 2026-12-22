"""Download a season's totals page from Basketball-Reference and parse it.

The only module that talks to the network. It writes nothing except the page
cache in CACHE_DIR.
"""
from __future__ import annotations

import re
import time
from io import StringIO
from pathlib import Path

import pandas as pd
import requests

ROOT = Path(__file__).resolve().parent
CACHE_DIR = ROOT / "data" / ".cache"

URL = "https://www.basketball-reference.com/wnba/years/{season}_totals.html"
USER_AGENT = "WNBA-Player-Rating/1.0 (personal analytics project)"
# A player's page link; the file name is Basketball-Reference's player ID.
PLAYER_LINK = re.compile(r"/wnba/players/[a-z]/([a-z0-9.'_-]+)\.html")


def fetch_html(season: int, cache_ttl_min: float, retries: int = 4,
               refresh: bool = False) -> str:
    """Download the totals page, using a short-lived on-disk cache and retries."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache = CACHE_DIR / f"{season}_totals.utf8.html"
    if not refresh and cache.exists():
        age_min = (time.time() - cache.stat().st_mtime) / 60
        if age_min < cache_ttl_min:
            print(f"  using cached page ({age_min:.0f} min old)")
            return cache.read_text(encoding="utf-8")

    last_err = None
    for attempt in range(1, retries + 1):
        wait = 5 * 2 ** attempt
        try:
            resp = requests.get(URL.format(season=season),
                                headers={"User-Agent": USER_AGENT}, timeout=30)
            if resp.status_code in (429, 500, 502, 503, 504):
                retry_after = resp.headers.get("Retry-After", "")
                if retry_after.isdigit():       # honor the server's requested pause
                    wait = max(wait, int(retry_after))
                raise requests.HTTPError(f"HTTP {resp.status_code}")
            resp.raise_for_status()
            # Decode the bytes ourselves: without a declared charset `resp.text`
            # guesses ISO-8859-1 and garbles names like Nogić (issue #13).
            try:
                html = resp.content.decode("utf-8")
            except UnicodeDecodeError as err:
                raise SystemExit(f"Season {season} page is not valid UTF-8 ({err}); not saving it.")
            cache.write_text(html, encoding="utf-8")
            return html
        except requests.RequestException as err:
            last_err = err
            if attempt < retries:
                print(f"  attempt {attempt} failed ({err}); sleeping {wait}s")
                time.sleep(wait)
    raise RuntimeError(f"Could not fetch season {season}: {last_err}")


def parse_raw(html: str) -> pd.DataFrame:
    tables = pd.read_html(StringIO(html))
    if not tables:
        raise RuntimeError("No tables found on the page")
    raw = tables[0]
    if "Team" in raw.columns and raw["Team"].isna().mean() > 0.5:
        raise RuntimeError("Table parsed incorrectly (cells merged). lxml 6 is known "
                           "to break this page; keep lxml<6 (see requirements.txt)")
    if "Player" in raw.columns:          # if not, clean() reports the layout change
        _add_player_ids(raw, html)
    return raw


def _add_player_ids(raw: pd.DataFrame, html: str) -> None:
    """Insert PlayerID after Player, read from each player cell's link (issue #46).

    The page is read a second time for the links only, so the stored values stay
    exactly what a plain ``read_html`` gives. Repeated header rows get no ID; a
    player row without one stops the run.
    """
    at = raw.columns.get_loc("Player")
    cells = pd.read_html(StringIO(html), extract_links="body")[0].iloc[:, at]
    ids, unreadable = [], []
    for name, cell in zip(raw["Player"], cells):
        if pd.isna(name) or name == "Player":
            ids.append(None)
            continue
        href = cell[1] if isinstance(cell, tuple) else None
        match = PLAYER_LINK.fullmatch(href or "")
        if match:
            ids.append(match.group(1))
        else:
            unreadable.append(name)
    if unreadable:
        raise RuntimeError(f"No player ID in the page link for {len(unreadable)} player "
                           f"row(s): {unreadable[:5]}; page layout changed?")
    raw.insert(at + 1, "PlayerID", ids)
