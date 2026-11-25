#!/usr/bin/env python3
"""Apply a human-filled math template review CSV to templates and generated items."""
from __future__ import annotations

import argparse
import csv
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE_PATH = ROOT / "data" / "templates" / "math_templates.json"
BANK_PATH = ROOT / "data" / "generated" / "math_items.json"
FIXES_PATH = ROOT / "docs" / "REVIEW_FIXES.md"
sys.path.insert(0, str(ROOT))
from scripts.generate_items import generate  # noqa: E402


def apply_review(file: Path, reviewer: str, reviewed_on: str, *, template_path: Path = TEMPLATE_PATH,
                 bank_path: Path = BANK_PATH, fixes_path: Path = FIXES_PATH) -> tuple[int, int]:
    if not reviewer.strip():
        raise ValueError("Вкажіть ініціали або ім’я рецензента.")
    try:
        review_date = date.fromisoformat(reviewed_on)
    except ValueError as exc:
        raise ValueError("Дата має бути у форматі YYYY-MM-DD.") from exc
    if review_date.isoformat() != reviewed_on or review_date > date.today():
        raise ValueError("Дата перевірки має бути коректною й не може бути в майбутньому.")
    with file.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if reader.fieldnames != ["template_id", "verdict", "comment"]:
            raise ValueError("CSV має колонки: template_id, verdict, comment (у цьому порядку).")
        rows = list(reader)
    if not rows:
        raise ValueError("CSV не містить рішень рецензента.")
    if any(row.get("verdict", "").strip().lower() not in {"ok", "fix"} for row in rows):
        raise ValueError("Для кожного шаблону вкажіть verdict=ok або verdict=fix.")
    ids = [row.get("template_id", "").strip() for row in rows]
    if not all(ids) or len(ids) != len(set(ids)):
        raise ValueError("template_id мають бути заповнені й не повторюватися.")
    doc = json.loads(template_path.read_text(encoding="utf-8"))
    by_id = {template["id"]: template for template in doc["templates"]}
    unknown = set(ids) - set(by_id)
    if unknown:
        raise ValueError(f"Невідомі шаблони: {', '.join(sorted(unknown))}")
    if set(ids) != set(by_id):
        missing = sorted(set(by_id) - set(ids))
        raise ValueError(f"У файлі мають бути рішення для всіх шаблонів; немає: {', '.join(missing)}")

    fix_rows = []
    for row in rows:
        template = by_id[row["template_id"].strip()]
        if row["verdict"].strip().lower() == "ok":
            template.update(status="reviewed", reviewed_at=review_date.isoformat(), reviewed_by=reviewer.strip())
            template.pop("review_note", None)
        else:
            comment = row.get("comment", "").strip()
            template.update(status="draft", reviewed_at=None, review_note=comment)
            template.pop("reviewed_by", None)
            fix_rows.append((template["id"], comment or "Рецензент позначив шаблон для виправлення."))

    bank = generate(2026, 8, doc)
    template_path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    bank_path.parent.mkdir(parents=True, exist_ok=True)
    bank_path.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if fix_rows:
        fixes_path.parent.mkdir(parents=True, exist_ok=True)
        old = fixes_path.read_text(encoding="utf-8") if fixes_path.exists() else "# Зауваження до математичних шаблонів\n"
        section = ["", f"## Перевірка {review_date.isoformat()} — {reviewer.strip()}", ""]
        section += [f"- `{template_id}`: {comment}" for template_id, comment in fix_rows]
        fixes_path.write_text(old.rstrip() + "\n" + "\n".join(section) + "\n", encoding="utf-8")
    return sum(row["verdict"].strip().lower() == "ok" for row in rows), len(fix_rows)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", type=Path, required=True)
    parser.add_argument("--reviewer", required=True)
    parser.add_argument("--date", required=True, dest="reviewed_on")
    args = parser.parse_args()
    try:
        approved, fixes = apply_review(args.file, args.reviewer, args.reviewed_on)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"Рецензію не імпортовано: {exc}", file=sys.stderr)
        return 1
    print(f"Імпортовано людську рецензію: reviewed {approved}; лишено draft для виправлень {fixes}.")
    print("Якщо є виправлення, дивіться docs/REVIEW_FIXES.md. Перед повторною генерацією їх має внести власник.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
