#!/usr/bin/env python3
"""Validate machine-readable NMT-2026 program files in data/program/."""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROGRAM_DIR = ROOT / "data" / "program"
SOURCES_DIR = PROGRAM_DIR / "sources"
SUBJECTS = ("math", "ukrainian", "history", "english")

STOP_WORDS = {
    "розуміти", "знати", "уміти", "вміти", "учнів", "діяльності", "результати",
    "навчально", "освіти", "програми", "основні", "основних", "правила", "поняття",
    "ознаки", "властивості", "використовувати", "застосовувати", "характеризувати",
    "визначати", "порівнювати", "розрізняти", "встановлювати", "історичні", "постаті",
    "документи", "память", "памятки", "події", "явища", "процеси", "україни",
    "української", "числа", "функції", "рівняння", "нерівності", "формули",
    "задачі", "текст", "текстів", "речення", "слова", "значення", "особливості",
    "найпростіші", "способи", "методи", "розвязування", "розвязання", "означення",
}

BLACKLIST_PHRASES = (
    "у лівій",
    "результати навчально-пізнавальної діяльності",
    "співвідносити дати та історичні факти",
    "застосовувати набуті знання для розв",
    "лексичних одиниць та граматичних структур",
    "# джерело:",
    "# дата звернення:",
    "додаток а",
    "характеризувати основні суспільно-політичні",
    "назва розділу",
    "зміст мовного матеріалу",
    "вимоги до рівня",
    "розділ:",
    "дати подій",
    "дати : подій",
)

UK_EN_EQUIV = {
    "іменник": {"noun", "nouns"},
    "артикль": {"countable", "uniqueness", "a/an", "the"},
    "займенник": {"pronoun", "pronouns"},
    "квантифікатор": {"quantifier", "quantifiers"},
    "прикметник": {"adjective", "adjectives", "comparative", "superlative"},
    "прислівник": {"adverb", "enough", "too"},
    "дієслово": {"verb", "verbs", "tense", "present", "past", "future"},
    "пасивний": {"passive"},
    "модальний": {"modal", "modality", "must", "should", "need"},
    "інфінітив": {"infinitive", "verb"},
    "герундій": {"verb", "ing"},
    "умовний": {"conditional", "conditionals"},
    "непрямий": {"reported", "reporting"},
    "відносний": {"relative"},
    "прийменник": {"preposition", "prepositions"},
    "сполучник": {"connector", "connectors", "conjunction", "clauses"},
    "словотвір": {"suffixes", "prefixes", "formed"},
    "фразовий": {"phrasal", "prepositional"},
    "питання": {"questions", "question"},
    "узгодження": {"agreement"},
    "читання": {"читати", "розуміти", "автентичні", "тексти"},
    "особистісний": {"родинні", "традиції", "свята", "сім'ї"},
    "публічний": {"довкілля", "культура", "мистецтво", "медіа"},
    "освітній": {"навчальні", "предмети", "шкільні"},
    "аудіювання": {"слух"},
    "письмо": {"письмовій"},
}


def _norm_text(s: str) -> str:
    for ch in ("\u2019", "\u02bc", "`", "‘", "“", "”", "«", "»", '"'):
        s = s.replace(ch, "'")
    s = s.replace("–", "-").replace("—", "-").replace("…", "...")
    return re.sub(r"\s+", " ", s).strip().lower()


def _stems(s: str) -> set[str]:
    words = re.findall(r"[а-яіїєґa-z0-9]{5,}|\b\d{4}\b", _norm_text(s).replace("'", ""))
    out = set()
    for w in words:
        if w in STOP_WORDS:
            continue
        out.add(w[:4])
        for uk_key, en_set in UK_EN_EQUIV.items():
            if w.startswith(uk_key[:5]):
                out.update(e[:4] for e in en_set if len(e) >= 4)
    return out


def validate_quote_rules(items: list[dict], subject: str, src_norm: str = "") -> list[str]:
    errors: list[str] = []
    norm_quotes = [_norm_text(str(it.get("quote") or "")) for it in items if not it.get("uncertain") and str(it.get("quote") or "").strip()]
    quote_counts = Counter(norm_quotes)

    for item in items:
        pid = str(item.get("id") or subject)
        if item.get("uncertain"):
            continue
        quote = str(item.get("quote") or "").strip()
        if not quote:
            errors.append(f"{pid}: missing verbatim quote")
            continue
        words = quote.split()
        if not (4 <= len(words) <= 25):
            errors.append(f"{pid}: quote word count {len(words)} not in 4..25")
        nq = _norm_text(quote)
        if any(bp in nq for bp in BLACKLIST_PHRASES):
            errors.append(f"{pid}: quote hits boilerplate blacklist: {quote!r}")
        letters = [ch for ch in quote if ch.isalpha()]
        if nq.startswith("розділ") or (letters and sum(1 for ch in letters if ch.isupper()) / len(letters) > 0.5):
            errors.append(f"{pid}: quote looks like section header: {quote!r}")
        cnt = quote_counts[nq]
        if cnt > 2:
            errors.append(f"{pid}: quote shared by {cnt} items (>2): {quote!r}")
        elif cnt == 2 and not str(item.get("quote_shared_reason") or "").strip():
            errors.append(f"{pid}: quote shared by 2 items without quote_shared_reason: {quote!r}")
        if not (_stems(quote) & _stems(str(item.get("title") or ""))):
            errors.append(f"{pid}: quote has no meaningful stem overlap with title: {quote!r}")
        if src_norm and nq not in src_norm:
            errors.append(f"{pid}: quote not found in {subject}.txt: {quote!r}")
    return errors


def validate_program(program_dir: Path = PROGRAM_DIR, sources_dir: Path = SOURCES_DIR) -> tuple[dict[str, dict], list[str]]:
    errors: list[str] = []
    seen_ids: set[str] = set()
    loaded: dict[str, dict] = {}

    for subject in SUBJECTS:
        path = program_dir / f"nmt2026_{subject}.json"
        if not path.is_file():
            errors.append(f"Missing program file: {path}")
            continue
        src_txt_path = sources_dir / f"{subject}.txt"
        if not src_txt_path.is_file():
            errors.append(f"Missing program source text: {src_txt_path}")
            src_norm = ""
        else:
            src_norm = _norm_text(src_txt_path.read_text(encoding="utf-8"))
        data = json.loads(path.read_text(encoding="utf-8"))
        loaded[subject] = data
        items = data.get("items") or []
        expected = data.get("expected_count")
        if expected != len(items):
            errors.append(f"{subject}: item count {len(items)} != expected_count {expected}")
        sec_counts = data.get("section_counts") or {}
        actual_sec: dict[str, int] = {}
        for idx, item in enumerate(items):
            sec = str(item.get("section") or "")
            actual_sec[sec] = actual_sec.get(sec, 0) + 1
            pid = str(item.get("id") or "").strip()
            if not pid:
                errors.append(f"{subject}[{idx}]: empty id")
            elif pid in seen_ids:
                errors.append(f"{subject}: duplicate id {pid}")
            else:
                seen_ids.add(pid)
            title = str(item.get("title") or "").strip()
            if not title:
                errors.append(f"{pid or subject}: empty title")
            elif ";" in title:
                errors.append(f"{pid}: title glues multiple topics with ';'")
            if not isinstance(item.get("in_nmt_2026"), bool) or not str(item.get("nmt_2026_ref") or "").strip():
                errors.append(f"{pid or subject}: missing in_nmt_2026 bool or nmt_2026_ref")
            src = item.get("source") or {}
            if not str(src.get("url") or "").strip() or not str(src.get("section") or "").strip():
                errors.append(f"{pid or subject}: missing source url/section")
            if subject == "history" and not str(item.get("period") or "").strip():
                errors.append(f"{pid}: history item missing period")
            if subject == "english" and item.get("skill_type") not in {"reading", "use_of_english", "listening", "writing"}:
                errors.append(f"{pid}: english item missing valid skill_type")
        if sec_counts != actual_sec:
            errors.append(f"{subject}: section_counts mismatch {sec_counts} != {actual_sec}")
        errors.extend(validate_quote_rules(items, subject, src_norm))
    return loaded, errors


def main() -> int:
    loaded, errors = validate_program()
    for subject in SUBJECTS:
        if subject in loaded:
            d = loaded[subject]
            active = sum(1 for it in d["items"] if it.get("in_nmt_2026") and not it.get("uncertain"))
            uncertain = sum(1 for it in d["items"] if it.get("uncertain"))
            print(f"  {subject}: {len(d['items'])} пунктів (активних={active}, uncertain={uncertain}) · {d.get('source_url')}")
    if errors:
        print("PROGRAM VALIDATION FAILED:", file=sys.stderr)
        for err in errors[:40]:
            print(f"  - {err}", file=sys.stderr)
        if len(errors) > 40:
            print(f"  ... and {len(errors) - 40} more", file=sys.stderr)
        return 1
    total = sum(len(d["items"]) for d in loaded.values())
    print(f"PROGRAM OK: {total} пунктів по {len(loaded)} предметах.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
