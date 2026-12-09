import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBackup} from '../app/core/backup.js';

function makeStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    clear: () => map.clear(),
  };
}

test('ai helper defaults to claude-haiku-5-5, blocks concurrent calls, rolls back on network error, and supports sessionOnly', async () => {
  const ls = makeStorage();
  const ss = makeStorage();
  globalThis.localStorage = ls;
  globalThis.sessionStorage = ss;

  const {getAiSettings, saveAiSettings, requestAiExplanation, deleteAiKey} = await import('../app/assistant/ai.js');
  assert.equal(getAiSettings().model, 'claude-haiku-5-5');

  saveAiSettings({enabled: true, consent: true, model: 'claude-haiku-5-5', dailyLimit: 1, key: 'sk-test-123', sessionOnly: true});
  assert.equal(ls.getItem('vektor-claude-byok-v1').includes('sk-test-123'), false);
  assert.equal(ss.getItem('vektor-claude-byok-session-key'), 'sk-test-123');
  assert.equal(getAiSettings().hasKey, true);

  let fetchCalls = 0;
  let resolveFetch;
  globalThis.fetch = () => {
    fetchCalls += 1;
    return new Promise(res => { resolveFetch = res; });
  };

  const p1 = requestAiExplanation({prompt: '2+2?', choices: ['3', '4']}, '4', {attempted: true});
  const p2 = requestAiExplanation({prompt: '2+2?', choices: ['3', '4']}, '4', {attempted: true});
  const p3 = requestAiExplanation({prompt: '2+2?', choices: ['3', '4']}, '4', {attempted: true});
  assert.equal(fetchCalls, 1);

  resolveFetch({ok: true, json: async () => ({content: [{type: 'text', text: 'OK'}]})});
  const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
  assert.equal(r1, 'OK');
  assert.equal(r2, null);
  assert.equal(r3, null);
  assert.equal(getAiSettings().count, 1);

  // Rollback on network failure
  saveAiSettings({enabled: true, consent: true, model: 'claude-haiku-5-5', dailyLimit: 5, key: 'sk-test-123', sessionOnly: false});
  globalThis.fetch = async () => { throw new Error('offline'); };
  await assert.rejects(() => requestAiExplanation({prompt: 'x', choices: []}, 'a', {attempted: true}));
  assert.equal(getAiSettings().count, 1);
  deleteAiKey();
});

test('validateBackup rejects malicious or malformed examHistory rows', () => {
  const base = {
    format: 'vektor-progress',
    version: 2,
    state: {
      attempts: [],
      bookmarks: [],
      mastery: {},
      examHistory: [{score: '<img src=x onerror=alert(1)>', maxScore: 20, title: 'NMT'}],
    },
  };
  assert.equal(validateBackup(base).ok, false);
  base.state.examHistory = [{score: 18, maxScore: 20, title: 'NMT'}];
  assert.equal(validateBackup(base).ok, true);
});
