"""Counting rules of scripts/program_coverage.py that the 06.12 fix relies on."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import program_coverage as pc  # noqa: E402


class CoverageTagRules(unittest.TestCase):
    def test_consonant_alternation_is_not_rejected_as_vowels(self):
        # «приголосних» contains «голосн»; the vowel guard must not fire inside it.
        q = {"prompt": "Чергування приголосних г/з, к/ц, х/с відбувається в усіх іменниках рядка"}
        self.assertTrue(pc._ukr_type_ok("ukr.p.1.08", q))
        self.assertFalse(pc._ukr_type_ok("ukr.p.1.08", {"prompt": "Чергування голосних о, е з і"}))

    def test_explicit_point_tag_counts_without_a_date_but_not_against_one(self):
        pid = "hist.p.22.people"
        no_date = {"prompt": "Хто очолив Директорію УНР?", "choices": ["Симон Петлюра"], "skills": [pid]}
        self.assertTrue(pc._history_period_ok(pid, no_date, explicit=True))
        self.assertFalse(pc._history_period_ok(pid, no_date, explicit=False))
        wrong_date = {"prompt": "Хто був гетьманом у 1648 р.?", "choices": ["Богдан Хмельницький"], "skills": [pid]}
        self.assertFalse(pc._history_period_ok(pid, wrong_date, explicit=True))

    def test_people_items_are_recognised_by_role_words(self):
        q = {"prompt": "Проти якого перського царя скіфи застосували тактику «випаленої землі»?", "choices": ["Дарій I"], "skills": []}
        self.assertTrue(pc._history_period_ok("hist.p.02.people", q, explicit=True))


if __name__ == "__main__":
    unittest.main()
