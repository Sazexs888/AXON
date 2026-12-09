#!/usr/bin/env python3
"""Generate docs/review/<subject>.{csv,md} and docs/review/README.md for teacher review."""
from __future__ import annotations

import csv
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.sample_content import collect  # noqa: E402

REVIEW_DIR = ROOT / "docs" / "review"
SUBJECT_TITLES = {
    "math": "Математика",
    "ukrainian": "Українська мова",
    "history": "Історія України",
    "english": "Англійська мова",
}
HIGH_RISK_PURPOSES = {"exam", "diagnostic", "lesson_check"}


def _format_choices(q: dict) -> str:
    choices = q.get("choices")
    if isinstance(choices, list):
        return " | ".join(f"{i}: {c}" for i, c in enumerate(choices))
    return ""


def _format_key(q: dict) -> str:
    ans = q.get("answer")
    choices = q.get("choices")
    if isinstance(ans, int) and isinstance(choices, list) and 0 <= ans < len(choices):
        return f"{ans} ({choices[ans]})"
    return str(ans if ans is not None else q.get("answer_value", ""))


def _format_explanation(q: dict) -> str:
    exp = q.get("explanation")
    if isinstance(exp, str):
        return exp.strip()
    if isinstance(exp, dict):
        parts = [exp.get("idea", ""), *exp.get("steps", []), exp.get("answer", "")]
        return " ".join(str(p).strip() for p in parts if p)
    return ""


def build_packets(seed: int = 2026) -> None:
    REVIEW_DIR.mkdir(parents=True, exist_ok=True)
    rng = random.Random(seed)
    all_rows = collect()

    for subject, title in SUBJECT_TITLES.items():
        subj_items = [q for s, _, q in all_rows if s == subject]
        high_risk = [q for q in subj_items if set(q.get("purposes") or []) & HIGH_RISK_PURPOSES]
        seen_ids = {q.get("id") for q in high_risk}
        rest = [q for q in subj_items if q.get("id") not in seen_ids]
        sample_rest = rng.sample(rest, min(25, len(rest))) if rest else []
        ordered = high_risk[:40] + sample_rest

        csv_path = REVIEW_DIR / f"{subject}.csv"
        with csv_path.open("w", encoding="utf-8-sig", newline="") as fh:
            writer = csv.writer(fh)
            writer.writerow(["id", "умова", "варіанти", "ключ", "пояснення", "OK / помилка / коментар"])
            for q in ordered:
                writer.writerow([
                    q.get("id", ""),
                    str(q.get("prompt", "")).replace("\n", " "),
                    _format_choices(q),
                    _format_key(q),
                    _format_explanation(q).replace("\n", " "),
                    "",
                ])

        md_lines = [
            f"# Перевірка вчителем: {title}",
            "",
            f"Усього позицій у пакеті: **{len(ordered)}** (спочатку завдання підвищеного ризику: іспит / діагностика / міні-тести, далі 25 випадкових).",
            "",
            "| id | умова | варіанти | ключ | пояснення | OK / помилка / коментар |",
            "|---|---|---|---|---|---|",
        ]
        for q in ordered:
            row = [
                str(q.get("id", "")),
                str(q.get("prompt", "")).replace("\n", " ").replace("|", "/"),
                _format_choices(q).replace("\n", " ").replace("|", "/"),
                _format_key(q).replace("\n", " ").replace("|", "/"),
                _format_explanation(q)[:220].replace("\n", " ").replace("|", "/"),
                "",
            ]
            md_lines.append("| " + " | ".join(row) + " |")
        (REVIEW_DIR / f"{subject}.md").write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    readme = """# Пакет перевірки контенту вчителем (`docs/review/`)

Усі завдання в AXON мають статус `draft`, доки предметник не підтвердить їхню коректність.

## Як заповнювати вчителю
1. Відкрий файл свого предмета (`math.csv`, `ukrainian.csv`, `history.csv`, `english.csv` або `.md`).
2. Спочатку йдуть завдання підвищеного ризику (пробний іспит, діагностика, перевірки уроків), далі — 25 випадкових.
3. У колонці **`OK / помилка / коментар`** напиши:
   - `OK` — якщо умова, ключ і пояснення коректні;
   - короткий опис помилки (наприклад, `неправильний ключ: має бути Б`, `неоднозначна умова`) — якщо потрібна правка.
   - Порожня клітинка означає, що завдання ще не перевірено.

## Як власник імпортує рішення
```bash
python scripts/import_review.py docs/review/math.csv --json-bank data/seed_content.json
```
Скрипт **ніколи** не ставить `status: "reviewed"` і `reviewed_at` без явної позначки `OK` від учителя. Позначені помилки записуються в `review_note` для подальшого виправлення.
"""
    (REVIEW_DIR / "README.md").write_text(readme, encoding="utf-8")
    print(f"Generated teacher review packets in {REVIEW_DIR}")


if __name__ == "__main__":
    build_packets()
