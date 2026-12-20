"""The WNBA season calendar: which seasons exist and which one is "current"."""
from __future__ import annotations

import datetime as dt


def _today() -> dt.date:
    return dt.date.today()      # one place to patch in tests


FIRST_SEASON = 1997          # first WNBA season
SEASON_START_MONTH = 5       # the WNBA season opens in May; before that, "current" is last year


def default_season(today: dt.date = None) -> int:
    """The season to refresh when --season is not given.

    From January to April the new season has not started, so this is last year's;
    from May on it is this year's. (If May has no player rows yet, main falls back.)
    """
    today = today or _today()
    return today.year if today.month >= SEASON_START_MONTH else today.year - 1
