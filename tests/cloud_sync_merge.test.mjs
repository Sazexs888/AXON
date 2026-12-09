import test from 'node:test';
import assert from 'node:assert/strict';
import {compareProgressStates, mergeBackups} from '../app/core/backup.js';

test('compareProgressStates requires user choice when device has more attempts or newer progress', () => {
  const local = {
    attempts: [
      {id: 'a1', topic: 't1', question: 'q1', correct: true, timestamp: 1000},
      {id: 'a2', topic: 't1', question: 'q2', correct: true, timestamp: 2000},
      {id: 'a3', topic: 't1', question: 'q3', correct: false, timestamp: 3000},
    ],
    bookmarks: ['q1'],
    mastery: {},
  };
  const cloud = {
    format: 'vektor-progress',
    version: 2,
    exportedAt: '2026-12-01T10:00:00Z',
    state: {
      attempts: [{id: 'a1', topic: 't1', question: 'q1', correct: true, timestamp: 1000}],
      bookmarks: [],
      mastery: {},
    },
  };
  const cmp = compareProgressStates(local, cloud);
  assert.equal(cmp.needsChoice, true);
  assert.equal(cmp.localAttemptsCount, 3);
  assert.equal(cmp.cloudAttemptsCount, 1);

  const emptyLocal = {attempts: [], bookmarks: [], mastery: {}, courseProgress: {}, vocabMastery: {}};
  assert.equal(compareProgressStates(emptyLocal, cloud).needsChoice, false);
});

test('mergeBackups combines attempts by id without duplicates and keeps newer side preferences', () => {
  const local = {
    attempts: [
      {id: 'a1', topic: 't1', question: 'q1', correct: true, timestamp: 1000},
      {id: 'a2', topic: 't1', question: 'q2', correct: false, timestamp: 5000},
    ],
    bookmarks: ['q1'],
    theme: 'mint-pastel',
    mastery: {},
  };
  const cloud = {
    format: 'vektor-progress',
    version: 2,
    state: {
      attempts: [
        {id: 'a1', topic: 't1', question: 'q1', correct: true, timestamp: 1000},
        {id: 'a3', topic: 't2', question: 'q3', correct: true, timestamp: 3000},
      ],
      bookmarks: ['q1', 'q3'],
      theme: 'graphite',
      mastery: {},
    },
  };
  const merged = mergeBackups(local, cloud);
  assert.deepEqual(merged.state.attempts.map(a => a.id), ['a1', 'a3', 'a2']);
  assert.deepEqual(merged.state.bookmarks, ['q1', 'q3']);
  assert.equal(merged.state.theme, 'mint-pastel');
});
