#!/usr/bin/env python3
"""Measure mapping precision against incoming/claude/mapping_gold_77.csv."""
from __future__ import annotations

import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.program_coverage import PROGRAM_DIR, SUBJECTS, _assign_questions_capped  # noqa: E402
from scripts.sample_content import collect  # noqa: E402
from scripts.find_item_defects import check as check_item_defects  # noqa: E402

GOLD_CSV = ROOT / "incoming" / "claude" / "mapping_gold_77.csv"


def _subject_from_pid(pid: str) -> str:
    prefix = pid.split(".", 1)[0]
    return {"math": "math", "ukr": "ukrainian", "hist": "history", "eng": "english"}[prefix]


def measure_precision(gold_path: Path = GOLD_CSV, verbose: bool = True) -> dict[str, dict]:
    mapping = json.loads((PROGRAM_DIR / "mapping_2026.json").read_text(encoding="utf-8"))["mappings"]
    visible = collect()
    clean_by_subj: dict[str, list[dict]] = {s: [] for s in SUBJECTS}
    for subj, _, q in visible:
        if subj not in clean_by_subj:
            continue
        if check_item_defects(subj, q):
            continue
        purposes = q.get("purposes") or ["practice"]
        if any(p in purposes for p in ("practice", "extra_practice", "exam", "diagnostic")):
            clean_by_subj[subj].append(q)

    assigned_pairs: dict[str, set[tuple[str, str]]] = {}
    for subj in SUBJECTS:
        prog = json.loads((PROGRAM_DIR / f"nmt2026_{subj}.json").read_text(encoding="utf-8"))
        nmt_items = [it for it in prog["items"] if it.get("in_nmt_2026") and not it.get("uncertain")]
        assigned = _assign_questions_capped(clean_by_subj[subj], nmt_items, mapping, cap=2)
        pairs = set()
        for pid, qs in assigned.items():
            for q in qs:
                pairs.add((pid, str(q.get("id"))))
        assigned_pairs[subj] = pairs

    stats: dict[str, dict] = {s: {"ok_hit": 0, "wrong_hit": 0, "ok_total": 0, "wrong_total": 0, "wrong_examples": []} for s in SUBJECTS}
    with gold_path.open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            verdict = (row.get("verdict") or "").strip().lower()
            if verdict not in ("ok", "wrong"):
                continue
            pid = row["program_id"].strip()
            qid = row["qid"].strip()
            subj = _subject_from_pid(pid)
            hit = (pid, qid) in assigned_pairs[subj]
            if verdict == "ok":
                stats[subj]["ok_total"] += 1
                if hit:
                    stats[subj]["ok_hit"] += 1
            else:
                stats[subj]["wrong_total"] += 1
                if hit:
                    stats[subj]["wrong_hit"] += 1
                    stats[subj]["wrong_examples"].append((pid, qid, row.get("note", "")))

    for subj, st in stats.items():
        denom = st["ok_hit"] + st["wrong_hit"]
        st["precision"] = (st["ok_hit"] / denom) if denom else 1.0
        st["recall_on_ok"] = (st["ok_hit"] / st["ok_total"]) if st["ok_total"] else 1.0
        if verbose:
            print(
                f"{subj:10s}: precision={st['precision']:.3f} "
                f"(ok_hit={st['ok_hit']}/{st['ok_total']}, wrong_hit={st['wrong_hit']}/{st['wrong_total']})"
            )
            for pid, qid, note in st["wrong_examples"]:
                print(f"    WRONG STILL HIT: {pid} <- {qid} ({note})")
    return stats


if __name__ == "__main__":
    measure_precision()
