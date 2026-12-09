// Guards for first-screen performance fixes (Claude, 05.12): LCP and module waterfall.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {dirname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const read = rel => readFileSync(join(APP, rel), 'utf8');
const html = read('index.html');

test('every module of the entry graph is preloaded (no request waterfall on slow phones)', () => {
  const entries = [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map(m => normalize(m[1]));
  const seen = new Set();
  const walk = rel => {
    if (seen.has(rel) || !existsSync(join(APP, rel))) return;
    seen.add(rel);
    for (const m of read(rel).matchAll(/^\s*(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]/gm)) {
      walk(normalize(join(dirname(rel), m[1] || m[2])));
    }
  };
  entries.forEach(walk);
  const preloaded = new Set([...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(m => normalize(m[1])));
  const missing = [...seen].filter(f => !entries.includes(f) && !preloaded.has(f));
  assert.deepEqual(missing, [], `add <link rel="modulepreload"> for: ${missing.join(', ')}`);
});

test('hero text in the static HTML equals the first-run text written by the dashboard (no late LCP repaint)', () => {
  const dash = read('views/dashboard.js');
  const staticCopy = /<p id="home-next-copy">([^<]+)<\/p>/.exec(html)[1];
  const staticTitle = /<h2 id="home-next-title">([^<]+)<\/h2>/.exec(html)[1];
  assert.ok(dash.includes(`'${staticCopy}'`), 'first-run copy differs from views/dashboard.js');
  assert.ok(dash.includes(`'${staticTitle}'`), 'first-run title differs from views/dashboard.js');
  assert.match(dash, /function setTextIfChanged\(el, value\)/);
});

test('welcome dialog opens before the content bundle and without a fade-in', () => {
  const init = read('app_init.js');
  assert.ok(init.indexOf('openFirstRunEarly();') < init.indexOf('await loadApplicationContent'), 'open before content load');
  assert.match(init, /if \(!firstRun\.open\) firstRun\.showModal\(\)/);
  // Clicks on the early dialog are queued until bindEvents and replayed afterwards.
  assert.ok(init.indexOf('replayEarlyFirstRun();') > init.indexOf('bindEvents();'), 'replay after handlers are bound');
  assert.match(read('ui/polish.css'), /dialog\[open\]:not\(\.more-menu\):not\(#first-run-dialog\)\{animation:ui-dialog-in/);
  assert.match(html, /<h2 id="first-run-title">Навчайся у своєму темпі<\/h2>/);
});

test('first visit pre-paints the welcome card before the modules (prefetch.js + styles.css), app_init hands it over', () => {
  assert.match(read('prefetch.js'), /classList\.add\('ax-first-run'\)/);
  assert.match(read('styles.css'), /html\.ax-first-run #first-run-dialog:not\(\[open\]\)\{display:block;position:fixed/);
  const init = read('app_init.js');
  assert.ok(init.indexOf("classList.remove('ax-first-run')") > init.indexOf('openFirstRunEarly();'), 'class dropped after the modal opens');
});

