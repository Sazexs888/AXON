#!/usr/bin/env python3
"""Generate a deterministic demo backup profile (~60 math attempts) for the MAN defense."""
from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / 'docs/demo/demo_backup.json'

# Plan: ~60 math attempts showing mastered roots, one mastered dependent topic,
# and a weak prerequisite/dependent pair so root_frontier highlights the root gap.
TOPIC_PLAN = [
    # (topic_id, total_attempts, correct_count)
    ('math.numbers', 10, 9),                  # mastered root
    ('math.linear_equations', 10, 9),         # mastered root
    ('math.geometry', 8, 7),                  # mastered root
    ('math.functions', 8, 7),                 # mastered dependent (requires linear_equations)
    ('math.powers_roots', 8, 2),              # weak prerequisite (requires numbers) -> root_frontier target!
    ('math.exponential_logarithmic', 8, 2),   # weak dependent (requires powers_roots)
    ('math.quadratic_equations', 8, 3),       # weak (requires linear_equations)
]


def load_math_questions() -> dict[str, list[dict]]:
    seed = json.loads((ROOT / 'data/seed_content.json').read_text(encoding='utf-8'))
    math_subj = next(s for s in seed['subjects'] if s['id'] == 'math')
    gen = json.loads((ROOT / 'data/generated/math_items.json').read_text(encoding='utf-8'))
    by_topic: dict[str, list[dict]] = {}
    for q in math_subj['questions'] + gen.get('questions', []):
        if q.get('hidden'):
            continue
        by_topic.setdefault(q['topic'], []).append(q)
    return by_topic


def build_backup(seed_val: int = 2026) -> dict:
    rng = random.Random(seed_val)
    by_topic = load_math_questions()
    # Fixed timestamp anchor: 2026-12-01T10:00:00Z in ms
    base_ts = 1796119200000
    attempts = []
    idx = 0
    for topic_id, total, n_correct in TOPIC_PLAN:
        pool = list(by_topic.get(topic_id, []))
        rng.shuffle(pool)
        if len(pool) < total:
            raise RuntimeError(f'Not enough questions in {topic_id}: {len(pool)} < {total}')
        # Put correct answers at the end for mastered topics so last-2 & recent-5 rules hold.
        outcomes = [False] * (total - n_correct) + [True] * n_correct
        if n_correct < total // 2:
            rng.shuffle(outcomes)
            # Ensure last 2 are not both True for weak topics
            if outcomes[-1] and outcomes[-2]:
                outcomes[-1] = False
                for j in range(len(outcomes) - 2):
                    if not outcomes[j]:
                        outcomes[j] = True
                        break
        for q, ok in zip(pool[:total], outcomes):
            idx += 1
            ts = base_ts + idx * 95_000
            attempts.append({
                'id': f'demo-att-{idx:03d}',
                'subject': 'math',
                'topic': topic_id,
                'question': q['id'],
                'correct': bool(ok),
                'mode': 'learn',
                'seconds': rng.randint(18, 65),
                'timestamp': ts,
                'assisted': False,
            })
    weak_qs = [a['question'] for a in attempts if not a['correct']][:4]
    return {
        'format': 'vektor-progress',
        'version': 2,
        'exportedAt': '2026-12-03T10:00:00.000Z',
        'state': {
            'participantId': 'demo-defense-2026',
            'onboardingDone': True,
            'selectedSubjects': ['math', 'ukrainian', 'history', 'english'],
            'profile': {
                'name': 'Демо-профіль',
                'uiStyle': 'classic',
                'theme': 'dark',
            },
            'planner': {
                'minutesPerDay': 30,
                'targetScore': 175,
                'examDate': '2027-05-20',
                'focusTopics': ['math.powers_roots', 'math.quadratic_equations'],
            },
            'attempts': attempts,
            'mastery': {},
            'bookmarks': weak_qs,
            'examHistory': [
                {
                    'id': 'demo-exam-1',
                    'title': 'Математика · стартова перевірка',
                    'subjectTitle': 'Математика',
                    'score': 14,
                    'maxScore': 22,
                    'timestamp': base_ts - 86_400_000,
                }
            ],
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seed', type=int, default=2026)
    parser.add_argument('--out', type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    data = build_backup(args.seed)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'Demo backup written: {args.out} ({len(data["state"]["attempts"])} attempts)')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
