"""Observed hourly cloud cover and humidity for one day (GET /weather/{date}), for the campus sky.

Reads data/processed/weather.parquet (NASA POWER + Open-Meteo history), or the committed one-week sample when
the processed file is absent. Presentation only: the planner never reads this, and no rainfall is recorded.
"""

from __future__ import annotations

import threading
from datetime import date
from pathlib import Path

import pandas as pd

from energy_brain.api.models import WeatherHour, WeatherResponse
from energy_brain.timeaxis import site_tz

NOTE = (
    "Observed historical weather (NASA POWER / Open-Meteo): hourly cloud cover and humidity; "
    "no rainfall recorded."
)

_lock = threading.Lock()
_cache: dict[tuple[Path, float], pd.DataFrame] = {}


def _source(data_dir: Path) -> tuple[str, Path | None]:
    for name, path in (
        ("processed", data_dir / "processed" / "weather.parquet"),
        ("sample", data_dir / "sample" / "weather_sample.parquet"),
    ):
        if path.exists():
            return name, path
    return "none", None


def _frame(path: Path) -> pd.DataFrame:
    """The weather file indexed by site-local timestamp; re-read only when the file changes."""
    key = (path, path.stat().st_mtime)
    with _lock:
        if key not in _cache:
            df = pd.read_parquet(path, columns=["timestamp", "cloud_cover_pct", "relative_humidity_pct"])
            ts = pd.to_datetime(df["timestamp"])
            ts = ts.dt.tz_localize(site_tz()) if ts.dt.tz is None else ts.dt.tz_convert(site_tz())
            _cache.clear()
            _cache[key] = df.assign(timestamp=ts).set_index("timestamp").sort_index()
        return _cache[key]


def weather_for(data_dir: Path, day: date) -> WeatherResponse:
    name, path = _source(data_dir)
    hours: list[WeatherHour] = []
    if path is not None:
        df = _frame(path)
        rows = df[df.index.date == day]
        hours = [
            WeatherHour(
                hour=ts.hour,
                cloud_cover_pct=round(float(r.cloud_cover_pct), 2),
                relative_humidity_pct=round(float(r.relative_humidity_pct), 2),
            )
            for ts, r in rows.iterrows()
            if pd.notna(r.cloud_cover_pct) and pd.notna(r.relative_humidity_pct)
        ]
    return WeatherResponse(
        date=day, available=bool(hours), source=name if hours else "none", hours=hours, note=NOTE
    )
