import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateBackup} from '../app/core/backup.js';
import {bktParamsFrom, replayAttempts} from '../app/model.js';
import {isTopicMastered, dashboardRecommendations} from '../app/recommenders.js';

const seed = JSON.parse(readFileSync(new URL('../data/seed_content.json', import.meta.url), 'utf8'));
const demo = JSON.parse(readFileSync(new URL('../docs/demo/demo_backup.json', import.meta.url), 'utf8'));

test('demo_backup.json passes validateBackup and shows mastered, weak and root-frontier topics', () => {
  const res = validateBackup(demo);
  assert.equal(res.ok, true, res.reason);
  assert.equal(demo.state.attempts.length, 60);

  const bkt = bktParamsFrom(seed);
  const mastery = replayAttempts(demo.state.attempts, bkt);
  const mathTopics = seed.subjects.find(s => s.id === 'math').topics;
  const attempts = demo.state.attempts;

  for (const id of ['math.numbers', 'math.linear_equations', 'math.geometry', 'math.functions']) {
    assert.equal(isTopicMastered(attempts, id, mastery[id]), true, `${id} should be mastered`);
  }
  for (const id of ['math.powers_roots', 'math.exponential_logarithmic', 'math.quadratic_equations']) {
    assert.equal(isTopicMastered(attempts, id, mastery[id]), false, `${id} should be weak`);
  }

  const recs = dashboardRecommendations('root_frontier', mathTopics, attempts, bkt, Date.parse('2026-12-03T10:00:00Z'), 3);
  assert.ok(recs.length > 0, 'recommendations should exist');
  assert.equal(recs[0].id, 'math.powers_roots');
});
