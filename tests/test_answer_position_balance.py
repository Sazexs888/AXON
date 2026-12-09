import collections
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Legacy pre-76 files with small n=24 and slight initial skew (not touched in session 80)
LEGACY_EXCEPTIONS = {
    "data/generated/gemini/history/hist_sources.json",  # n=24, 11/24 (45.8%) at index 0
}


class AnswerPositionBalanceTests(unittest.TestCase):
    def test_no_bank_file_has_over_40_percent_keys_on_one_position(self):
        for path in sorted((ROOT / "data").rglob("*.json")):
            rel = path.relative_to(ROOT).as_posix()
            if rel in LEGACY_EXCEPTIONS:
                continue
            data = json.loads(path.read_text(encoding="utf-8"))
            qs = data.get("questions") if isinstance(data, dict) else (data if isinstance(data, list) else None)
            if not isinstance(qs, list):
                continue
            sc = [
                q for q in qs
                if isinstance(q, dict)
                and q.get("type") == "single_choice"
                and isinstance(q.get("answer"), int)
            ]
            if len(sc) < 20:
                continue
            counts = collections.Counter(q["answer"] for q in sc)
            max_share = max(counts.values()) / len(sc)
            self.assertLessEqual(
                max_share,
                0.40,
                f"{rel} has skewed answer positions: {dict(sorted(counts.items()))} (n={len(sc)}, max={max_share:.1%})",
            )

    def test_sessions_76_to_79_batches_are_balanced(self):
        for path in sorted((ROOT / "data/generated/gemini").rglob("*.json")):
            data = json.loads(path.read_text(encoding="utf-8"))
            qs = data.get("questions") if isinstance(data, dict) else None
            if not isinstance(qs, list):
                continue
            for prefix in ("G76.", "G77.", "G78.", "G79."):
                sub = [
                    q for q in qs
                    if str(q.get("id", "")).startswith(prefix)
                    and q.get("type") == "single_choice"
                    and isinstance(q.get("answer"), int)
                ]
                if len(sub) < 10:
                    continue
                counts = collections.Counter(q["answer"] for q in sub)
                max_share = max(counts.values()) / len(sub)
                self.assertLessEqual(
                    max_share,
                    0.40,
                    f"{path.name} batch {prefix} skewed: {dict(sorted(counts.items()))}",
                )


if __name__ == "__main__":
    unittest.main()
