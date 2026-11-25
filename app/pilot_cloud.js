/** Offline-first upload queue for the research pilot (Supabase REST, no SDK). */
const QUEUE_KEY = 'vektor-pilot-cloud-queue-v1';
const META_KEY = 'vektor-pilot-cloud-meta-v1';
export const CLOUD_TABLES = ['pilot_sessions', 'pilot_attempts', 'pilot_events', 'pilot_surveys'];
const BATCH = 50;

export function cloudConfigured(config) {
  return Boolean(config && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.supabaseUrl || '') && String(config.anonKey || '').length > 20);
}

export function createPilotCloud({config, storage = globalThis.localStorage, fetchImpl = globalThis.fetch?.bind(globalThis), now = () => Date.now()} = {}) {
  const enabled = cloudConfigured(config);
  const base = enabled ? config.supabaseUrl.replace(/\/$/, '') : '';
  const read = (key, fallback) => { try { return JSON.parse(storage?.getItem(key) || 'null') ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { storage?.setItem(key, JSON.stringify(value)); } catch { /* storage full or disabled */ } };
  let flushing = null;
  const headers = () => ({apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}`, 'Content-Type': 'application/json', Prefer: 'return=minimal'});

  function enqueue(table, row) {
    if (!enabled || !CLOUD_TABLES.includes(table) || !row?.id) return false;
    const queue = read(QUEUE_KEY, []);
    if (queue.some(item => item.table === table && item.row.id === row.id)) return false;
    queue.push({table, row}); write(QUEUE_KEY, queue);
    return true;
  }

  async function flushOnce() {
    let queue = read(QUEUE_KEY, []);
    let sent = 0;
    for (const table of CLOUD_TABLES) {
      const rows = queue.filter(item => item.table === table).map(item => item.row);
      for (let i = 0; i < rows.length; i += BATCH) {
        const chunk = rows.slice(i, i + BATCH);
        let response = await fetchImpl(`${base}/rest/v1/${table}`, {method: 'POST', headers: headers(), body: JSON.stringify(chunk)});
        if (response.status === 409) {
          // A row from this batch already arrived earlier (its response was lost). Resend one by one;
          // a duplicate (409) then simply means «already stored».
          let failed = null;
          for (const row of chunk) {
            const single = await fetchImpl(`${base}/rest/v1/${table}`, {method: 'POST', headers: headers(), body: JSON.stringify([row])});
            if (!single.ok && single.status !== 409) { failed = single; break; }
          }
          response = failed || {ok: true, status: 201};
        }
        if (!response.ok) {
          const meta = read(META_KEY, {});
          write(META_KEY, {...meta, lastError: `${response.status}`, lastErrorAt: now()});
          return {sent, pending: read(QUEUE_KEY, []).length, error: response.status};
        }
        const ids = new Set(chunk.map(row => row.id));
        queue = read(QUEUE_KEY, []).filter(item => !(item.table === table && ids.has(item.row.id)));
        write(QUEUE_KEY, queue); sent += chunk.length;
      }
    }
    const meta = read(META_KEY, {});
    write(META_KEY, {...meta, lastSyncAt: now(), lastError: null, synced: (meta.synced || 0) + sent});
    return {sent, pending: queue.length, error: null};
  }

  async function flush() {
    if (!enabled || typeof fetchImpl !== 'function') return {sent: 0, pending: pendingCount(), error: enabled ? 'no-fetch' : 'disabled'};
    if (flushing) return flushing;
    flushing = flushOnce().catch(() => ({sent: 0, pending: pendingCount(), error: 'network'})).finally(() => { flushing = null; });
    return flushing;
  }

  /** Server-side check that the code was issued (RPC is security definer; reveals only true/false). */
  async function checkCode(code) {
    if (!enabled || typeof fetchImpl !== 'function') return null;
    try {
      const response = await fetchImpl(`${base}/rest/v1/rpc/pilot_code_ok`, {method: 'POST', headers: {...headers(), Prefer: 'return=representation'}, body: JSON.stringify({code})});
      if (!response.ok) return null;
      return (await response.json()) === true;
    } catch { return null; }
  }

  function pendingCount() { return read(QUEUE_KEY, []).length; }
  function status() { const meta = read(META_KEY, {}); return {enabled, pending: pendingCount(), synced: meta.synced || 0, lastSyncAt: meta.lastSyncAt || null, lastError: meta.lastError || null}; }

  return {enabled, enqueue, flush, checkCode, status};
}
