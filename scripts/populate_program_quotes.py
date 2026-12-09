#!/usr/bin/env python3
"""Assign unique, verifiable, semantically aligned verbatim quotes (4..25 words) to NMT-2026 program items."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.check_program import BLACKLIST_PHRASES, _norm_text, _stems, validate_program  # noqa: E402

PROGRAM_DIR = ROOT / "data" / "program"
SOURCES_DIR = PROGRAM_DIR / "sources"

# Explicit curated quotes (all verified against sources/*.txt, 4..25 words, with stem overlap)
# Format: pid -> (quote, item_no, shared_reason_or_None)
CURATED: dict[str, tuple[str, str, str | None]] = {
    # Math: items with specific short/ambiguous lines in math.txt
    "math.p.1.01": ("Дійсні числа (натуральні, раціональні та ірраціональні), порівняння чисел та дії з ними", "1.1", "Один рядок програми об'єднує види дійсних чисел та дії з ними"),
    "math.p.1.03": ("знаходити найбільший спільний дільник та найменше спільне кратне двох чисел", "1.1", None),
    "math.p.1.04": ("виконувати дії з дійсними числами", "1.1", None),
    "math.p.1.05": ("перетворювати звичайний дріб у десятковий", "1.1", None),
    "math.p.1.06": ("перетворювати нескінченний періодичний дріб у звичайний", "1.1", None),
    "math.p.1.09": ("Дійсні числа (натуральні, раціональні та ірраціональні), порівняння чисел та дії з ними", "1.1", "Один рядок програми об'єднує види дійсних чисел та дії з ними"),
    "math.p.1.11": ("відношення, пропорції; основна властивість пропорції", "1.2", None),
    "math.p.1.15": ("формули скороченого множення; розклад многочлена на множники", "1.3", None),
    "math.p.1.16": ("означення дробового раціонального виразу", "1.3", None),
    "math.p.1.18": ("основні співвідношення між тригонометричними функціями одного аргументу; формули зведення", "1.3", None),
    "math.p.2.01": ("рівняння з однією змінною, означення кореня (розв'язку) рівняння з однією змінною", "2.1", None),
    "math.p.2.02": ("методи розв'язування найпростіших лінійних, квадратних", "2.1", None),
    "math.p.2.03": ("розв'язувати рівняння і нерівності першого та другого степенів", "2.1", None),
    "math.p.2.04": ("розкладання на множники, заміна змінної, застосування властивостей", "2.1", None),
    "math.p.2.05": ("правила виконання дій з дробовими раціональними виразами", "1.3", None),
    "math.p.2.06": ("розв'язувати ірраціональні рівняння й нерівності, а також їх системи", "2.1", None),
    "math.p.2.07": ("розв'язувати рівняння й нерівності, використовуючи означення та властивості модуля", "2.1", None),
    "math.p.2.08": ("методи розв'язування найпростіших раціональних, ірраціональних, показникових, логарифмічних, тригонометричних рівнянь", "2.1", "У програмі методи розв'язування показникових і тригонометричних рівнянь перелічені в одному пункті"),
    "math.p.2.09": ("розв'язувати найпростіші рівняння, що містять дробові раціональні, степеневі, показникові, логарифмічні та тригонометричні вирази", "2.1", None),
    "math.p.2.10": ("методи розв'язування найпростіших раціональних, ірраціональних, показникових, логарифмічних, тригонометричних рівнянь", "2.1", "У програмі методи розв'язування показникових і тригонометричних рівнянь перелічені в одному пункті"),
    "math.p.2.11": ("методи розв'язування найпростіших лінійних, квадратних, раціональних, показникових, логарифмічних нерівностей", "2.1", "У програмі методи розв'язування найпростіших нерівностей подано в одному пункті"),
    "math.p.2.12": ("методи розв'язування найпростіших лінійних, квадратних, раціональних, показникових, логарифмічних нерівностей", "2.1", "У програмі методи розв'язування найпростіших нерівностей подано в одному пункті"),
    "math.p.2.13": ("розв'язувати найпростіші нерівності, що містять степеневі, показникові, логарифмічні вирази", "2.1", None),
    "math.p.2.14": ("застосовувати рівняння, нерівності та системи рівнянь до розв'язування текстових задач", "2.1", None),
    "math.p.3.06": ("будувати графіки лінійних, квадратних, степеневих, показникових, логарифмічних та тригонометричних функцій", "3.2", "У програмі побудова графіків елементарних функцій задана єдиним переліком"),
    "math.p.3.07": ("будувати графіки лінійних, квадратних, степеневих, показникових, логарифмічних та тригонометричних функцій", "3.2", "У програмі побудова графіків елементарних функцій задана єдиним переліком"),
    "math.p.3.08": ("Лінійні, квадратні, степеневі, показникові, логарифмічні та тригонометричні функції, їхні основні властивості", "3.2", "У програмі перелік елементарних функцій подано в заголовку теми"),
    "math.p.3.09": ("Лінійні, квадратні, степеневі, показникові, логарифмічні та тригонометричні функції, їхні основні властивості", "3.2", "У програмі перелік елементарних функцій подано в заголовку теми"),
    "math.p.3.10": ("означення та властивості логарифма; основна логарифмічна тотожність", "1.3", None),
    "math.p.3.11": ("основні співвідношення між тригонометричними функціями одного аргументу", "1.3", None),
    "math.p.3.12": ("формули n-го члена арифметичної та геометричної прогресій", "3.1", "У програмі обидві прогресії об'єднано в одній темі"),
    "math.p.3.13": ("формули n-го члена арифметичної та геометричної прогресій", "3.1", "У програмі обидві прогресії об'єднано в одній темі"),
    "math.p.3.14": ("таблиця похідних функцій; правила знаходження похідної суми, добутку, частки двох функцій", "3.3", None),
    "math.p.3.15": ("знаходити кутовий коефіцієнт і кут нахилу дотичної до графіка функції в даній точці", "3.3", None),
    "math.p.3.16": ("достатня умова зростання (спадання) функції на проміжку; екстремуми функції", "3.4", None),
    "math.p.3.17": ("означення первісної функції, визначеного інтеграла, криволінійної трапеції", "3.5", None),
    "math.p.4.01": ("розв'язувати задачі, використовуючи перестановки, комбінації, розміщення (без повторень), комбінаторні правила суми та добутку", "4.1", None),
    "math.p.4.02": ("означення перестановки, комбінації, розміщення (без повторень)", "4.1", "Один пункт програми визначає перестановки, комбінації та розміщення"),
    "math.p.4.03": ("означення перестановки, комбінації, розміщення (без повторень)", "4.1", "Один пункт програми визначає перестановки, комбінації та розміщення"),
    "math.p.4.05": ("обчислювати ймовірності випадкових подій, користуючись означенням і комбінаторними схемами", "4.1", None),
    "math.p.5.02": ("теорема про суму кутів трикутника", "5.3", None),
    "math.p.5.04": ("співвідношення між сторонами й кутами прямокутного трикутника", "5.3", None),
    "math.p.5.05": ("теорема синусів; - теорема косинусів; - подібні трикутники", "5.3", None),
    "math.p.5.06": ("подібні трикутники, ознаки подібності трикутників", "5.3", None),
    "math.p.5.10": ("формули для обчислення площ трикутника, паралелограма, ромба, квадрата, трапеції", "5.6", None),
    "math.p.5.14": ("основні види та зміст геометричних переміщень на площині", "5.8", None),
    # Ukrainian: specific quotes
    "ukr.p.1.02": ("Основні випадки уподібнення приголосних звуків", "1", None),
    "ukr.p.1.08": ("Найпоширеніші випадки чергування голосних і приголосних звуків", "1", None),
    # History topics where OCR dropped section number in history.txt
    "hist.p.17.events": ("Піднесення української культури. Розвиток освіти, науки, літератури", "17", None),
    "hist.p.17.people": ("характеризувати основні культурні явища, процеси другої половини XIX- початку XX ст.", "17", None),
    "hist.p.18.events": ("Утворення монополістичних об'єднань в Україні. Земельна реформа Петра Столипіна та її вплив на Україну", "18", None),
    "hist.p.18.people": ("1900 р .- створення Революційної української партії (РУП); 1908 р .- створення Товариства українських поступовців", "18", None),
    "hist.p.21.events": ("березень 1917 р. утворення Української Центральної Ради (УЦР); квітень 1917 р. - Всеукраїнський національний конгрес", "21", None),
    "hist.p.22.events": ("29 квітня 1918р.- державний переворот і прихід до влади Павла Скоропадського", "22", None),
    "hist.p.27.events": ("значення понять і термінів: «відбудова», «операція “Вісла”», «операція “Захід”», «ждановщина», «лисенківщина», «космополітизм», «холодна війна»", "27", "У темі 27 слово «відбудова» міститься в одному спільному переліку понять і термінів"),
    "hist.p.27.people": ("значення понять і термінів: «відбудова», «операція “Вісла”», «операція “Захід”», «ждановщина», «лисенківщина», «космополітизм», «холодна війна»", "27", "У темі 27 слово «відбудова» міститься в одному спільному переліку понять і термінів"),
    "hist.p.30.events": ("пояснювати причини розпаду СРСР і його наслідки для державотворення в Україні", "30", None),
    "hist.p.30.people": ("24 серпня 1991 р. - ухвалення Верховною Радою УРСР Акта проголошення незалежності України", "30", None),
    "ukr.p.1.09": ("Правила вживання апострофа. Подвоєння букв", "1", None),
    "ukr.p.1.13": ("Правопис великої літери. Лапки у власних назвах", "1", None),
    "ukr.p.2.02": ("Багатозначні й однозначні слова. Пряме та переносне значення слова", "2", None),
    "ukr.p.2.04": ("невиправдане повторення слів (тавтологія)", "2", None),
    "ukr.p.2.06": ("Поняття про фразеологізми, їхнє лексичне значення", "2", None),
    "ukr.p.3.01": ("Визначати значущі частини й закінчення в словах", "3", None),
    "ukr.p.3.02": ("Будова слова. Спільнокореневі слова й форми того самого слова", "3", None),
    "ukr.p.4.01": ("Самостійні та службові частини мови", "4", None),
    "ukr.p.5.01": ("Підрядний і сурядний зв'язок між словами у словосполученні", "5.1", None),
    "ukr.p.5.02": ("Підмет і присудок як головні члени двоскладного речення", "5.2", None),
    "ukr.p.7.02": ("Давня українська література Загальна характеристика календарно-обрядових", "Література 2", None),
    # English: clean quotes
    "eng.p.1.01": ("читати і розуміти автентичні тексти різних жанрів і видів", "Пояснювальна записка", "Читання автентичних текстів із різним рівнем розуміння змісту"),
    "eng.p.1.02": ("читати і розуміти автентичні тексти різних жанрів і видів із різним рівнем розуміння змісту", "Пояснювальна записка", None),
    "eng.p.1.03": ("читати і розуміти автентичні тексти різних жанрів і видів", "Пояснювальна записка", "Читання автентичних текстів із різним рівнем розуміння змісту"),
    "eng.p.1.05": ("навколишнє середовище, охорона довкілля", "Додаток 1", None),
    "eng.p.1.06": ("Шкільне життя та освіта шкільні меблі, класна кімната", "Додаток 1", None),
    "eng.p.2.19": ("basic connectors but/and/or' because for causes and reasons", "Додаток 2", None),
}

# Items genuinely NOT explicitly formulated in the downloaded source texts -> uncertain: true
UNCERTAIN_IDS = {"ukr.p.3.03", "ukr.p.6.02", "eng.p.2.07", "eng.p.2.22"}


def load_source_lines(subj: str) -> tuple[str, list[str]]:
    raw = (SOURCES_DIR / f"{subj}.txt").read_text(encoding="utf-8")
    body_lines = [ln for ln in raw.splitlines() if not ln.strip().startswith("#")]
    clean_raw = "\n".join(body_lines)
    src_norm = _norm_text(clean_raw)
    # Split into candidate clauses
    parts = re.split(r"[\n;•]+|\.\s+", clean_raw)
    cands = []
    for p in parts:
        np = _norm_text(p).strip(" -–—.,:")
        ws = np.split()
        if 4 <= len(ws) <= 25 and not any(bp in np for bp in BLACKLIST_PHRASES):
            cands.append((p.strip(" -–—\t\r\n"), np))
    return src_norm, cands


def history_blocks(src_raw: str) -> dict[int, list[str]]:
    body = "\n".join(ln for ln in src_raw.splitlines() if not ln.strip().startswith("#"))
    flat = re.sub(r"\s+", " ", body).strip()
    # Find numbered topics "2. Стародавня..." .. "32. Творення..."
    blocks: dict[int, list[str]] = {}
    markers: list[tuple[int, int]] = []
    # Topic 1 starts at "Вступ до історії України"
    m1 = re.search(r"Вступ до історії України", flat)
    if m1:
        markers.append((1, m1.start()))
    for num in range(2, 33):
        m = re.search(rf"(?<!\d){num}\.\s+[А-ЯІЇЄҐ]", flat)
        if m:
            markers.append((num, m.start()))
    markers.sort(key=lambda x: x[1])
    for i, (num, start) in enumerate(markers):
        end = markers[i + 1][1] if i + 1 < len(markers) else len(flat)
        chunk = flat[start:end]
        # split into clauses of 4..24 words
        parts = re.split(r"[;•]+|\.\s+", chunk)
        cands = []
        for p in parts:
            np = _norm_text(p).strip(" -–—.,:")
            ws = np.split()
            if 4 <= len(ws) <= 24 and not any(bp in np for bp in BLACKLIST_PHRASES):
                cands.append(p.strip(" -–—.,:"))
        blocks[num] = cands
    return blocks


def main() -> int:
    for subj in ("math", "ukrainian", "history", "english"):
        prog_path = PROGRAM_DIR / f"nmt2026_{subj}.json"
        data = json.loads(prog_path.read_text(encoding="utf-8"))
        src_raw = (SOURCES_DIR / f"{subj}.txt").read_text(encoding="utf-8")
        src_norm, cands = load_source_lines(subj)
        hist_b = history_blocks(src_raw) if subj == "history" else {}

        used_quotes: set[str] = set()
        for idx, it in enumerate(data["items"], 1):
            pid = it["id"]
            if pid in UNCERTAIN_IDS:
                it["uncertain"] = True
                it["quote"] = ""
                it.pop("quote_shared_reason", None)
                continue
            it.pop("uncertain", None)
            it.pop("quote_shared_reason", None)

            if pid in CURATED:
                q, item_no, reason = CURATED[pid]
                if _norm_text(q) in src_norm and (_stems(q) & _stems(it["title"])):
                    it["quote"] = q
                    it["source"]["item_no"] = item_no
                    if reason:
                        it["quote_shared_reason"] = reason
                    used_quotes.add(_norm_text(q))
                    continue

            t_stems = _stems(it["title"])
            if subj == "history":
                m_num = re.search(r"hist\.p\.(\d+)\.", pid)
                tnum = int(m_num.group(1)) if m_num else 0
                pool = hist_b.get(tnum, [])
                # Prefer unique quote in this topic block with stem overlap
                chosen = None
                for c in pool:
                    nc = _norm_text(c)
                    if nc in used_quotes:
                        continue
                    if _stems(c) & t_stems:
                        chosen = c
                        break
                if not chosen:
                    # Fallback: allow sharing within the same topic if needed, or mark uncertain
                    for c in pool:
                        if _stems(c) & t_stems:
                            chosen = c
                            it["quote_shared_reason"] = f"Події та персоналії Теми {tnum} у програмі об'єднано в межах одного блоку"
                            break
                if chosen:
                    it["quote"] = chosen
                    it["source"]["item_no"] = str(tnum)
                    used_quotes.add(_norm_text(chosen))
                else:
                    it["uncertain"] = True
                    it["quote"] = ""
                continue

            # For math / ukrainian / english: check existing quote first if it passes
            cur_q = str(it.get("quote") or "").strip()
            cur_nq = _norm_text(cur_q)
            if (
                cur_q
                and 4 <= len(cur_q.split()) <= 25
                and not any(bp in cur_nq for bp in BLACKLIST_PHRASES)
                and cur_nq in src_norm
                and (_stems(cur_q) & t_stems)
                and cur_nq not in used_quotes
            ):
                used_quotes.add(cur_nq)
                continue

            # Search cands for best unused match with stem overlap
            best = None
            best_score = 0
            for raw_c, nc in cands:
                if nc in used_quotes:
                    continue
                overlap = len(_stems(raw_c) & t_stems)
                if overlap > best_score:
                    best_score = overlap
                    best = raw_c
            if best:
                it["quote"] = best
                used_quotes.add(_norm_text(best))
            else:
                it["uncertain"] = True
                it["quote"] = ""

        prog_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    loaded, errors = validate_program()
    for subj in ("math", "ukrainian", "history", "english"):
        items = loaded[subj]["items"]
        unc = [it["id"] for it in items if it.get("uncertain")]
        print(f"{subj}: total={len(items)}, uncertain={len(unc)} {unc}")
    if errors:
        print("REMAINING ERRORS:", len(errors))
        for e in errors[:25]:
            print(" ", e)
        return 1
    print("ALL 233 ITEMS PASSED STRICT VALIDATION!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
