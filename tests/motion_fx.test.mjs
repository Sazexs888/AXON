// Static guards for the decorative motion layer (app/ui/motion_fx.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const js = readFileSync(new URL('../app/ui/motion_fx.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/ui/polish.css', import.meta.url), 'utf8');
const polish = readFileSync(new URL('../app/ui/polish.js', import.meta.url), 'utf8');
const fxCss = css.slice(css.indexOf('/* ---------- Motion FX'));

test('motion fx is loaded lazily from polish.js, off the critical path', () => {
  assert.match(polish, /import\('\.\/motion_fx\.js'\)\.catch\(/);
  assert.doesNotMatch(polish, /^import .*motion_fx/m);
});

test('motion fx respects every reduced-motion switch', () => {
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /dataset\.reduceMotion === 'true'/);
  assert.match(js, /classList\.contains\('reduce-motion'\)/);
  assert.match(fxCss, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(fxCss, /body\.reduce-motion \.fx-burst/);
});

test('motion fx keyframes animate only transform and opacity', () => {
  const frames = [...fxCss.matchAll(/@keyframes [\w-]+\{((?:[^{}]*\{[^{}]*\})+)\}/g)].map(m => m[1]);
  assert.ok(frames.length >= 2);
  for (const body of frames) {
    for (const [, decls] of body.matchAll(/\{([^{}]*)\}/g)) {
      for (const decl of decls.split(';').filter(Boolean)) {
        const prop = decl.split(':')[0].trim();
        assert.ok(['transform', 'opacity'].includes(prop), `non-compositor property in keyframes: ${prop}`);
      }
    }
  }
});

test('motion fx never touches learning state or storage', () => {
  assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|vektor-/);
  assert.doesNotMatch(js, /\bfetch\(/);
});

test('decorative nodes are hidden from assistive tech', () => {
  assert.match(js, /layer\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(js, /chip\.setAttribute\('aria-hidden', 'true'\)/);
});

test('tap ripple covers every control, stays decorative and respects reduced motion', () => {
  assert.match(js, /addEventListener\('pointerdown', tapRipple, \{passive: true, capture: true\}\)/);
  assert.match(js, /function tapRipple\(event\) \{\n  if \(event\.button > 0 \|\| reduced\(\)\) return;/);
  assert.match(fxCss, /\.fx-tap-layer\{position:fixed;pointer-events:none;overflow:hidden/);
  assert.match(fxCss, /body\.reduce-motion \.fx-tap-layer\{display:none\}/);
  assert.match(fxCss, /currentColor/);
  assert.match(fxCss, /var\(--accent/);
});
