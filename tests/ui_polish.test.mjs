// Static regression guards for fixes made in the UI polish layer (app/ui/polish.*).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const js = readFileSync(new URL('../app/ui/polish.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/ui/polish.css', import.meta.url), 'utf8');

test('screen-enter animation cannot cause a horizontal scrollbar', () => {
  assert.match(css, /\.content-wrap\{overflow-x:clip\}/);
  // clip, not hidden: hidden would turn .content-wrap into a scroll container and break sticky headers
  assert.doesNotMatch(css, /\.content-wrap\{overflow-x:hidden\}/);
});

test('hero atom moves out of the intro text on mid-width screens', () => {
  assert.match(css, /@media \(min-width:601px\) and \(max-width:1180px\)\{\.hero-atom\{left:auto;width:52%\}/);
});

test('phones: check button is kept reachable and clear of the pet', () => {
  assert.match(js, /function enhanceAnswerReach\(\)/);
  assert.match(js, /getElementById\('submit-answer'\)/);
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(css, /body:has\(\.pet-widget\) \.question-actions:has\(> \.subtle-button:not\(\[hidden\]\)\)\{padding-right:52px\}/);
});

test('activity heatmap is exposed as a labelled image (axe aria-prohibited-attr)', () => {
  assert.match(js, /function enhanceA11y\(\)/);
  assert.match(js, /setAttribute\('role', 'img'\)/);
});

test('every enhancement is registered in boot', () => {
  const steps = /const steps = \[([^\]]+)\]/.exec(js)?.[1] || '';
  for (const name of ['enhanceAnswerReach', 'enhanceA11y']) assert.ok(steps.includes(name), `${name} not in boot steps`);
  assert.match(js, /import\('\.\/motion_fx\.js'\)/);
});

test('formula-only answers get a spoken aria-label from the TeX source', async () => {
  assert.match(js, /function enhanceFormulaAnswers\(\)/);
  assert.ok((/const steps = \[([^\]]+)\]/.exec(js)?.[1] || '').includes('enhanceFormulaAnswers'));
  const block = js.match(/const TEX_WORDS = [\s\S]*?\nfunction speakTex[\s\S]*?\n}\n/)[0];
  const speakTex = new Function(`${block}; return speakTex;`)();
  assert.equal(speakTex('\\dfrac{3}{4}'), '3 поділити на 4');
  assert.equal(speakTex('\\frac{\\sqrt{3}}{2}'), 'корінь з 3 поділити на 2');
  assert.equal(speakTex('\\log_2 8'), 'логарифм за основою 2 від 8');
  assert.equal(speakTex('45^\\circ'), '45 градусів');
  assert.equal(speakTex('-\\infty'), 'мінус нескінченність');
});
