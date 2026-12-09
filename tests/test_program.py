import unittest
from scripts.check_exams_2026 import check_exams_and_scale
from scripts.check_program import validate_program, validate_quote_rules
from scripts.program_coverage import _resolve_mapping, compute_coverage
from scripts.verify_math_items import verify_item_expression


class Nmt2026ProgramTests(unittest.TestCase):
    def test_program_files_valid_and_checksums_match(self):
        loaded, errors = validate_program()
        self.assertEqual(errors, [])
        self.assertEqual(set(loaded.keys()), {"math", "ukrainian", "history", "english"})
        self.assertEqual(len(loaded["math"]["items"]), 80)
        self.assertEqual(len(loaded["ukrainian"]["items"]), 59)
        self.assertEqual(len(loaded["history"]["items"]), 64)
        self.assertEqual(len(loaded["english"]["items"]), 30)

    def test_coverage_report_runs_and_covers_all_225_items(self):
        report = compute_coverage()
        total = sum(s["total"] for s in report["summary"].values())
        self.assertEqual(total, 225)
        self.assertEqual(len(report["items"]), 225)

    def test_strict_quote_rules_reject_bad_and_accept_good(self):
        good = [{"id": "t.1", "title": "Квадратні рівняння та дискримінант", "quote": "розв'язувати квадратні рівняння та використовувати формулу дискримінанта"}]
        self.assertEqual(validate_quote_rules(good, "math"), [])
        # 1. Shared >2 or shared=2 without reason
        dup2 = [
            {"id": "t.1", "title": "Квадратні рівняння", "quote": "розв'язувати квадратні рівняння першого і другого степенів"},
            {"id": "t.2", "title": "Лінійні рівняння", "quote": "розв'язувати квадратні рівняння першого і другого степенів"},
        ]
        self.assertTrue(any("quote_shared_reason" in e for e in validate_quote_rules(dup2, "math")))
        # 2. No meaningful stem overlap
        no_stem = [{"id": "t.1", "title": "Розрізнення розповіді, опису й роздуму", "quote": "особливості правопису числівників у ділових текстах"}]
        self.assertTrue(any("stem overlap" in e for e in validate_quote_rules(no_stem, "ukrainian")))
        # 3. Boilerplate blacklist (all required patterns)
        for bad_phrase in ("назва розділу мовного", "зміст мовного матеріалу", "вимоги до рівня знань", "розділ: числовий аналіз", "дати подій періоду", "дати : подій періоду", "співвідносити дати та історичні факти у лівій колонці"):
            bl = [{"id": "t.1", "title": "Матеріали знань періоду розділу", "quote": f"тема {bad_phrase} тексту"}]
            self.assertTrue(any("blacklist" in e for e in validate_quote_rules(bl, "history")), f"Expected blacklist error for {bad_phrase!r}")
        # 4. Section header rule (starts with Розділ or >50% UPPERCASE)
        hdr1 = [{"id": "t.1", "title": "Числа і вирази", "quote": "Розділ перший числа і вирази програми"}]
        self.assertTrue(any("section header" in e for e in validate_quote_rules(hdr1, "math")))
        hdr2 = [{"id": "t.1", "title": "Числа і вирази", "quote": "ПРОГРАМА ЧИСЛА І ВИРАЗИ МАТЕМАТИКИ"}]
        self.assertTrue(any("section header" in e for e in validate_quote_rules(hdr2, "math")))
        # 5. Word count <4 or >25
        short = [{"id": "t.1", "title": "Апостроф у словах", "quote": "правила вживання апострофа"}]
        self.assertTrue(any("word count" in e for e in validate_quote_rules(short, "ukrainian")))

    def test_resolve_mapping_handles_padding_and_suffixes(self):
        sample = {
            "math.p.1.1": {"skill_ids": ["math.skill.number_representation"]},
            "hist.p.16": {"skill_ids": ["hist.skill.people"]},
            "eng.p.2.01": {"skill_ids": ["grammar"]},
        }
        self.assertEqual(_resolve_mapping(sample, "math.p.1.01")["skill_ids"], ["math.skill.number_representation"])
        self.assertEqual(_resolve_mapping(sample, "hist.p.16.people")["skill_ids"], ["hist.skill.people"])
        self.assertEqual(_resolve_mapping(sample, "eng.p.2.01")["skill_ids"], ["grammar"])

    def test_nmt_2026_scale_bounds_match_official(self):
        lines = check_exams_and_scale()
        for subj in ("math", "ukrainian", "history", "english"):
            self.assertTrue(any(f"OK scale {subj}" in line for line in lines))

    def test_verify_math_items_evaluator(self):
        self.assertTrue(verify_item_expression("(3*x + 2)/5", "11/5", {"x": 3}))
        self.assertTrue(verify_item_expression("sqrt(16) + 2^3", 12))
        self.assertFalse(verify_item_expression("2 + 2", 5))


if __name__ == "__main__":
    unittest.main()
