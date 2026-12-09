import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.apply_claude_patches import apply


def _bank(tmp_path):
    bank = {"questions": [{"id": "q1", "type": "single_choice", "prompt": "P", "choices": ["a", "bb", "c", "d"], "answer": 1,
                           "skill_ids": ["s1"], "status": "draft", "explanation": {"wrong_options": ["x", "y", "z"]}}]}
    (tmp_path / "b.json").write_text(json.dumps(bank), encoding="utf-8")
    return bank


def _patch(tmp_path, patches):
    f = tmp_path / "p.json"
    f.write_text(json.dumps(patches), encoding="utf-8")
    return [f]


def test_applies_only_allowed_fields_and_keeps_tags(tmp_path):
    _bank(tmp_path)
    rep = apply(_patch(tmp_path, [{"id": "q1", "bank": "b.json", "expect_prompt": "P", "set": {"choices": ["a", "b", "c", "d"]}}]), tmp_path, dry_run=False)
    q = json.loads((tmp_path / "b.json").read_text(encoding="utf-8"))["questions"][0]
    assert rep["applied"] == ["q1"] and q["choices"][1] == "b" and q["skill_ids"] == ["s1"]


def test_rejects_tag_edits_stale_prompt_and_invalid_items(tmp_path):
    _bank(tmp_path)
    rep = apply(_patch(tmp_path, [
        {"id": "q1", "bank": "b.json", "expect_prompt": "P", "set": {"skill_ids": ["x"]}},
        {"id": "q1", "bank": "b.json", "expect_prompt": "OLD", "set": {"answer": 0}},
        {"id": "q1", "bank": "b.json", "expect_prompt": "P", "set": {"answer": 9}},
        {"id": "q1", "bank": "b.json", "expect_prompt": "P", "set": {"status": "reviewed"}},
    ]), tmp_path, dry_run=False)
    assert len(rep["invalid"]) == 3 and rep["skipped"] == [("q1", "prompt changed since patch")]
    assert json.loads((tmp_path / "b.json").read_text(encoding="utf-8"))["questions"][0]["answer"] == 1


def test_dry_run_does_not_write(tmp_path):
    _bank(tmp_path)
    before = (tmp_path / "b.json").read_text(encoding="utf-8")
    apply(_patch(tmp_path, [{"id": "q1", "bank": "b.json", "expect_prompt": "P", "set": {"answer": 0}}]), tmp_path, dry_run=True)
    assert (tmp_path / "b.json").read_text(encoding="utf-8") == before
