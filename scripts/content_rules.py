#!/usr/bin/env python3
"""Warning-level content quality rules across all learner-visible banks."""
from __future__ import annotations

import re
from collections import Counter
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.sample_content import collect  # noqa: E402

FORBIDDEN_FORMULA_RE = re.compile(r"\$\{[^}]+\}|\$\$|\b(?:arnothing|therefore|NaN|undefined|TODO)\b", re.I)
ANACHRONISM_RE = re.compile(r"\b(?:інтернет|смартфон|комп['’]ютер|телевізор|літак|ракета|лазер)\b", re.I)
PRE_1900_YEAR_RE = re.compile(r"\b(?:1[0-8]\d{2}|[5-9]\d{2})\s*(?:р\.|року)?\b")
PROB_OUT_OF_RANGE_RE = re.compile(r"ймовірн\w*[^.\n]{0,40}\b(?:1\.\d+|[2-9]\d*%|-\d+(?:[.,]\d+)?)\b", re.I)
STRESS_MARK_RE = re.compile(r"\u0301")
CYRILLIC_RE = re.compile(r"[А-Яа-яІіЇїЄєҐґ]")
LATIN_RE = re.compile(r"[A-Za-z]")


def _exp_text(q: dict) -> str:
    exp = q.get("explanation")
    if isinstance(exp, str):
        return exp
    if isinstance(exp, dict):
        parts = [exp.get("idea", ""), exp.get("answer", ""), exp.get("typical_error", "")]
        parts.extend(exp.get("steps", []) if isinstance(exp.get("steps"), list) else [])
        return " ".join(str(x) for x in parts if x)
    return ""


def audit_visible_items(items: list[tuple[str, str, dict]] | None = None) -> list[str]:
    """Run Section I rules across all visible questions; returns warning strings."""
    rows = items if items is not None else collect()
    warnings: list[str] = []
    wo_counts: Counter[str] = Counter()

    for subject, src, q in rows:
        qid = str(q.get("id", "?"))
        tag = f"{qid}@{src}"
        prompt = str(q.get("prompt", ""))
        choices = q.get("choices") or []
        ans = q.get("answer")
        exp_text = _exp_text(q)
        exp = q.get("explanation") if isinstance(q.get("explanation"), dict) else {}

        if FORBIDDEN_FORMULA_RE.search(prompt) or FORBIDDEN_FORMULA_RE.search(exp_text) or any(FORBIDDEN_FORMULA_RE.search(str(c)) for c in choices):
            warnings.append(f"forbidden-formula[{tag}]: підозріла формула або заглушка")

        if subject == "history" and PRE_1900_YEAR_RE.search(prompt) and ANACHRONISM_RE.search(prompt + " " + " ".join(str(c) for c in choices)):
            warnings.append(f"absurd[{tag}]: можливий анахронізм у питанні до 1900 року")

        if PROB_OUT_OF_RANGE_RE.search(prompt + " " + exp_text):
            warnings.append(f"prob-range[{tag}]: імовірність поза межами [0; 1]")

        qtype = q.get("type", "single_choice")
        if qtype == "single_choice" and isinstance(choices, list) and len(choices) < 4:
            warnings.append(f"few-choices[{tag}]: менше 4 варіантів ({len(choices)})")

        if isinstance(choices, list) and isinstance(ans, int) and 0 <= ans < len(choices) and len(choices) >= 2:
            stress_flags = [bool(STRESS_MARK_RE.search(str(c))) for c in choices]
            if stress_flags[ans] and not any(f for i, f in enumerate(stress_flags) if i != ans):
                warnings.append(f"stress-key-only[{tag}]: наголос позначено лише у правильному варіанті")

            key_len = len(str(choices[ans]).strip())
            max_other = max(len(str(c).strip()) for i, c in enumerate(choices) if i != ans)
            if key_len > max_other + 12 and key_len > max_other * 1.4:
                warnings.append(f"longest-key[{tag}]: ключ суттєво довший за всі дистрактори")

        if subject != "english" and exp_text.strip():
            lat = len(LATIN_RE.findall(exp_text))
            cyr = len(CYRILLIC_RE.findall(exp_text))
            if lat > 20 and lat > cyr * 2:
                warnings.append(f"latin-explanation[{tag}]: пояснення переважно латиницею")

        for wo in exp.get("wrong_options", []) if isinstance(exp.get("wrong_options"), list) else []:
            norm = re.sub(r"\s+", " ", str(wo).strip().lower())
            if len(norm) >= 15:
                wo_counts[norm] += 1

    shared_wo = [txt for txt, count in wo_counts.items() if count >= 5]
    if shared_wo:
        warnings.append(f"wo-shared: {len(shared_wo)} повторюваних пояснень дистракторів (>=5 разів у банках)")

    return warnings


if __name__ == "__main__":
    found = audit_visible_items()
    print(f"Visible-bank warnings: {len(found)}")
    for line in found[:50]:
        print("WARN ", line)
