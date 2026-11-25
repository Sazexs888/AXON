import test from 'node:test';
import assert from 'node:assert/strict';
import {createPilotCloud, cloudConfigured} from '../app/pilot_cloud.js';
import {susScore, SUS_ITEMS} from '../app/pilot_sus.js';
import {PILOT_CLOUD} from '../app/pilot_config.js';

const config = {supabaseUrl: 'https://abcd1234.supabase.co', anonKey: 'x'.repeat(40)};
function memoryStorage() { const m = new Map(); return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v))}; }
const ok = status => ({ok: status < 300, status, json: async () => true});

test('config: empty or malformed config keeps the cloud off', () => {
  assert.equal(cloudConfigured({supabaseUrl: '', anonKey: ''}), false);
  assert.equal(cloudConfigured({supabaseUrl: 'http://abc.supabase.co', anonKey: 'x'.repeat(40)}), false);
  assert.equal(cloudConfigured(config), true);
  assert.ok(!/service_role/i.test(JSON.stringify(PILOT_CLOUD)), 'never ship a service_role key');
});

test('disabled cloud never calls the network', async () => {
  let calls = 0;
  const cloud = createPilotCloud({config: {}, storage: memoryStorage(), fetchImpl: async () => { calls++; return ok(201); }});
  assert.equal(cloud.enqueue('pilot_attempts', {id: 'a1'}), false);
  await cloud.flush();
  assert.equal(calls, 0);
});

test('queue survives failures and empties after a successful upload', async () => {
  const storage = memoryStorage(); let fail = true; const bodies = [];
  const fetchImpl = async (url, init) => { bodies.push([url, JSON.parse(init.body)]); return ok(fail ? 503 : 201); };
  const cloud = createPilotCloud({config, storage, fetchImpl});
  assert.ok(cloud.enqueue('pilot_attempts', {id: 'a1', participant_code: 'P01', payload: {}}));
  assert.equal(cloud.enqueue('pilot_attempts', {id: 'a1', participant_code: 'P01', payload: {}}), false, 'dedup by id');
  cloud.enqueue('pilot_surveys', {id: 's1', participant_code: 'P01', payload: {}});
  let r = await cloud.flush();
  assert.equal(r.error, 503); assert.equal(cloud.status().pending, 2);
  fail = false; r = await cloud.flush();
  assert.equal(r.pending, 0); assert.equal(cloud.status().synced, 2);
  assert.ok(bodies.every(([url]) => url.startsWith('https://abcd1234.supabase.co/rest/v1/pilot_')));
});

test('a duplicate (409) batch is resent row by row and counted as stored', async () => {
  const storage = memoryStorage(); const seen = new Set();
  const fetchImpl = async (url, init) => {
    const rows = JSON.parse(init.body);
    if (rows.some(row => seen.has(row.id))) return ok(409);
    rows.forEach(row => seen.add(row.id)); return ok(201);
  };
  const cloud = createPilotCloud({config, storage, fetchImpl});
  seen.add('a1');
  cloud.enqueue('pilot_attempts', {id: 'a1', participant_code: 'P01', payload: {}});
  cloud.enqueue('pilot_attempts', {id: 'a2', participant_code: 'P01', payload: {}});
  const r = await cloud.flush();
  assert.equal(r.pending, 0); assert.ok(seen.has('a2'));
});

test('network exception keeps rows queued', async () => {
  const cloud = createPilotCloud({config, storage: memoryStorage(), fetchImpl: async () => { throw new Error('offline'); }});
  cloud.enqueue('pilot_attempts', {id: 'a1', participant_code: 'P01', payload: {}});
  const r = await cloud.flush();
  assert.equal(r.error, 'network'); assert.equal(cloud.status().pending, 1);
});

test('SUS scoring follows Brooke (1996)', () => {
  assert.equal(SUS_ITEMS.length, 10);
  assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
  assert.equal(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0);
  assert.equal(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
  assert.equal(susScore([4, 2, 4, 2, 4, 2, 4, 2, 4, 2]), 75);
  assert.equal(susScore([4, 2, 4]), null);
  assert.equal(susScore([0, 2, 4, 2, 4, 2, 4, 2, 4, 2]), null);
});

test('shipped Supabase key is the public anon role, never service_role', () => {
  if (!PILOT_CLOUD.anonKey) return;
  const [, body] = PILOT_CLOUD.anonKey.split('.');
  const role = body ? JSON.parse(Buffer.from(body, 'base64url').toString('utf8')).role : null;
  assert.ok(PILOT_CLOUD.anonKey.startsWith('sb_publishable_') || role === 'anon', `unexpected key role: ${role}`);
});
