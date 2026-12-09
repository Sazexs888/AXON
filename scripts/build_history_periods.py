#!/usr/bin/env python3
"""Generate data/program/history_periods.json from nmt2026_history.json."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROG_PATH = ROOT / "data" / "program" / "nmt2026_history.json"
OUT_PATH = ROOT / "data" / "program" / "history_periods.json"

# (start_year, start_month, end_year, end_month)
PERIOD_BOUNDS: dict[str, tuple[int | None, int | None, int | None, int | None]] = {
    "01": (None, None, None, None),
    "02": (-5000, 1, 500, 12),
    "03": (860, 1, 1200, 12),
    "04": (1199, 1, 1349, 12),
    "05": (1340, 1, 1569, 12),
    "06": (1550, 1, 1600, 12),
    "07": (1600, 1, 1648, 12),
    "08": (1648, 1, 1657, 12),
    "09": (1657, 1, 1687, 12),
    "10": (1687, 1, 1750, 12),
    "11": (1750, 1, 1800, 12),
    "12": (1790, 1, 1860, 12),
    "13": (1772, 1, 1860, 12),
    "14": (1790, 1, 1860, 12),
    "15": (1860, 1, 1900, 12),
    "16": (1860, 1, 1900, 12),
    "17": (1860, 1, 1914, 7),
    "18": (1900, 1, 1914, 7),
    "19": (1900, 1, 1914, 7),
    "20": (1914, 7, 1917, 2),
    "21": (1917, 3, 1918, 4),
    "22": (1918, 4, 1921, 12),
    "23": (1921, 1, 1928, 12),
    "24": (1929, 1, 1938, 12),
    "25": (1921, 1, 1939, 8),
    "26": (1939, 9, 1945, 9),
    "27": (1945, 5, 1953, 3),
    "28": (1953, 3, 1964, 10),
    "29": (1965, 1, 1989, 12),
    "30": (1985, 3, 1991, 12),
    "31": (1991, 12, 2013, 10),
    "32": (2013, 11, 2026, 12),
}


def build_history_periods() -> dict:
    prog = json.loads(PROG_PATH.read_text(encoding="utf-8"))
    periods = {}
    for item in prog["items"]:
        pid = item["id"]
        num = pid.split(".")[2]
        sy, sm, ey, em = PERIOD_BOUNDS[num]
        periods[pid] = {
            "start_year": sy,
            "start_month": sm,
            "end_year": ey,
            "end_month": em,
            "title": item["title"],
        }
    return {
        "format": "vektor-history-periods-v1",
        "version": 1,
        "count": len(periods),
        "periods": periods,
    }


def main() -> None:
    data = build_history_periods()
    OUT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({data['count']} items)")


if __name__ == "__main__":
    main()
