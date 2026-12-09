/* Optional BYOK Claude helper. Disabled by default; key never enters exports. */
const STORE = 'vektor-claude-byok-v1';
const SESSION_KEY_STORE = 'vektor-claude-byok-session-key';
// The daily limit resets at local midnight, not at UTC midnight.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const defaults = {enabled: false, consent: false, model: 'claude-haiku-5-5', dailyLimit: 50, day: today(), count: 0, sessionOnly: false};
let inFlight = false;

function readSessionKey() {
  try { return globalThis.sessionStorage?.getItem(SESSION_KEY_STORE) || ''; } catch { return ''; }
}
function writeSessionKey(key) {
  try {
    if (key) globalThis.sessionStorage?.setItem(SESSION_KEY_STORE, key);
    else globalThis.sessionStorage?.removeItem(SESSION_KEY_STORE);
  } catch { /* ignore private mode */ }
}
function read() {
  try {
    const raw = {...defaults, ...(JSON.parse(globalThis.localStorage?.getItem(STORE) || '{}'))};
    if (raw.sessionOnly) {
      delete raw.key;
      const sk = readSessionKey();
      if (sk) raw.key = sk;
    }
    return raw;
  } catch {
    return {...defaults};
  }
}
function write(value) {
  try {
    const copy = {...defaults, ...value};
    if (copy.sessionOnly) delete copy.key;
    globalThis.localStorage?.setItem(STORE, JSON.stringify(copy));
  } catch { /* private mode: settings live for this page only */ }
}
function current() {
  const value = read();
  if (value.day !== today()) {
    value.day = today();
    value.count = 0;
    write(value);
  }
  return value;
}

export function getAiSettings() {
  const value = current();
  return {...value, hasKey: Boolean(value.key)};
}

export function saveAiSettings({enabled, consent, model, dailyLimit, key, sessionOnly}) {
  const previous = current();
  const next = {
    ...previous,
    enabled: Boolean(enabled),
    model: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'].includes(model) ? model : defaults.model,
    dailyLimit: Math.max(1, Math.min(500, Number(dailyLimit) || 50)),
    sessionOnly: Boolean(sessionOnly),
  };
  next.consent = Boolean(consent);
  if (!next.consent) next.enabled = false;
  const trimmedKey = typeof key === 'string' && key.trim() ? key.trim() : (previous.key || '');
  if (next.sessionOnly) {
    delete next.key;
    if (trimmedKey) writeSessionKey(trimmedKey);
  } else {
    writeSessionKey('');
    if (trimmedKey) next.key = trimmedKey;
  }
  write(next);
  return getAiSettings();
}

export function deleteAiKey() {
  const value = current();
  delete value.key;
  value.enabled = false;
  writeSessionKey('');
  write(value);
  return getAiSettings();
}

export async function requestAiExplanation(question, selectedAnswer, {attempted = false, exam = false} = {}) {
  if (inFlight) return null;
  const settings = current();
  if (exam || !attempted || !settings.enabled || !settings.consent || !settings.key || settings.count >= settings.dailyLimit) return null;

  inFlight = true;
  const incremented = {...settings, count: (Number(settings.count) || 0) + 1};
  write(incremented);

  const safeQuestion = {
    prompt: question?.prompt || '',
    choices: Array.isArray(question?.choices) ? question.choices : [],
    selected: selectedAnswer,
  };

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': settings.key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: settings.model,
        max_tokens: 700,
        system: 'Ти навчальний помічник українською. Пояснюй кроками, не вигадуй фактів і не підміняй офіційний ключ. Відповідь коротка й конкретна.',
        messages: [{
          role: 'user',
          content: `Поясни після моєї спроби. Умова: ${safeQuestion.prompt}\nВаріанти: ${safeQuestion.choices.join(' | ')}\nМій вибір: ${selectedAnswer}`,
        }],
      }),
    });
    if (!response.ok) throw new Error(`Claude API HTTP ${response.status}`);
    const data = await response.json();
    const text = Array.isArray(data.content)
      ? data.content.filter(x => x.type === 'text').map(x => x.text).join('\n').trim()
      : '';
    return text || null;
  } catch (err) {
    // Roll back count on network/HTTP failure before a successful response.
    const latest = current();
    latest.count = Math.max(0, (Number(latest.count) || 0) - 1);
    write(latest);
    throw err;
  } finally {
    inFlight = false;
  }
}

function bindSettings() {
  const enabled = document.querySelector('#ai-enabled');
  if (!enabled) return;
  const key = document.querySelector('#ai-key');
  const model = document.querySelector('#ai-model');
  const limit = document.querySelector('#ai-daily-limit');
  const consent = document.querySelector('#ai-consent');
  const sessionOnly = document.querySelector('#ai-session-only');
  const status = document.querySelector('#ai-status');
  const render = () => {
    const s = getAiSettings();
    enabled.checked = s.enabled;
    if (consent) consent.checked = s.consent;
    if (sessionOnly) sessionOnly.checked = Boolean(s.sessionOnly);
    model.value = s.model;
    limit.value = s.dailyLimit;
    status.textContent = s.hasKey
      ? `${s.sessionOnly ? 'Ключ у тимчасовій сесії' : 'Ключ збережено лише на цьому пристрої'} · ${s.count}/${s.dailyLimit} запитів сьогодні`
      : 'Ключ не додано; працюють офлайн-підказки.';
  };
  document.querySelector('#ai-save')?.addEventListener('click', () => {
    saveAiSettings({
      enabled: enabled.checked,
      consent: consent?.checked,
      model: model.value,
      dailyLimit: limit.value,
      key: key.value,
      sessionOnly: sessionOnly?.checked,
    });
    key.value = '';
    render();
  });
  document.querySelector('#ai-delete')?.addEventListener('click', () => {
    deleteAiKey();
    key.value = '';
    render();
  });
  render();
}
if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', bindSettings, {once: true});
