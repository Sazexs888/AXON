#!/usr/bin/env python3
"""Compare mock exam structure & app/nmt_score.js bounds against official 2026 specifications."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROGRAM_DIR = ROOT / "data" / "program"


def check_exams_and_scale() -> list[str]:
    notes: list[str] = []
    nmt_score_js = (ROOT / "app" / "nmt_score.js").read_text(encoding="utf-8")
    app_js = (ROOT / "app" / "app.js").read_text(encoding="utf-8")

    for subject in ("math", "ukrainian", "history", "english"):
        prog = json.loads((PROGRAM_DIR / f"nmt2026_{subject}.json").read_text(encoding="utf-8"))
        st = prog["structure_2026"]
        m = re.search(rf"{subject}:\s*\{{[^}}]*minRaw:\s*(\d+),\s*maxRaw:\s*(\d+)", nmt_score_js, re.S)
        if not m:
            notes.append(f"nmt_score.js missing {subject}")
        else:
            min_raw, max_raw = int(m.group(1)), int(m.group(2))
            if min_raw != st["min_pass_raw"] or max_raw != st["max_raw_score"]:
                notes.append(f"nmt_score.js {subject}: ({min_raw}, {max_raw}) != official ({st['min_pass_raw']}, {st['max_raw_score']})")
            else:
                notes.append(f"OK scale {subject}: min={min_raw}, max={max_raw}")

        # Check mock counts in app/app.js EXAM_LIBRARY_GROUPS
        cap_subj = subject.capitalize()
        mocks = re.findall(rf"\['mock{cap_subj}\d+',\s*'[^']+',\s*'(\d+)\s+завд", app_js)
        expected_tasks = st["total_tasks"]
        short_mocks = [int(n) for n in mocks if int(n) != expected_tasks]
        notes.append(f"MOCK {subject}: {len(mocks)} variants (official={expected_tasks} tasks; differing={short_mocks})")

    return notes


if __name__ == "__main__":
    for line in check_exams_and_scale():
        print(line)
