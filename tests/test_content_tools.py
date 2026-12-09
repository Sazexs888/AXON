import random
import tempfile
import unittest
from pathlib import Path

from scripts.import_review import apply_decisions_to_items, parse_review_csv
from scripts.shuffle_course_keys import shuffle_question_choices


class ContentToolsTests(unittest.TestCase):
    def test_shuffle_course_keys_keeps_wrong_options_aligned(self):
        q = {
            "id": "q1",
            "choices": ["A0", "B1", "C2", "D3"],
            "answer": 1,
            "explanation": {
                "wrong_options": ["note-for-A0", "note-for-C2", "note-for-D3"],
            },
        }
        shuffled = shuffle_question_choices(q, random.Random(42))
        new_ans = shuffled["answer"]
        self.assertEqual(shuffled["choices"][new_ans], "B1")
        wrong_indices = [i for i in range(4) if i != new_ans]
        for wi, ci in enumerate(wrong_indices):
            choice = shuffled["choices"][ci]
            self.assertEqual(shuffled["explanation"]["wrong_options"][wi], f"note-for-{choice}")

    def test_import_review_never_marks_reviewed_without_explicit_ok(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / "review.csv"
            csv_path.write_text(
                "id,умова,варіанти,ключ,пояснення,OK / помилка / коментар\n"
                "q1,2+2?,4|3|5|6,4,2+2=4,\n"
                "q2,3+3?,6|5|7|8,6,3+3=6,OK\n"
                "q3,4+4?,8|7|9|10,8,4+4=8,помилка в ключі\n",
                encoding="utf-8",
            )
            decisions = parse_review_csv(csv_path)
            self.assertNotIn("q1", decisions)
            items = [
                {"id": "q1", "status": "draft"},
                {"id": "q2", "status": "draft"},
                {"id": "q3", "status": "draft"},
            ]
            apply_decisions_to_items(items, decisions, reviewed_at="2026-12-02T00:00:00Z")
            self.assertEqual(items[0]["status"], "draft")
            self.assertIsNone(items[0].get("reviewed_at"))
            self.assertEqual(items[1]["status"], "reviewed")
            self.assertEqual(items[1]["reviewed_at"], "2026-12-02T00:00:00Z")
            self.assertEqual(items[2]["status"], "draft")
            self.assertEqual(items[2]["review_note"], "помилка в ключі")


if __name__ == "__main__":
    unittest.main()
