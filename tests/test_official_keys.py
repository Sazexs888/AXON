import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "tests" / "fixtures" / "official_keys.json"


class OfficialKeysTests(unittest.TestCase):
    def test_populated_official_keys_match_banks(self):
        data = json.loads(FIXTURE.read_text(encoding="utf-8"))
        banks = data.get("banks", {})
        self.assertTrue(isinstance(banks, dict) and banks)
        for bank_id, entry in banks.items():
            keys = entry.get("keys") or {}
            if not keys:
                continue
            subject = entry["subject"]
            bank_path = ROOT / "data" / "official" / subject / f"{bank_id}.json"
            self.assertTrue(bank_path.exists(), f"Missing bank {bank_path}")
            payload = json.loads(bank_path.read_text(encoding="utf-8"))
            items = {q["id"]: q for q in payload.get("questions", payload.get("items", [])) if isinstance(q, dict)}
            for qid, expected in keys.items():
                self.assertIn(qid, items, f"{qid} not found in {bank_path}")
                self.assertEqual(items[qid].get("answer"), expected, f"Key mismatch for {qid} in {bank_id}")


if __name__ == "__main__":
    unittest.main()
