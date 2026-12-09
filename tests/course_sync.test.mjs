import test from 'node:test';
import assert from 'node:assert/strict';
import {canCompleteLesson} from '../app/course.js';
import {ALLOWED_RESEARCH_MODES, ALLOWED_UI_MODES} from '../app/recommenders.js';

test('canCompleteLesson requires >= 80% on mini_test when present', () => {
  const lesson = {id: 'm1', mini_test: [{}, {}, {}, {}, {}]};
  assert.equal(canCompleteLesson(lesson, {quizCorrect: null}), false);
  assert.equal(canCompleteLesson(lesson, {quizCorrect: 3}), false);
  assert.equal(canCompleteLesson(lesson, {quizCorrect: 4}), true);
  assert.equal(canCompleteLesson(lesson, {quizCorrect: 5}), true);
  assert.equal(canCompleteLesson({id: 'm2', mini_test: []}, {quizCorrect: null}), true);
});

test('course mode is allowed for UI without altering research protocol modes', () => {
  assert.equal(ALLOWED_RESEARCH_MODES.includes('course'), false);
  assert.equal(ALLOWED_UI_MODES.includes('course'), true);
});
