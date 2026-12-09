#!/usr/bin/env python3
"""Formal NMT-2026 program coverage via skills & anti-double-counting (max 2 items/question)."""
from __future__ import annotations

import argparse
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.sample_content import collect  # noqa: E402
from scripts.find_item_defects import check as check_item_defects  # noqa: E402

PROGRAM_DIR = ROOT / "data" / "program"
OUT_MD = ROOT / "docs" / "program" / "COVERAGE_2026.md"
OUT_JSON = ROOT / "docs" / "program" / "coverage_2026.json"
SUBJECTS = ("math", "ukrainian", "history", "english")


def _course_lesson_exists(subject: str, lid: str) -> bool:
    return (ROOT / "data" / "course" / subject / f"{lid}.json").is_file()


def _ref_sections(subject: str) -> list[dict]:
    p = ROOT / "data" / "reference" / f"{subject}.json"
    if not p.is_file():
        return []
    d = json.loads(p.read_text(encoding="utf-8"))
    return [sec for sec in d.get("sections", []) if isinstance(sec, dict)]


def _has_reference(ref_kws: list[str], ref_sections: list[dict]) -> bool:
    if not ref_kws:
        return False
    norm = lambda s: s.lower().replace("’", "'").replace("ʼ", "'")
    kws = tuple(norm(k) for k in ref_kws)
    for sec in ref_sections:
        blob = norm(" ".join([
            str(sec.get("topic") or ""),
            str(sec.get("title") or ""),
            " ".join(str(t) for t in sec.get("skill_tags", [])),
        ]))
        if any(kw in blob for kw in kws):
            return True
    return False


def _official_questions(subject: str) -> list[dict]:
    out = []
    for p in sorted((ROOT / "data" / "official" / subject).glob("*.json")):
        if p.name == "index.json":
            continue
        d = json.loads(p.read_text(encoding="utf-8"))
        for q in d.get("questions", d.get("items", [])):
            if isinstance(q, dict):
                out.append(q)
    return out


def _resolve_mapping(mapping: dict, pid: str) -> dict:
    """Resolve mapping entry even if key uses 1.1 vs 1.01 or omits .events/.people suffix."""
    if pid in mapping:
        return mapping[pid]
    alt = re.sub(r"\.0(\d)(?=\.|$)", r".\1", pid)
    if alt in mapping:
        return mapping[alt]
    alt_pad = re.sub(r"\.(\d)(?=\.|$)", r".0\1", pid)
    if alt_pad in mapping:
        return mapping[alt_pad]
    if pid.endswith((".events", ".people")):
        base = pid.rsplit(".", 1)[0]
        if base in mapping:
            return mapping[base]
    return {}


_HIST_PERIODS_CACHE: dict[str, dict] | None = None


def _hist_periods() -> dict[str, dict]:
    global _HIST_PERIODS_CACHE
    if _HIST_PERIODS_CACHE is None:
        p = PROGRAM_DIR / "history_periods.json"
        _HIST_PERIODS_CACHE = json.loads(p.read_text(encoding="utf-8")).get("periods", {}) if p.is_file() else {}
    return _HIST_PERIODS_CACHE


_MONTH_PATTERNS: list[tuple[str, int]] = [
    (r"січ(?:ень|ня|ні|нем)", 1),
    (r"лют(?:ий|ого|ому|им)", 2),
    (r"берез(?:ень|ня|ні|нем)", 3),
    (r"квіт(?:ень|ня|ні|нем)", 4),
    (r"трав(?:ень|ня|ні|нем)", 5),
    (r"черв(?:ень|ня|ні|нем)", 6),
    (r"лип(?:ень|ня|ні|нем)", 7),
    (r"серп(?:ень|ня|ні|нем)", 8),
    (r"верес(?:ень|ня|ні|нем)", 9),
    (r"жовт(?:ень|ня|ні|нем)", 10),
    (r"листопад(?:а|і|ом)?", 11),
    (r"груд(?:ень|ня|ні|нем)", 12),
]

HIST_TAG_PERIODS: dict[str, tuple[int, int]] = {
    "ancient": (-5000, 500),
    "greek_colonies": (-700, 400),
    "kyivan_rus": (860, 1200),
    "galicia_volhynia": (1199, 1349),
    "golden_horde": (1223, 1362),
    "cossack_state": (1648, 1764),
    "unr": (1917, 1921),
    "nep": (1921, 1928),
    "stalinism": (1929, 1953),
    "postwar_ukraine": (1945, 1953),
    "hist.thaw_sixtiers": (1953, 1964),
    "thaw_sixtiers": (1953, 1964),
    "independent_ukraine": (1991, 2026),
}

_ROMAN_VAL = {"I": 1, "V": 5, "X": 10}


def _roman_to_int(s: str) -> int | None:
    if not s or any(ch not in _ROMAN_VAL for ch in s):
        return None
    total = 0
    prev = 0
    for ch in reversed(s):
        v = _ROMAN_VAL[ch]
        total += -v if v < prev else v
        prev = v
    return total if 1 <= total <= 21 else None


def _ym(y: int, m: int) -> int:
    return y * 12 + m


def _extract_dates_from_text(text: str) -> list[tuple[int, int]]:
    """Extract (start_ym, end_ym) intervals from a Ukrainian historical text snippet."""
    # Normalize Cyrillic lookalikes in Roman numerals (Х -> X, І -> I)
    norm_roman = re.sub(
        r"\b([IVXХІ]{1,6})\s*(?=ст\b|столітт)",
        lambda m: m.group(0).replace("Х", "X").replace("І", "I"),
        text,
    )
    text_low = norm_roman.lower()
    ranges: list[tuple[int, int]] = []

    # Month + year pairs (e.g. "у березні 1991 р.", "липень 1918", "24 серпня 1991")
    month_re = "|".join(f"(?P<m{idx}>{pat})" for idx, (pat, _) in enumerate(_MONTH_PATTERNS))
    month_year_spans: list[tuple[int, int]] = []
    for m in re.finditer(rf"(?:{month_re})\s+(\d{{4}})\s*(?:р\.|року|рр\.|(?![\d]))", text_low):
        y = int(m.groups()[-1])
        if not (800 <= y <= 2026):
            continue
        mon = next(val for idx, (_, val) in enumerate(_MONTH_PATTERNS) if m.group(f"m{idx}"))
        ranges.append((_ym(y, mon), _ym(y, mon)))
        month_year_spans.append((m.start(), m.end()))

    # Year or year-range (e.g. 1937–1938 рр., 1648 р.)
    for m in re.finditer(r"(?<!\d)(\d{3,4})(?:\s*[–\-—]\s*(\d{2,4}))?\s*(?:р\.|рр\.|роц|року|роки|років)", norm_roman):
        if any(s <= m.start() < e for s, e in month_year_spans):
            continue
        y1 = int(m.group(1))
        if not (100 <= y1 <= 2026):
            continue
        if "до н. е." in text_low[m.end():m.end() + 12]:
            y1 = -y1
        if m.group(2):
            y2_raw = m.group(2)
            y2 = int(y2_raw) if len(y2_raw) >= 3 else int(str(abs(y1))[:2] + y2_raw)
            if y1 < 0:
                y2 = -y2
            lo, hi = min(y1, y2), max(y1, y2)
            ranges.append((_ym(lo, 1), _ym(hi, 12)))
        else:
            # Narrow 1918 Hetmanate references to Apr–Dec 1918 if month not specified
            if y1 == 1918 and re.search(r"гетьманат|скоропадськ", text_low):
                ranges.append((_ym(1918, 4), _ym(1918, 12)))
            else:
                ranges.append((_ym(y1, 1), _ym(y1, 12)))

    # Decade forms (e.g. 1920-х рр.)
    for m in re.finditer(r"\b(\d{4})-(?:х|ті|тих|х\s+рр)\b", norm_roman):
        y1 = int(m.group(1))
        if 1000 <= y1 <= 2020:
            ranges.append((_ym(y1, 1), _ym(y1 + 9, 12)))

    # Centuries (with optional half: "перша/друга половина XVIII ст.")
    for m in re.finditer(
        r"(?:(перш[аоїу]|друг[аоїу])\s+половин[аиі]\s+)?\b([IVX]{1,5})\s*(?:ст\.?|столітт[яі]?)(?:\s*(до\s+н\.?\s*е\.?))?",
        norm_roman,
        flags=re.IGNORECASE,
    ):
        c = _roman_to_int(m.group(2).upper())
        if c:
            if m.group(3):
                ranges.append((_ym(-c * 100, 1), _ym(-(c - 1) * 100 - 1, 12)))
            else:
                y_start = (c - 1) * 100 + 1
                y_end = c * 100
                half = (m.group(1) or "").lower()
                if half.startswith("перш"):
                    y_end = y_start + 49
                elif half.startswith("друг"):
                    y_start = y_start + 50
                ranges.append((_ym(y_start, 1), _ym(y_end, 12)))

    if re.search(r"до\s+н\.?\s*е\.?", text_low) and not ranges:
        ranges.append((_ym(-5000, 1), _ym(-1, 12)))
    return ranges


def _extract_history_dates(q: dict) -> list[tuple[int, int]]:
    """Prefer dates in prompt + explanation.answer so wrong distractors do not widen the period."""
    exp = q.get("explanation")
    exp_answer = exp.get("answer") if isinstance(exp, dict) else (exp or "")
    exp_idea = exp.get("idea") if isinstance(exp, dict) else ""
    exp_steps = " ".join(str(s) for s in (exp.get("steps") or [])) if isinstance(exp, dict) else ""

    primary = _extract_dates_from_text(f"{q.get('prompt') or ''} {exp_answer or ''}")
    if primary:
        return primary
    return _extract_dates_from_text(f"{exp_idea or ''} {exp_steps} {' '.join(str(c) for c in (q.get('choices') or []))}")


def _history_period_ok(pid: str, q: dict, explicit: bool = False) -> bool:
    """`explicit`: the item names this program point in its own `skills`. Then a missing date is
    not a reason to reject it (the author placed it), but dates that contradict the period still are."""
    parts = pid.split(".")
    if len(parts) < 4:
        return True
    num, kind = parts[2], parts[3]
    p_info = _hist_periods().get(pid) or {}
    sy, sm, ey, em = p_info.get("start_year"), p_info.get("start_month"), p_info.get("end_year"), p_info.get("end_month")

    prompt = str(q.get("prompt") or "")
    choices_txt = " ".join(str(c) for c in (q.get("choices") or []))
    text_low = f"{prompt} {choices_txt}".lower()

    if kind == "people":
        is_people = (
            q.get("topic") == "hist.people"
            or "people" in (q.get("skills") or [])
            or "people" in (q.get("skill_tags") or [])
            or bool(re.search(r"(?:\bхто\b|постат|діяч|княз|гетьман|отаман|поет|письменник|художник|архітектор|митрополит|президент|керівник|композитор|учен|філософ|автор|генерал|провідник|цар\w*|вожд|правител|археолог|історик|меценат|колекціонер|командувач)", text_low))
        )
        if not is_people:
            return False

    tags = {str(t).lower() for t in (q.get("skill_tags") or []) + (q.get("skills") or [])}
    ym_ranges = _extract_history_dates(q)

    if num == "01":
        if ym_ranges and not any(w in text_low for w in ("наука", "археолог", "хронолог", "столітт", "історіограф", "джерел")):
            return False
        if not explicit and tags & set(HIST_TAG_PERIODS) - {"ancient"}:
            return False
        return True

    # Strict rule (Session 78): if no year/date found in prompt/choices/explanation, do not match *.events / *.people
    if not ym_ranges:
        return explicit

    if sy is not None and ey is not None:
        p_lo = _ym(sy, sm or 1)
        p_hi = _ym(ey, em or 12)
        if num == "04":
            # Exclude pure XII-century Rus fragmentation (1101..1200) unless 1199 is explicitly named
            filtered = [r for r in ym_ranges if not (r == (_ym(1101, 1), _ym(1200, 12)))]
            if not filtered or not any(max(y1, p_lo) <= min(y2, p_hi) for y1, y2 in filtered):
                return False
        else:
            if not any(max(y1, p_lo) <= min(y2, p_hi) for y1, y2 in ym_ranges):
                return False
        for tag in tags:
            if tag in HIST_TAG_PERIODS:
                t1, t2 = HIST_TAG_PERIODS[tag]
                if max(_ym(t1, 1), p_lo) > min(_ym(t2, 12), p_hi):
                    return False
        if ("античн" in text_low or "грецьк" in text_low) and sy > 500:
            return False
    return True


def _math_type_ok(pid: str, q: dict) -> bool:
    """Ensure math task structure (equation vs inequality, abs, exp/log, quadratic, circle vs triangle) matches."""
    prompt = str(q.get("prompt") or "")
    p_low = prompt.lower()
    raw_ineq = bool(re.search(r"(?:<=|>=|\\le|\\ge|\\leq|\\geq|≤|≥|<|>|нерівн)", p_low))
    is_explicit_eq = ("рівнян" in p_low and "нерівн" not in p_low) or (
        "=" in p_low and not re.search(r"(?:<=|>=|\\le|\\ge|\\leq|\\geq|≤|≥|<|>)", p_low)
    )
    has_ineq = raw_ineq and not is_explicit_eq
    has_mod = bool(re.search(r"(?:\|[^|]+\||модул)", p_low))
    has_exp = bool(re.search(r"(?:\^[a-z({]|показников)", p_low))
    has_log = bool(re.search(r"(?:\\log|\\ln|\\lg|логарифм)", p_low))
    has_quad = bool(re.search(r"(?:x\^2|квадратн|дискримінант|вієт|\(x\s*[+-])", p_low))
    is_circle_angle_arc = bool(re.search(r"(?:вписан\w*\s+кут|центральн\w*\s+кут|довжин\w*\s+дуг|хорд|дотичн)", p_low)) and "трикутник" not in p_low

    if pid in ("math.p.2.11", "math.p.2.12", "math.p.2.13"):
        if not has_ineq:
            return False
    if pid in ("math.p.2.01", "math.p.2.02", "math.p.2.03", "math.p.2.04", "math.p.2.05", "math.p.2.06", "math.p.2.07", "math.p.2.08", "math.p.2.09", "math.p.2.10"):
        if has_ineq:
            return False
    if pid in ("math.p.1.10", "math.p.2.07"):
        if not has_mod:
            return False
    if pid == "math.p.2.11":
        if has_exp or has_log or has_quad or has_mod:
            return False
    if pid == "math.p.2.12":
        if has_exp or has_log:
            return False
        if has_mod and not has_quad:
            return False
    if pid == "math.p.2.13":
        if not (has_exp or has_log):
            return False
    if pid in ("math.p.5.01", "math.p.5.02", "math.p.5.03"):
        if is_circle_angle_arc:
            return False
    return True


_UKR_TASK_RULES: dict[str, dict[str, str]] = {
    "ukr.p.1.02": {"require": r"(?:вимов|дзвінк|глух|тверд|м’як|приголосн|голосн|\[ґ\]|ґ\b|шипляч|сонорн)", "forbid": r"(?:наголос|наголошен)"},
    "ukr.p.1.03": {"require": r"(?:наголос|наголошен)", "forbid": r"(?:вимов|\[ґ\]|апостроф)"},
    "ukr.p.1.07": {"require": r"(?:о,\s*е|о\s*[—\-]\s*і|е\s*[—\-]\s*і|відкрит\w*\s+і\s+закрит|закрит\w*\s+склад|чергуван\w*\s+голосн)", "forbid": r"(?:приголосн|г\s*/\s*з|к\s*/\s*ц|х\s*/\s*с|г,\s*к,\s*х|уподібнен)"},
    "ukr.p.1.08": {"require": r"(?:приголосн|г\s*/\s*з|к\s*/\s*ц|х\s*/\s*с|г,\s*к,\s*х|словозмін|словотворен)", "forbid": r"(?:о,\s*е\s+з\s+і|(?<![а-яіїєґ])голосн)"},  # «голосн» not inside «приголосн»
    "ukr.p.1.09": {"require": r"апостроф", "forbid": ""},
    "ukr.p.1.12": {"require": r"(?:іншомовн|иншомовн)", "forbid": r"(?:апостроф|подвоєн|велик)"},
    "ukr.p.3.05": {"require": "", "forbid": r"(?:дієсл|дієсловах|-и-/-і-|-ува-|-юва-|-ова-)"},
    "ukr.p.4.01": {"require": r"(?:рід|роду|чоловіч|жіноч|середн|спільного роду|незмінюван)", "forbid": r"(?:лише форму множини|тільки форму множини|лише в множині|pluralia)"},
    "ukr.p.4.02": {"require": r"(?:відмін|групи|групу)", "forbid": r"(?:лише форму множини|тільки форму множини)"},
}


def _ukr_type_ok(pid: str, q: dict) -> bool:
    """Match Ukrainian item by what the task actually tests (task signature), not broad chapter."""
    rule = _UKR_TASK_RULES.get(pid)
    if not rule:
        return True
    p_low = str(q.get("prompt") or "").lower()
    if rule["forbid"] and re.search(rule["forbid"], p_low):
        return False
    if rule["require"] and not re.search(rule["require"], p_low):
        return False
    return True


def _broad_skills(mapping: dict) -> set[str]:
    cnt: Counter[str] = Counter()
    for entry in mapping.values():
        for s in entry.get("skill_ids") or []:
            cnt[s] += 1
    return {s for s, c in cnt.items() if c > 3}


def _match_score(q: dict, mapping_entry: dict, pid: str = "", broad_skills: set[str] | None = None) -> int:
    choices_txt = " ".join(str(c) for c in (q.get("choices") or []))
    blob = f"{q.get('prompt') or ''} {choices_txt}".lower()

    excl = [k.lower() for k in mapping_entry.get("exclude_keywords") or []]
    if excl and any(k in blob for k in excl):
        return 0

    q_skills = set(q.get("skills") or [])
    if pid.startswith("hist.p.") and not _history_period_ok(pid, q, explicit=pid in q_skills):
        return 0
    if pid.startswith("math.p.") and not _math_type_ok(pid, q):
        return 0
    if pid.startswith("ukr.p.") and not _ukr_type_ok(pid, q):
        return 0

    if pid and pid in q_skills:
        return 100
    m_skills = set(mapping_entry.get("skill_ids") or [])
    shared = q_skills & m_skills
    if not shared:
        return 0
    kws = [k.lower() for k in mapping_entry.get("prompt_keywords") or []]
    if kws:
        if not any(re.search(r"(?<![а-яіїєґa-z])" + re.escape(kw), blob) for kw in kws):
            return 0
        return 2 + len(shared)
    if broad_skills and shared.issubset(broad_skills):
        return 0
    return 10 + len(shared)


def _assign_questions_capped(questions: list[dict], prog_items: list[dict], mapping: dict, cap: int = 2) -> dict[str, list[dict]]:
    """Each question covers at most `cap` program items (Section B rule 2)."""
    broad = _broad_skills(mapping)
    assigned: dict[str, list[dict]] = {it["id"]: [] for it in prog_items}
    for q in questions:
        matches = []
        for it in prog_items:
            m = _resolve_mapping(mapping, it["id"])
            sc = _match_score(q, m, it["id"], broad)
            if sc > 0:
                matches.append((sc, it["id"]))
        matches.sort(key=lambda x: (-x[0], x[1]))
        for _, pid in matches[:cap]:
            assigned[pid].append(q)
    return assigned


def compute_coverage(audit_seed: int = 2026) -> dict:
    mapping = json.loads((PROGRAM_DIR / "mapping_2026.json").read_text(encoding="utf-8"))["mappings"]
    visible = collect()
    clean_by_subj: dict[str, list[dict]] = {s: [] for s in SUBJECTS}
    for subj, src, q in visible:
        if subj not in clean_by_subj:
            continue
        if check_item_defects(subj, q):
            continue
        purposes = q.get("purposes") or ["practice"]
        if any(p in purposes for p in ("practice", "extra_practice", "exam", "diagnostic")):
            clean_by_subj[subj].append(q)

    rng = random.Random(audit_seed)
    rows = []
    summary = {}
    audit_samples = []

    for subject in SUBJECTS:
        prog = json.loads((PROGRAM_DIR / f"nmt2026_{subject}.json").read_text(encoding="utf-8"))
        nmt_items = [it for it in prog["items"] if it.get("in_nmt_2026") and not it.get("uncertain")]
        ref_sections = _ref_sections(subject)
        off_qs = _official_questions(subject)

        clean_assigned = _assign_questions_capped(clean_by_subj[subject], nmt_items, mapping, cap=2)
        off_assigned = _assign_questions_capped(off_qs, nmt_items, mapping, cap=2)
        counts = Counter()

        for item in nmt_items:
            pid = item["id"]
            m = mapping.get(pid, {})
            lesson_ids = [lid for lid in m.get("lesson_ids", []) if _course_lesson_exists(subject, lid)]
            matched_qs = clean_assigned.get(pid, [])
            clean_tasks = len(matched_qs)
            official_hits = len(off_assigned.get(pid, []))
            needed_tasks = 15 if official_hits > 0 else 8
            has_lesson = len(lesson_ids) >= 1
            has_tasks = clean_tasks >= needed_tasks
            ref_req = bool(m.get("reference_required", False))
            has_ref = (not ref_req) or _has_reference(m.get("reference_keywords", []), ref_sections)

            if has_lesson and has_tasks and has_ref:
                status = "covered"
            elif has_lesson or clean_tasks > 0 or (ref_req and has_ref):
                status = "partial"
            else:
                status = "uncovered"
            counts[status] += 1
            rows.append({
                "id": pid,
                "subject": subject,
                "section": item["section"],
                "title": item["title"],
                "status": status,
                "lessons": len(lesson_ids),
                "clean_tasks": clean_tasks,
                "needed_tasks": needed_tasks,
                "official_hits": official_hits,
                "has_ref": has_ref,
                "skill_ids": m.get("skill_ids", []),
            })
            if status == "covered" and matched_qs:
                sample = rng.sample(matched_qs, min(3, len(matched_qs)))
                audit_samples.append({
                    "id": pid,
                    "subject": subject,
                    "title": item["title"],
                    "samples": [{"qid": s.get("id"), "skills": s.get("skills", []), "prompt": str(s.get("prompt", ""))[:110]} for s in sample],
                })

        total = len(nmt_items)
        summary[subject] = {
            "total_all": len(prog["items"]),
            "total": total,
            "covered": counts["covered"],
            "partial": counts["partial"],
            "uncovered": counts["uncovered"],
            "covered_pct": round(100 * counts["covered"] / max(1, total), 1),
        }

    status_rank = {"uncovered": 0, "partial": 1, "covered": 2}
    gaps = sorted(rows, key=lambda r: (status_rank[r["status"]], -r["official_hits"], r["clean_tasks"], r["id"]))
    return {
        "summary": summary,
        "items": rows,
        "top_gaps": [g for g in gaps if g["status"] != "covered"][:30],
        "audit_samples": audit_samples,
    }


def write_reports(report: dict) -> None:
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    lines = [
        "# Покриття програми НМТ-2026 (елементарний аудит без подвійного обліку)",
        "",
        "Рахуються **лише пункти з `in_nmt_2026: true`**. Кожне завдання зараховується **максимум до 2 пунктів** через `skill_ids`.",
        "",
        "## Зведення за предметами",
        "",
        "| Предмет | Усього (НМТ-2026) | Покрито | Частково | Не покрито | % покриття |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for subj, s in report["summary"].items():
        lines.append(f"| {subj} | {s['total']} | {s['covered']} | {s['partial']} | {s['uncovered']} | {s['covered_pct']}% |")

    lines.extend([
        "",
        "## Топ-30 пріоритетних прогалин",
        "",
        "| # | ID | Предмет | Статус | Уроків | Завдань (потрібно) | Офіційних | Довідник | Назва |",
        "|---:|---|---|---|---:|---:|---:|---|---|",
    ])
    for idx, g in enumerate(report["top_gaps"], 1):
        lines.append(
            f"| {idx} | `{g['id']}` | {g['subject']} | {g['status']} | {g['lessons']} | {g['clean_tasks']} ({g['needed_tasks']}) | {g['official_hits']} | {'так' if g['has_ref'] else 'ні'} | {g['title']} |"
        )
    OUT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--audit-sample", action="store_true", help="Print 3 random questions per covered item")
    ap.add_argument("--all-covered", action="store_true", help="Write all covered sample pairs to docs/program/MAPPING_AUDIT.csv")
    ap.add_argument("--audit-seed", type=int, default=2026, help="Random seed for sample audit")
    args = ap.parse_args()
    report = compute_coverage(audit_seed=args.audit_seed)
    write_reports(report)
    for subj, s in report["summary"].items():
        print(f"  {subj}: covered={s['covered']}/{s['total']} ({s['covered_pct']}%), partial={s['partial']}, uncovered={s['uncovered']}")
    if args.audit_sample:
        rows = report["audit_samples"] if args.all_covered else report["audit_samples"][:15]
        print(f"\nAudit samples ({len(rows)} covered items, seed={args.audit_seed}):")
        if args.all_covered:
            import csv
            audit_csv = ROOT / "docs" / "program" / "MAPPING_AUDIT.csv"
            with audit_csv.open("w", encoding="utf-8", newline="") as f:
                w = csv.writer(f)
                w.writerow(["program_id", "program_title", "qid", "skills", "prompt_prefix"])
                for row in rows:
                    for s in row["samples"]:
                        w.writerow([row["id"], row["title"], s["qid"], "|".join(s["skills"]), s["prompt"]])
            print(f"Wrote {audit_csv}")
        else:
            for row in rows:
                print(f"  [{row['id']}] {row['title']}")
                for s in row["samples"]:
                    print(f"    - {s['qid']} {s['skills']}: {s['prompt']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
