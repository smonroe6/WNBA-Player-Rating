"""Download a season's totals page from Basketball-Reference and parse it.

The only module that talks to the network. It writes nothing except the page
cache in CACHE_DIR.
"""
from __future__ import annotations

import time
from io import StringIO
from pathlib import Path

import pandas as pd
import requests

ROOT = Path(__file__).resolve().parent
CACHE_DIR = ROOT / "data" / ".cache"

URL = "https://www.basketball-reference.com/wnba/years/{season}_totals.html"
USER_AGENT = "WNBA-Player-Rating/1.0 (personal analytics project)"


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
    return raw
