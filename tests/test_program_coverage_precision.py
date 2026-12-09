import json
import unittest
from pathlib import Path

from scripts.program_coverage import PROGRAM_DIR, _assign_questions_capped, _match_score, _broad_skills, _resolve_mapping
from scripts.sample_content import collect


class ProgramCoveragePrecisionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mapping = json.loads((PROGRAM_DIR / "mapping_2026.json").read_text(encoding="utf-8"))["mappings"]
        cls.broad = _broad_skills(cls.mapping)
        cls.by_id = {q.get("id"): (s, q) for s, _, q in collect()}

    def _assigned_for(self, subject: str, pid: str) -> set[str]:
        prog = json.loads((PROGRAM_DIR / f"nmt2026_{subject}.json").read_text(encoding="utf-8"))
        nmt_items = [it for it in prog["items"] if it.get("in_nmt_2026") and not it.get("uncertain")]
        qs = [q for s, q in self.by_id.values() if s == subject]
        assigned = _assign_questions_capped(qs, nmt_items, self.mapping, cap=2)
        return {q["id"] for q in assigned.get(pid, [])}

    def test_false_positives_from_session_76_are_rejected(self):
        cases = [
            ("history", "hist.p.27.events", "H1.single.149"),
            ("history", "hist.p.23.events", "H7.single.162"),
            ("history", "hist.p.28.events", "H7.single.151"),
            ("history", "hist.p.25.events", "H8.single.116"),
            ("history", "hist.p.06.events", "H3.single.041"),
            ("history", "hist.p.30.people", "H9.single.123"),
            ("history", "hist.p.10.events", "H6.single.029"),
            ("math", "math.p.1.01", "gen.tpl.math.numbers.fraction_add.002"),
            ("math", "math.p.1.01", "G76.math.108.01"),
            ("math", "math.p.4.02", "gen.tpl.math.combinatorics.choose_two.003"),
            ("ukrainian", "ukr.p.6.01", "U4.match.028"),
        ]
        for subj, pid, qid in cases:
            _, q = self.by_id[qid]
            m = _resolve_mapping(self.mapping, pid)
            sc = _match_score(q, m, pid, self.broad)
            self.assertEqual(sc, 0, f"Expected 0 for false positive {pid} <- {qid}, got {sc}")

    def test_true_positives_from_gold_still_match(self):
        cases = [
            ("history", "hist.p.26.events", "H8.single.056"),
            ("math", "math.p.4.05", "gen.tpl.math.probability.independent.008"),
            ("ukrainian", "ukr.p.4.01", "U5.single.003"),
            ("english", "eng.p.2.11", "E4.gram.052"),
            ("history", "hist.p.28.events", "gem.hist.postwar.03"),
        ]
        for subj, pid, qid in cases:
            _, q = self.by_id[qid]
            m = _resolve_mapping(self.mapping, pid)
            sc = _match_score(q, m, pid, self.broad)
            self.assertGreater(sc, 0, f"Expected >0 for true positive {pid} <- {qid}")

    def test_history_periods_json_covers_all_items(self):
        prog = json.loads((PROGRAM_DIR / "nmt2026_history.json").read_text(encoding="utf-8"))
        periods = json.loads((PROGRAM_DIR / "history_periods.json").read_text(encoding="utf-8"))["periods"]
        for it in prog["items"]:
            pid = it["id"]
            self.assertIn(pid, periods)
            if not pid.startswith("hist.p.01."):
                self.assertIsNotNone(periods[pid]["start_year"])
                self.assertIsNotNone(periods[pid]["end_year"])

    def test_history_boundary_months_and_missing_year_guard(self):
        q_march_91 = {
            "id": "SYN.hist.1",
            "topic": "hist.periods",
            "skills": ["hist.skill.periods"],
            "prompt": "Яка подія відбулася у березні 1991 р. напередодні розпаду СРСР?",
            "choices": ["Всесоюзний референдум", "Акт", "Конституція", "Гривня"],
            "explanation": {"answer": "У березні 1991 р."},
        }
        self.assertEqual(_match_score(q_march_91, _resolve_mapping(self.mapping, "hist.p.31.events"), "hist.p.31.events", self.broad), 0)
        self.assertGreater(_match_score(q_march_91, _resolve_mapping(self.mapping, "hist.p.30.events"), "hist.p.30.events", self.broad), 0)

        q_no_year = {
            "id": "SYN.hist.2",
            "topic": "hist.people",
            "skills": ["hist.skill.people"],
            "prompt": "Хто очолив козацьке військо під час походу?",
            "choices": ["А", "Б", "В", "Г"],
            "explanation": {"answer": "Гетьман."},
        }
        self.assertEqual(_match_score(q_no_year, _resolve_mapping(self.mapping, "hist.p.10.people"), "hist.p.10.people", self.broad), 0)

    def test_math_trap_rules_equation_inequality_mod_param(self):
        # 1. Equation vs inequality (3 traps)
        for qid, prompt, skills, bad_pid in [
            ("TRAP.m1", "Розв'яжіть показникове рівняння $2^{x+1} = 16$.", ["math.skill.exponential_equations"], "math.p.2.13"),
            ("TRAP.m2", "Розв'яжіть лінійну нерівність $3x - 6 > 0$.", ["math.skill.linear_inequality"], "math.p.2.02"),
            ("TRAP.m3", "Розв'яжіть логарифмічне рівняння $\\log_2(x-1) = 3$.", ["math.skill.logarithmic_equations"], "math.p.2.13"),
        ]:
            q = {"id": qid, "skills": skills, "prompt": prompt, "choices": ["1", "2", "3", "4"]}
            self.assertEqual(_match_score(q, _resolve_mapping(self.mapping, bad_pid), bad_pid, self.broad), 0, qid)

        # 2. Abs vs quadratic inequality & param vs abs (3 traps)
        for qid, prompt, skills, bad_pid in [
            ("TRAP.m4", "Розв'яжіть нерівність із модулем $|x - 3| < 5$.", ["math.skill.quadratic_inequality"], "math.p.2.12"),
            ("TRAP.m5", "При якому значенні параметра $a$ рівняння $x^2 - ax + 4 = 0$ має один корінь?", ["math.skill.absolute_value"], "math.p.1.10"),
            ("TRAP.m6", "Розв'яжіть нерівність $|2x + 1| \\ge 7$.", ["math.skill.interval_method"], "math.p.2.12"),
        ]:
            q = {"id": qid, "skills": skills, "prompt": prompt, "choices": ["1", "2", "3", "4"]}
            self.assertEqual(_match_score(q, _resolve_mapping(self.mapping, bad_pid), bad_pid, self.broad), 0, qid)

    def test_ukr_trap_rules_apostrophe_pronunciation_pluralia(self):
        # 1. Apostrophe vs foreign i/y (3 traps)
        for qid, prompt, skills, bad_pid in [
            ("TRAP.u1", "Апостроф треба писати в усіх іншомовних словах рядка", ["foreign_words", "pravopys_2019"], "ukr.p.1.12"),
            ("TRAP.u2", "Помилку в уживанні апострофа в іншомовному слові допущено в рядку", ["foreign_words"], "ukr.p.1.12"),
            ("TRAP.u3", "Букву и в іншомовних словах пишемо в рядку", ["ukr.skill.apostrophe"], "ukr.p.1.09"),
        ]:
            q = {"id": qid, "skills": skills, "prompt": prompt, "choices": ["А", "Б", "В", "Г"]}
            self.assertEqual(_match_score(q, _resolve_mapping(self.mapping, bad_pid), bad_pid, self.broad), 0, qid)

        # 2. Pronunciation vs stress, and pluralia tantum vs gender (3 traps)
        for qid, prompt, skills, bad_pid in [
            ("TRAP.u4", "Звук [ґ] вимовляємо в усіх словах рядка", ["ukr.skill.stress"], "ukr.p.1.03"),
            ("TRAP.u5", "Правильно наголошено слово в рядку", ["ukr.skill.consonant_classification"], "ukr.p.1.02"),
            ("TRAP.u6", "Лише форму множини мають усі іменники рядка", ["ukr.skill.noun"], "ukr.p.4.01"),
        ]:
            q = {"id": qid, "skills": skills, "prompt": prompt, "choices": ["А", "Б", "В", "Г"]}
            self.assertEqual(_match_score(q, _resolve_mapping(self.mapping, bad_pid), bad_pid, self.broad), 0, qid)

    def test_session79_six_general_trap_types(self):
        # 1. History March 1991 with distractor Dec 1991 -> rejected for hist.p.31
        q_m91 = {
            "id": "T79.h1", "topic": "hist.periods", "skills": ["hist.skill.periods"],
            "prompt": "Яка подія відбулася у березні 1991 р.?",
            "choices": ["Референдум 17 березня 1991 р.", "Вибори 1 грудня 1991 р.", "Акт 1991 р.", "Гривня 1996 р."],
            "explanation": {"answer": "Референдум 17 березня 1991 р."},
        }
        self.assertEqual(_match_score(q_m91, _resolve_mapping(self.mapping, "hist.p.31.events"), "hist.p.31.events", self.broad), 0)

        # 2. History July 1918 Hetmanate -> rejected for hist.p.21.people
        q_jul18 = {
            "id": "T79.h2", "topic": "hist.people", "skills": ["hist.skill.people"],
            "prompt": "Хто очолював Українську Державу (Гетьманат) у липні 1918 р.?",
            "choices": ["П. Скоропадський", "М. Грушевський", "С. Петлюра", "В. Винниченко"],
            "explanation": {"answer": "Павло Скоропадський у липні 1918 р."},
        }
        self.assertEqual(_match_score(q_jul18, _resolve_mapping(self.mapping, "hist.p.21.people"), "hist.p.21.people", self.broad), 0)

        # 3. History Roman centuries (including Cyrillic lookalikes) -> rejected for hist.p.17
        for qid, prompt in [
            ("T79.h3a", "Яка архітектурна пам'ятка створена у другій половині XVIII ст.?"),
            ("T79.h3b", "Хто з композиторів творив у ХVІІІ ст. в Україні?"),
        ]:
            q = {"id": qid, "topic": "hist.people", "skills": ["hist.skill.culture"], "prompt": prompt, "choices": ["А", "Б", "В", "Г"]}
            self.assertEqual(_match_score(q, _resolve_mapping(self.mapping, "hist.p.17.people"), "hist.p.17.people", self.broad), 0, qid)

        # 4. Math exponential/log equations (even with domain x > 0) -> rejected for math.p.2.13
        for qid, prompt, skills in [
            ("T79.m4a", "Розв'яжіть рівняння $(1/3)^x = 27$.", ["math.skill.exponential_equations"]),
            ("T79.m4b", "Розв'яжіть рівняння $\\log_2 x = 5$ ($x > 0$).", ["math.skill.logarithmic_equations"]),
        ]:
            q = {"id": qid, "skills": skills, "prompt": prompt, "choices": ["1", "2", "3", "4"]}
            self.assertEqual(_match_score(q, _resolve_mapping(self.mapping, "math.p.2.13"), "math.p.2.13", self.broad), 0, qid)

        # 5. Math inscribed angle / arc length -> rejected for math.p.5.02
        for qid, prompt in [
            ("T79.m5a", "Знайдіть вписаний кут, що спирається на дугу $80^\\circ$."),
            ("T79.m5b", "Обчисліть довжину дуги кола радіуса 6 см із центральним кутом $60^\\circ$."),
        ]:
            q = {"id": qid, "skills": ["math.skill.triangle_angles"], "prompt": prompt, "choices": ["1", "2", "3", "4"]}
            self.assertEqual(_match_score(q, _resolve_mapping(self.mapping, "math.p.5.02"), "math.p.5.02", self.broad), 0, qid)

        # 6. Ukrainian consonant alternations vs vowel alternations, and verb suffixes vs noun/adj suffixes
        q_u6a = {"id": "T79.u6a", "skills": ["ukr.skill.vowel_alternation"], "prompt": "Чергування приголосних г/з, к/ц перед закінченням -і відбувається в рядку", "choices": ["А", "Б", "В", "Г"]}
        self.assertEqual(_match_score(q_u6a, _resolve_mapping(self.mapping, "ukr.p.1.07"), "ukr.p.1.07", self.broad), 0)

        q_u6b = {"id": "T79.u6b", "skills": ["ukr.skill.suffixes"], "prompt": "Правильно написано дієслівні суфікси -и-/-і- в усіх дієсловах рядка", "choices": ["А", "Б", "В", "Г"]}
        self.assertEqual(_match_score(q_u6b, _resolve_mapping(self.mapping, "ukr.p.3.05"), "ukr.p.3.05", self.broad), 0)


if __name__ == "__main__":
    unittest.main()
