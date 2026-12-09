#!/usr/bin/env python3
"""Deterministically shuffle course mini-test answer positions while keeping wrong_options aligned."""
from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COURSE = ROOT / "data" / "course"


def shuffle_question_choices(q: dict, rng: random.Random) -> dict:
    """Permute choices, update answer index, and reorder explanation.wrong_options synchronously."""
    choices = list(q.get("choices") or [])
    ans = q.get("answer")
    if not isinstance(ans, int) or not (0 <= ans < len(choices)) or len(choices) < 2:
        return q
    exp = dict(q.get("explanation") or {}) if isinstance(q.get("explanation"), dict) else q.get("explanation")
    old_wrong_indices = [i for i in range(len(choices)) if i != ans]
    old_wo = list(exp.get("wrong_options") or []) if isinstance(exp, dict) else []
    wo_by_old_idx = {old_idx: old_wo[pos] for pos, old_idx in enumerate(old_wrong_indices) if pos < len(old_wo)}

    perm = list(range(len(choices)))
    rng.shuffle(perm)
    new_choices = [choices[old_i] for old_i in perm]
    new_ans = perm.index(ans)

    updated = dict(q)
    updated["choices"] = new_choices
    updated["answer"] = new_ans
    if isinstance(exp, dict) and wo_by_old_idx:
        new_wrong_indices = [i for i in range(len(new_choices)) if i != new_ans]
        exp["wrong_options"] = [wo_by_old_idx.get(perm[new_i], "") for new_i in new_wrong_indices]
        updated["explanation"] = exp
    return updated


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--apply", action="store_true", help="write shuffled files to disk")
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()
    rng = random.Random(args.seed)
    changed = 0
    for path in sorted(COURSE.glob("*/*.json")):
        if path.name in {"syllabus.json", "index.json"}:
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        tests = data.get("mini_test") or []
        if not tests:
            continue
        data["mini_test"] = [shuffle_question_choices(q, rng) for q in tests]
        changed += 1
        if args.apply:
            path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Processed {changed} course lessons ({'applied' if args.apply else 'dry-run'}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
