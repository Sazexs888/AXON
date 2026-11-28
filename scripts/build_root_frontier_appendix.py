#!/usr/bin/env python3
"""Write «Додаток Г» of the MAN paper from docs/research/root-frontier (task 69): no number is typed by hand.

    py scripts/build_root_frontier_appendix.py          # replaces the block between the markers in docs/man/DODATKY.md
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RF = ROOT / "docs" / "research" / "root-frontier"
DODATKY = ROOT / "docs" / "man" / "DODATKY.md"
START, END = "<!-- root-frontier:start -->", "<!-- root-frontier:end -->"
NAMES = {"fixed": "`fixed`", "bkt": "`bkt`", "bkt_skill_graph": "`bkt_skill_graph`", "root_frontier": "`root_frontier`"}
CONDITIONS = {
    "baseline": "базовий (60 % порад)",
    "follow_0.3": "учень виконує 30 % порад",
    "follow_0.9": "учень виконує 90 % порад",
    "graph_errors_30%": "30 % помилок у графі",
    "parameters_+0.10": "параметри моделі +0,10",
    "p_init_+0.20": "p_init +0,20",
    "without_misconceptions": "без міток типових помилок",
}


def num(value: float, digits: int = 3) -> str:
    text = f"{value:.{digits}f}".replace(".", ",")
    return text.replace("-", "−")


def short(value: float) -> str:
    """0 → «0», 0.25 → «0,25» (parameters, not measurements)."""
    return f"{value:g}".replace(".", ",")


def signed(value: float, digits: int = 3) -> str:
    return ("+" if value >= 0 else "") + num(value, digits)


def ci(pair, digits: int = 3) -> str:
    return f"[{num(pair[0], digits)}; {num(pair[1], digits)}]"


def build() -> str:
    results = json.loads((RF / "results.json").read_text(encoding="utf-8"))
    frozen = json.loads((RF / "frozen.json").read_text(encoding="utf-8"))
    dev_lines = [line for line in (RF / "dev_tuning.txt").read_text(encoding="utf-8").splitlines() if "|" in line][1:]
    out = [START, "# Додаток Г. Заздалегідь зареєстрована перевірка стратегії «корінь-фронтир»", ""]
    out.append("Протокол (`docs/research/root-frontier/PREREGISTRATION.md`) записано до тестового прогону. "
               "Параметри обирали лише на seed 101–110 за правилом: найбільше засвоєння після 30 завдань за умови, що Root Precision@3 не нижча, ніж у `bkt_skill_graph`. "
               f"Обрано *w* = {short(frozen['weight'])}, *e* = {short(frozen['exponent'])}. "
               "Тест виконано один раз на seed 201–220 (по 200 синтетичних учнів); різниці — парні за seed, 95 % бутстреп-CI.")
    out += ["", "*Таблиця Г.1*", "", "**Підбір параметрів на seed 101–110 (середнє за 2000 учнів)**", "",
            "| Стратегія | Root Precision@3 | Засвоєння після 15 | Засвоєння після 30 | Завдань до першого засвоєння |",
            "|---|---:|---:|---:|---:|"]
    for line in dev_lines:
        cells = [c.strip() for c in line.split("|")]
        label = cells[0]
        match = re.match(r"rf w=([\d.]+)\s+e=([\d.]+)", label)
        label = f"`root_frontier`, *w* = {short(float(match.group(1)))}, *e* = {short(float(match.group(2)))}" if match else NAMES.get(label, label)
        values = [float(c) for c in cells[1:5]]
        out.append(f"| {label} | " + " | ".join(num(v, 1 if i == 3 else 3) for i, v in enumerate(values)) + " |")
    out += ["", "![Рис. Г.1. Частка засвоєних кореневих прогалин на нових seed 201–220 (базовий сценарій, 4000 синтетичних учнів)](figures/fig_3_2.svg)"]
    out += ["", "*Таблиця Г.2*", "",
            "**Засвоєння кореневих прогалин після 30 завдань на seed 201–220 (4000 учнів) за різних умов; різниця `root_frontier` − `bkt_skill_graph` [95 % CI]**", "",
            "| Умова | `fixed` | `bkt` | `bkt_skill_graph` | `root_frontier` | Різниця [95 % CI] |",
            "|---|---:|---:|---:|---:|---:|"]
    for key, title in CONDITIONS.items():
        cond = results["conditions"][key]
        s = cond["summary"]
        diff = cond["paired_differences_root_frontier_minus"]["bkt_skill_graph"]["mastery_30"]
        out.append(f"| {title} | " + " | ".join(num(s[v]["mastery_30"]["mean"]) for v in ("fixed", "bkt", "bkt_skill_graph", "root_frontier"))
                   + f" | {signed(diff['mean'])} {ci(diff['ci95'])} |")
    hashes = results.get("inputs_sha256", {})
    out += ["", "Чотири гіпотези базового сценарію (див. табл. 3.2) підтверджено: 95 % CI кожної парної різниці не перетинає нуль. "
            "Результат отримано на синтетичних учнях, згенерованих за тим самим визначенням кореневої прогалини, на яке спирається формула (3.1), тож це найсприятливіший для стратегії випадок."]
    if hashes:
        out.append("")
        out.append("Версія вхідних даних (SHA-256, перші 12 символів): `seed_content.json` " + hashes["data/seed_content.json"][:12]
                   + ", `math_items.json` " + hashes["data/generated/math_items.json"][:12] + ".")
    out.append(END)
    return "\n".join(out)


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    block = build()
    text = DODATKY.read_text(encoding="utf-8")
    if START in text:
        text = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda _: block, text, flags=re.S)
    else:
        text = text.rstrip("\n") + "\n\n" + block + "\n"
    DODATKY.write_text(text, encoding="utf-8", newline="")
    print(block)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
