// Захист від клонів: список офіційних доменів однаковий у pilot_config.js і origin_guard.js,
// а на чужому домені хмара вимикається.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const guard = readFileSync(new URL('../app/origin_guard.js', import.meta.url), 'utf8');
const config = readFileSync(new URL('../app/pilot_config.js', import.meta.url), 'utf8');
const regexOf = (source) => source.match(/OFFICIAL_HOSTS = (\/\^.*?\$\/i)/)[1];

test('official host lists match in guard and cloud config', () => {
  assert.equal(regexOf(guard), regexOf(config));
});

test('official domains pass, clones fail', async () => {
  const {OFFICIAL_HOSTS} = await import('../app/pilot_config.js');
  for (const host of ['axonnmt.com', 'www.axonnmt.com', 'axonnmt.pages.dev', 'abc123.axonnmt.pages.dev', 'sazexs888.github.io', 'localhost']) {
    assert.ok(OFFICIAL_HOSTS.test(host), host);
  }
  for (const host of ['axonnmt.com.evil.net', 'evil-axonnmt.com', 'someone.github.io', 'axon-copy.netlify.app', 'xaxonnmt.com']) {
    assert.ok(!OFFICIAL_HOSTS.test(host), host);
  }
});

test('cloud is disabled on a foreign origin', async () => {
  globalThis.location = {hostname: 'axon-copy.netlify.app'};
  try {
    const mod = await import('../app/pilot_config.js?foreign');
    assert.equal(mod.IS_OFFICIAL_ORIGIN, false);
    assert.equal(mod.PILOT_CLOUD.supabaseUrl, '');
    assert.equal(mod.PILOT_CLOUD.anonKey, '');
  } finally {
    delete globalThis.location;
  }
});
