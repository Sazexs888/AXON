#!/usr/bin/env python3
"""Apply Claude content patches from incoming/claude/patches/*.json to question banks.

Patch file format: list of {"id", "bank", "expect_prompt", "set": {field: value}, "reason"}.
Only fields listed in ALLOWED are changed; tags (skill_ids, topic, program_ids) are never touched.
A patch is skipped (and reported) when the item is missing or its prompt no longer matches
``expect_prompt`` — this protects against applying a stale patch over someone else's edit.
Run with --dry-run first.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ALLOWED = {"choices", "answer", "explanation", "prompt", "right", "left", "hint"}


def _questions(data):
    if isinstance(data, dict):
        for key in ("questions", "items"):
            if isinstance(data.get(key), list):
                return data[key]
    if isinstance(data, list):
        return data
    raise ValueError("unknown bank layout")


def validate_item(q: dict) -> list[str]:
    errors = []
    expl = q.get("explanation") if isinstance(q.get("explanation"), dict) else {}
    if q.get("type") in (None, "single_choice") and "choices" in q:
        n = len(q["choices"])
        if not isinstance(q.get("answer"), int) or not 0 <= q["answer"] < n:
            errors.append("answer out of range")
        wo = expl.get("wrong_options")
        if wo is not None and len(wo) != n - 1:
            errors.append(f"wrong_options {len(wo)} != {n - 1}")
        if len(set(q["choices"])) != n:
            errors.append("duplicate choices")
    if q.get("type") == "matching":
        if len(q.get("answer", [])) != len(q.get("left", [])):
            errors.append("matching answer length")
        if len(set(q.get("answer", []))) != len(q.get("answer", [])):
            errors.append("matching answer repeats")
    if q.get("status") == "reviewed":
        errors.append("patch must not produce reviewed status")
    return errors


def apply(patch_files: list[Path], root: Path = ROOT, dry_run: bool = True) -> dict:
    report = {"applied": [], "skipped": [], "invalid": []}
    by_bank: dict[str, list[dict]] = {}
    for pf in patch_files:
        for p in json.loads(pf.read_text(encoding="utf-8")):
            by_bank.setdefault(p["bank"], []).append(p)
    for bank, patches in by_bank.items():
        path = root / bank
        data = json.loads(path.read_text(encoding="utf-8"))
        index = {q.get("id"): q for q in _questions(data)}
        changed = False
        for p in patches:
            q = index.get(p["id"])
            if q is None:
                report["skipped"].append((p["id"], "missing"))
                continue
            if p.get("expect_prompt") is not None and q.get("prompt") != p["expect_prompt"]:
                report["skipped"].append((p["id"], "prompt changed since patch"))
                continue
            bad = set(p["set"]) - ALLOWED
            if bad:
                report["invalid"].append((p["id"], f"forbidden fields {sorted(bad)}"))
                continue
            candidate = {**q, **p["set"]}
            errs = validate_item(candidate)
            if errs:
                report["invalid"].append((p["id"], "; ".join(errs)))
                continue
            q.update(p["set"])
            changed = True
            report["applied"].append(p["id"])
        if changed and not dry_run:
            orig = path.read_bytes().decode("utf-8")
            compact = "\n" not in orig.strip()[:500]  # зберігаємо стиль файлу: компактний чи з відступами
            text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) if compact else json.dumps(data, ensure_ascii=False, indent=2)
            text += "\n" if orig.endswith("\n") else ""
            if "\r\n" in orig:  # зберігаємо CRLF, щоб git diff показував лише змінені завдання
                text = text.replace("\n", "\r\n")
            path.write_bytes(text.encode("utf-8"))
    return report


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--root", default=str(ROOT), help="корінь репозиторію (за замовчуванням — батьківська тека scripts/)")
    ap.add_argument("--dir", default=str(ROOT / "incoming" / "claude" / "patches"))
    args = ap.parse_args()
    files = sorted(Path(args.dir).glob("*.json"))
    rep = apply(files, root=Path(args.root), dry_run=args.dry_run)
    print(f"applied {len(rep['applied'])}, skipped {len(rep['skipped'])}, invalid {len(rep['invalid'])}" + (" (dry run)" if args.dry_run else ""))
    for k in ("skipped", "invalid"):
        for item in rep[k]:
            print(f"  {k}: {item[0]} — {item[1]}")
    return 1 if rep["invalid"] else 0


if __name__ == "__main__":
    sys.exit(main())
