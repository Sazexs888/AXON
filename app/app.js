// Вектор — browser client of the research prototype.
// Content comes from ../data/seed_content.json (single source shared with the API).
// Learner-model maths lives in model.js; this file only handles state and UI.
import {correctAnswerDisplay, wrongChoiceReason, applyAttempt, explanationText, countedSeconds, countUk, FORMS, pluralUk, hypothesisText, activitySummary, bktParamsFrom, hasPurpose, questionsFor, isEligibleRandomQuestion, attemptAnswerLabel, responseDisplay, bktUpdate, scoreAnswer, confidenceLabel, filterErrorLog, findCycle, latestWrongQuestionIds, randomSample, openHypothesis, planDiagnostic, replayAttempts, resolveHypothesis, selectCardSession, selectTopicQuiz, makeBackup, parseBackupText, makeParticipantId, attemptsToCsv, withFutureParticipantCode, misconceptionForResponse} from './model.js';
import {initializeAttemptHistory} from './attempt_store.js';
import {createStateStore} from './state_store.js';
import {dashboardRecommendations, masteryReviewStatus} from './recommenders.js';
import {makePilotExport, pilotVariant, shouldRecordRecommendation, validPilotCode, isPilotSubjectInScope, pilotAttemptRow, pilotEventInScope, pilotEventRow} from './pilot.js';
import {createPilotCloud} from './pilot_cloud.js';
import {PILOT_CLOUD} from './pilot_config.js';
import {SUS_ITEMS, susScore} from './pilot_sus.js';
import {choosePlacementQuestion, placementShouldStop, placementPoolIsSufficient} from './placement.js';
import {createCardsController} from './cards.js';
import {isPracticeHotkeyTargetInteractive, practiceHotkey} from './keyboard.js';
import {EXAM_DRAFT_KEY, parseExamDraft, serializeExamDraft} from './session_draft.js';
import {installMathRendering, formatNumericOption} from './math_render.js';
import {loadApplicationContent} from './content_loader.js';
import {$, $$, percent, masteryPercent, escapeHTML, escapeAttr, resultRing, emptyStateMarkup, showToast} from './dom.js';
import {APP_VERSION, STORE_KEY, LEGACY_STORE_KEY, subjectColors, glyphs, pageNames, MODE_LABELS, defaultState} from './app_state.js';
import {playFeedbackSound as playSound, createAmbientSoundController} from './sound.js';
import {applyAppearance, renderProfile, THEMES, resolveTheme} from './appearance.js';
import {allTopics as listTopics, getSubject as findSubject, topicById as findTopic} from './content_queries.js';
import {createFeedbackRenderer} from './feedback.js';
import {createQuizRenderer} from './quiz.js';
import {createQuestionResponseRenderer} from './question_response.js';
import {createPlacementController} from './placement_ui.js';
import {buildNmt2026Practice} from './exam_builder.js';
import {createDiagnosticView} from './views/diagnostics.js';
import {createErrorLogView} from './views/error_log.js';
import {createLessonView, LESSON_STEPS} from './views/lesson.js';
import {createProgressView} from './views/progress.js';
import {createSubjectsView} from './views/subjects.js';
import {createSubjectHubView} from './views/subject_hub.js';
import {createKnowledgeMap} from './views/knowledge_map.js';
import {createCourse} from './course.js';
import {TEXTURES} from './visual_textures.js';
import {questionCounterLabel, nextAfterAnswerLabel, taskCountLabel, shortExplanation} from './practice_labels.js';

let content = {subjects: []};
let bkt = null; // set only from content.models.bkt in init(); no fallback numbers
let state = defaultState();
const ambientSound = createAmbientSoundController({onState: active => {
  if (state.soundscape) state.soundscape.enabled = active !== 'off';
  const button = document.querySelector('#soundscape-toggle');
  if (button) { button.textContent = active === 'off' ? 'Увімкнути фоновий звук' : 'Зупинити фоновий звук'; button.setAttribute('aria-pressed', String(active !== 'off')); }
  saveState();
}});
let selectedSubject = 'math';
let progressSubjectFilter = 'all';
let onboardingStep = 0;
let currentQuestion = null;
let selectedAnswer = null;
let questionPool = [];
let poolIndex = 0;
let session = {mode: 'learn', answered: 0, correct: 0, started: Date.now()};
let placement = null;
let questionClock = Date.now();
let toastTimer;
let attemptStore = null;
let attemptStorageMode = 'starting';
let attemptStorageReady = false;
const pendingAttemptWrites = [];
let recommendationEvents = [];
const recommendationObservers = new WeakMap();
let stateChannel = null;
let sessionClock = null;
let pendingExamType = null;
// Accept both /app/?pilot=1#/home and the hash form #/home?pilot=1 teachers tend to paste.
const pilotRequested = new URLSearchParams(location.search).get('pilot') === '1' || new URLSearchParams(location.hash.split('?')[1] || '').get('pilot') === '1';
const pilotCloud = createPilotCloud({config: PILOT_CLOUD});
let pilotFlushTimer = null;
function schedulePilotFlush(delay = 3000) {
  if (!pilotCloud.enabled || !state.pilot?.enabled) return;
  clearTimeout(pilotFlushTimer);
  pilotFlushTimer = setTimeout(() => { void pilotCloud.flush().then(() => renderPilotStatus()); }, delay);
}
function queuePilotAttempt(attempt) {
  if (!pilotCloud.enabled || !state.pilot?.enabled || !isPilotSubjectInScope(attempt.subject)) return;
  if (pilotCloud.enqueue('pilot_attempts', {id: attempt.id, participant_code: state.pilot.code, payload: pilotAttemptRow(attempt, state.pilot.code)})) schedulePilotFlush();
}
async function backfillPilotCloud() {
  if (!pilotCloud.enabled || !state.pilot?.enabled) return;
  const flag = `vektor-pilot-cloud-backfill-${state.pilot.code}`;
  try { if (localStorage.getItem(flag)) { schedulePilotFlush(500); return; } } catch { /* storage disabled */ }
  const all = attemptStore ? await attemptStore.getAll().catch(() => state.attempts) : state.attempts;
  all.filter(row => row.participantId === state.pilot.code).forEach(queuePilotAttempt);
  try { localStorage.setItem(flag, new Date().toISOString()); } catch { /* storage disabled */ }
  schedulePilotFlush(500);
}
window.addEventListener('online', () => schedulePilotFlush(500));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') schedulePilotFlush(0); });
setInterval(() => { if (pilotCloud.status().pending) schedulePilotFlush(0); }, 60000);
document.addEventListener('vektor:reference', () => { if (session.mode !== 'exam' || session.assisted) session.helpUsed = true; });

function recordRecommendationEvent(event) {
  if (!state.pilot?.enabled || !attemptStore?.putRecommendationEvent) return;
  const row = {id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, participantId: state.pilot.code, timestamp: Date.now(), variant: state.recommenderVariant, contentVersion: content.content_version || 'unknown', ...event};
  recommendationEvents.unshift(row);
  if (pilotCloud.enabled && pilotEventInScope(row) && pilotCloud.enqueue('pilot_events', {id: row.id, participant_code: state.pilot.code, payload: pilotEventRow(row)})) schedulePilotFlush();
  void attemptStore.putRecommendationEvent(row).catch(error => console.warn('Не вдалося зберегти подію рекомендації', error));
}

function maybeRecordRecommendationShown(topicIds, element) {
  if (!state.pilot?.enabled || !attemptStore || !element || typeof IntersectionObserver !== 'function') return;
  const now = Date.now();
  if (!shouldRecordRecommendation(recommendationEvents, topicIds, now)) return;
  const oldObserver = recommendationObservers.get(element);
  oldObserver?.observer.disconnect(); clearTimeout(oldObserver?.timer);
  const record = {observer: null, timer: null};
  const observer = new IntersectionObserver(entries => {
    const entry = entries[0];
    const visible = entry?.isIntersecting && entry.intersectionRatio >= 0.5 && document.visibilityState === 'visible';
    if (!visible) { clearTimeout(record.timer); record.timer = null; return; }
    if (record.timer) return;
    record.timer = setTimeout(() => {
      observer.disconnect();
      if (element.isConnected && $('#page-home').classList.contains('active') && document.visibilityState === 'visible') {
        recordRecommendationEvent({action: 'shown', shownTopicIds: [...topicIds]});
      }
    }, 1000);
  }, {threshold: [0.5]});
  record.observer = observer;
  recommendationObservers.set(element, record);
  observer.observe(element);
}


// Inside an embedded, sandboxed frame (the in-chat preview) the browser silently blocks downloads and
// printing. Say so and offer the clipboard instead of a button that appears to do nothing.
const inEmbeddedFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
async function saveTextFile(text, filename, type, okMessage) {
  if (inEmbeddedFrame) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`У вбудованому вікні браузер не дає завантажити файл, тому вміст «${filename}» скопійовано в буфер обміну. Встав його в нотатку або відкрий AXON у звичайній вкладці.`);
    } catch {
      showToast('У вбудованому вікні браузер блокує завантаження файлів. Відкрий AXON у звичайній вкладці, щоб зберегти копію.');
    }
    return false;
  }
  const blob = new Blob([type.startsWith('text/csv') ? '\uFEFF' + text : text], {type});
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
  if (okMessage) showToast(okMessage);
  return true;
}

async function exportPilotFile() {
  const allAttempts = attemptStore ? await attemptStore.getAll().catch(() => state.attempts) : state.attempts;
  const attempts = allAttempts.filter(row => row.participantId === state.pilot.code && isPilotSubjectInScope(row.subject));
  const allEvents = attemptStore ? await attemptStore.getRecommendationEvents().catch(() => recommendationEvents) : recommendationEvents;
  recommendationEvents = allEvents;
  const participantEvents = allEvents.filter(row => row.participantId === state.pilot.code
    && (!row.topicId || String(row.topicId).startsWith('math.'))
    && (row.shownTopicIds || []).every(id => String(id).startsWith('math.')));
  const exportedAt = new Date().toISOString();
  // The assignment is deterministic from the participant code.  Do not trust
  // a possibly stale/imported UI preference when exporting a pilot record.
  const assignedVariant = pilotVariant(state.pilot.code);
  const bundle = makePilotExport({participantId: state.pilot.code, exportedAt, contentVersion: content.content_version || 'unknown', bktVersion: bkt.version, variant: assignedVariant, attempts, recommendationEvents: participantEvents, consentAt: state.pilot.consentedAt, pilotStartedAt: state.pilot.startedAt, appVersion: APP_VERSION, sus: state.pilot.sus || null});
  const saved = await saveTextFile(JSON.stringify(bundle, null, 2), `vektor-pilot-${state.pilot.code}-${exportedAt.slice(0, 10)}.json`, 'application/json', pilotCloud.enabled ? 'Файл пілоту завантажено на цей пристрій.' : 'Файл пілоту завантажено на цей пристрій. Дані нікуди не надсилались.');
  if (saved) { state.pilot.lastExportAt = exportedAt; saveState(); renderPilotStatus(); }
}

function renderPilotStatus() {
  const target = $('#pilot-status');
  if (!target) return;
  const hasArchivedPilot = !state.pilot?.enabled && Boolean(state.pilot?.code) && state.attempts.some(attempt => attempt.participantId === state.pilot.code);
  $('#export-pilot').hidden = !state.pilot?.enabled && !hasArchivedPilot;
  $('#export-pilot').textContent = state.pilot?.enabled ? 'Завантажити дані для дослідження' : 'Завантажити мої дані пілоту';
  $('#leave-pilot').hidden = !state.pilot?.enabled;
  $('#start-pilot').hidden = !!state.pilot?.enabled;
  if (!state.pilot?.enabled) { target.textContent = 'Режим пілоту вимкнено.'; return; }
  const started = Date.parse(state.pilot.startedAt || '') || Date.now();
  const days = Math.max(1, Math.floor((Date.now() - started) / 86400000) + 1);
  const last = state.pilot.lastExportAt ? new Date(state.pilot.lastExportAt).toLocaleDateString('uk-UA') : 'ще не завантажували';
  const count = state.attempts.filter(attempt => attempt.participantId === state.pilot.code).length;
  const cloud = pilotCloud.status();
  const where = !cloud.enabled ? 'Дані зберігаються лише на цьому пристрої.'
    : cloud.pending ? `Надіслано в базу дослідження: ${cloud.synced}; чекають надсилання: ${cloud.pending} (надішлються, щойно буде інтернет).`
    : `Усі відповіді надіслано в базу дослідження (${cloud.synced}).`;
  const sus = state.pilot.sus ? ` Анкету зручності пройдено.` : count >= 20 ? ' Анкета зручності чекає на тебе — 2 хвилини.' : '';
  target.textContent = `Код ${state.pilot.code} · пілот лише з математики · день ${days} · ${count} відповідей · останній експорт: ${last}. ${where}${sus}`;
  const susButton = $('#pilot-sus-open'); if (susButton) susButton.hidden = !state.pilot.enabled || Boolean(state.pilot.sus);
}

// ---------- helpers ----------
function playFeedbackSound(correct) { playSound(correct, state.sound, state.soundStyle); }
function allTopics() { return listTopics(content); }
function learnerTopics() {
  const selected = new Set(Array.isArray(state.selectedSubjects) && state.selectedSubjects.length ? state.selectedSubjects : ['math', 'english', 'ukrainian', 'history']);
  return allTopics().filter(topic => selected.has(topic.subjectId));
}
function getSubject(id) { return findSubject(content, id); }
function topicById(id) { return findTopic(content, id); }
/** {p, n}: n = number of observations; n === 0 means "no data yet", p is only the model prior. */
let pilotMasteryCache = {signature: '', values: {}};
function learnerAttempts() {
  return state.pilot?.enabled ? state.attempts.filter(attempt => String(attempt.participantId || '').toUpperCase() === state.pilot.code) : state.attempts;
}
function getMastery(topic) {
  if (!state.pilot?.enabled) return state.mastery[topic.id] || {p: bkt.p_init, n: 0};
  const attempts = learnerAttempts();
  const signature = `${state.pilot.code}|${attempts.length}|${attempts[0]?.id || ''}`;
  if (pilotMasteryCache.signature !== signature) pilotMasteryCache = {signature, values: replayAttempts(attempts, bkt)};
  return pilotMasteryCache.values[topic.id] || {p: bkt.p_init, n: 0};
}
function masteryDeltaMarkup(topicIds, startedAt) {
  const ids = [...new Set(topicIds)].filter(Boolean);
  const attempts = learnerAttempts();
  const before = replayAttempts(attempts.filter(a => Number(a.timestamp) < startedAt), bkt);
  const after = replayAttempts(attempts, bkt);
  const rows = ids.map(id => {
    const prior = before[id] || {p: bkt.p_init, n: 0};
    const current = after[id] || {p: bkt.p_init, n: 0};
    return {id, prior, current};
  }).filter(row => row.current.n >= 3);
  if (!rows.length) return '<section class="mastery-delta"><h3>Зміна оцінки тем</h3><p>Замало даних: для показу потрібні щонайменше 3 відповіді на тему.</p></section>';
  return `<section class="mastery-delta"><h3>Зміна попередньої оцінки тем</h3><p>Оцінка моделі до та після сесії; це не доказ причинного ефекту навчання.</p><ul>${rows.map(({id,prior,current}) => {
    const delta = Math.round((current.p - prior.p) * 100);
    const beforeText = prior.n >= 3 ? `${masteryPercent(prior.p)}%` : 'ще замало даних';
    return `<li><b>${escapeHTML(topicById(id)?.title || id)}</b>: ${beforeText} → ${masteryPercent(current.p)}% (${delta > 0 ? '+' : ''}${delta} в. п.; ${current.n} ${pluralUk(current.n, ['відповідь', 'відповіді', 'відповідей'])})</li>`;
  }).join('')}</ul></section>`;
}
function placementDeltaMarkup(run) {
  const rows = new Map();
  for (const skill of run.skills) {
    const row = rows.get(skill.topic) || {before: 0, after: 0, skills: 0, observed: 0};
    row.before += run.initialStates.get(skill.id) ?? bkt.p_init;
    row.after += run.states.get(skill.id) ?? bkt.p_init;
    row.skills++;
    row.observed += run.evidence.get(skill.id) || 0;
    rows.set(skill.topic, row);
  }
  const eligible = [...rows].filter(([, row]) => row.observed >= 3);
  if (!eligible.length) return '<section class="mastery-delta"><h3>Зміна оцінки тем</h3><p>Замало даних: під час цієї діагностики потрібно щонайменше 3 відповіді на тему.</p></section>';
  return `<section class="mastery-delta"><h3>Зміна оцінки тем</h3><p>Власні оцінки діагностичної моделі до та після відповідей, не доказ причинного ефекту навчання.</p><ul>${eligible.map(([id,row]) => {
    const before = row.before / row.skills, after = row.after / row.skills, delta = Math.round((after - before) * 100);
    return `<li><b>${escapeHTML(topicById(id)?.title || id)}</b>: ${percent(before)}% → ${percent(after)}% (${delta > 0 ? '+' : ''}${delta} в. п.; ${row.observed} ${pluralUk(row.observed, ['відповідь', 'відповіді', 'відповідей'])})</li>`;
  }).join('')}</ul></section>`;
}

function createPlacement() {
  return createPlacementController({allQuestions, content, bkt, hasPurpose, placementPoolIsSufficient, placementShouldStop, choosePlacementQuestion,
    topicById, $, escapeHTML, percent, pluralUk, resultRing, placementDeltaMarkup, bktUpdate,
    recordAnswer, saveState, refreshAfterAnswer, renderQuiz, getState: () => state});
}

// ---------- persistence ----------
const stateStore = createStateStore({topicById, notify: message => stateChannel?.postMessage(message)});
function storageGet(key) { return stateStore.storageGet(key); }
function loadState() { return stateStore.loadState(); }
function repairState(loaded) { return stateStore.repairState(loaded); }
function saveState() { return stateStore.saveState(state); }

function setupStateChannel() {
  if (typeof BroadcastChannel !== 'function') return;
  stateChannel = new BroadcastChannel('vektor');
  stateChannel.onmessage = async () => {
    try {
      const saved = JSON.parse(storageGet(STORE_KEY) || 'null');
      if (!saved) return;
      state = repairState({...defaultState(), ...saved});
      const indexedAttempts = attemptStore ? await attemptStore.getAll().catch(() => []) : [];
      state.attempts = [...new Map([...state.attempts, ...indexedAttempts].map(row => [row.id, row])).values()]
        .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
      state.mastery = replayAttempts(state.attempts, bkt);
      recommendationEvents = attemptStore?.getRecommendationEvents ? await attemptStore.getRecommendationEvents().catch(() => recommendationEvents) : recommendationEvents;
      $('#participant-code').value = state.participantId;
      renderPilotStatus(); applyPreferences(); updateDashboard(); renderTopics(); renderCards(); renderErrorLog(); renderDiagnosticCenter();
    } catch (error) { console.warn('Не вдалося оновити стан з іншої вкладки', error); }
  };
  window.addEventListener('storage', event => { if (event.key === STORE_KEY) stateChannel?.postMessage({type: 'state'}); });
}

async function persistAttempt(attempt) {
  if (!attemptStore) {
    state.attempts = state.attempts.slice(0, 200);
    return;
  }
  try { await attemptStore.put(attempt); stateChannel?.postMessage({type: 'state'}); }
  catch (error) {
    console.warn('Повну історію не вдалося записати в IndexedDB', error);
    attemptStore.close(); attemptStore = null; attemptStorageMode = 'limited';
    state.attempts = state.attempts.slice(0, 200); saveState(); renderAttemptStorageStatus();
  }
}

async function initializeAttemptStorage() {
  const result = await initializeAttemptHistory({
    localAttempts: [...state.attempts], participantId: state.participantId,
    pendingAttempts: () => pendingAttemptWrites.splice(0),
  });
  attemptStore = result.store; attemptStorageMode = result.mode; state.attempts = result.attempts;
  if (attemptStore?.getRecommendationEvents) recommendationEvents = await attemptStore.getRecommendationEvents().catch(() => []);
  attemptStorageReady = true;
  void backfillPilotCloud();
  if (result.warning) console.warn('IndexedDB недоступна; історія обмежена локальним сховищем', result.warning);
  saveState();
  renderAttemptStorageStatus();
}

function renderAttemptStorageStatus() {
  const el = $('#attempt-storage-status');
  if (!el) return;
  const full = attemptStorageMode === 'indexeddb';
  const starting = attemptStorageMode === 'starting';
  el.textContent = starting ? 'Перевіряємо локальне сховище…' : full
    ? `Повна історія зберігається на цьому пристрої · ${state.attempts.length} спроб.`
    : 'Повне сховище недоступне. У цьому браузері зберігаються лише останні 200 спроб.';
  el.classList.toggle('storage-warning', !full && !starting);
}

/**
 * Store one observation. Only learning facts are kept: topic, question, chosen option,
 * correctness, time and mode — no personal data. Returns the stored attempt.
 */
function recordAnswer(question, subjectId, correct, seconds, {chosen = null, response = chosen, score = null, max = null, chosenText = null, mode = session.mode, hypothesis = null, assisted = false} = {}) {
  const questionSkills = [...(question.skills || content.math_question_skills?.[question.id] || [])];
  // Same rule as replayAttempts(): a reload must not change the estimate.
  const known = id => state.mastery[id] ? {...state.mastery[id]} : {p: getMastery({id}).p, n: getMastery({id}).n};
  const scratch = {[question.topic]: known(question.topic)};
  for (const skillId of questionSkills) scratch[skillId] = known(skillId);
  applyAttempt(scratch, {topic: question.topic, skills: questionSkills, correct, assisted}, bkt);
  Object.assign(state.mastery, scratch);
  const timestamp = Date.now();
  const resolvedText = chosenText ?? (Number.isInteger(chosen) ? question.choices?.[chosen] : Array.isArray(response) ? response.join(', ') : response && typeof response === 'object' ? JSON.stringify(response) : response == null ? null : String(response));
  const misconceptionId = !correct ? misconceptionForResponse(question, chosen ?? response) : '';
  const attempt = {id: `a${timestamp.toString(36)}${Math.random().toString(36).slice(2, 6)}`, participantId: state.participantId, topic: question.topic, question: question.id, subject: subjectId, skills: questionSkills, chosen, response, score, max, chosenText: resolvedText, contentVersion: content.content_version || 'unknown', correct, assisted: Boolean(assisted), selfScore: assisted ? 0 : (correct ? 1 : 0), errorType: correct ? 'Правильно' : question.error, errorTypeId: correct ? '' : (question.error_type || ''), misconceptionId, seconds, mode, timestamp};
  if (hypothesis) attempt.hypothesis = hypothesis;
  state.attempts.unshift(attempt);
  queuePilotAttempt(attempt);
  if (!attemptStorageReady) pendingAttemptWrites.push(attempt);
  else if (attemptStore) void persistAttempt(attempt);
  else state.attempts = state.attempts.slice(0, 200);
  state.totalSeconds = Math.min(Number.MAX_SAFE_INTEGER, state.totalSeconds + countedSeconds(seconds));
  state.minutes = Math.floor(state.totalSeconds / 60);
  renderPilotStatus();
  return attempt;
}

// ---------- preferences ----------
function applyPreferences() {
  const palette = applyAppearance(state);
  document.documentElement.dataset.reduceMotion = String(Boolean(state.reduceMotion));
  document.body.dataset.backgroundMotion = state.profile.visualMotion === 'aurora' && !motionIsReduced() ? 'aurora' : 'calm';
  const petWidget = document.querySelector('[data-pet-widget]'); if (petWidget) { const petCharacter = state.profile.petCharacter || 'atomik'; petWidget.dataset.petCharacter = petCharacter; petWidget.style.opacity = String(Math.max(0.4, Math.min(1, Number(state.profile.petOpacity ?? 1)))); document.dispatchEvent(new CustomEvent('vektor:pet-settings', {detail: {enabled: state.profile.petEnabled !== false, scale: Math.max(2, Math.min(4, Number(state.profile.petScale) || 3)), opacity: Number(state.profile.petOpacity ?? 1), style: state.profile.petStyle || 'hd', rememberPosition: state.profile.petRememberPosition !== false}})); document.dispatchEvent(new CustomEvent('vektor:pet-character', {detail: {id: petCharacter}})); }
  const textureId = state.profile.texture || 'none';
  document.body.dataset.texture = textureId;
  const textureIntensity = Math.max(0, Math.min(1, Number(state.profile.textureIntensity ?? 0.04) * 8));
  const textureColor = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#64748b';
  document.documentElement.style.setProperty('--texture-image', TEXTURES[textureId]?.css(textureColor, textureIntensity) || 'none');
  document.documentElement.style.setProperty('--texture-opacity', String(Number(state.profile.textureIntensity ?? 0.04)));
  $('#background-texture').value = state.profile.texture || 'none';
  $('#texture-intensity').value = String(Math.round(Number(state.profile.textureIntensity ?? 0.04) * 100));
  $('#background-motion').value = state.profile.visualMotion === 'aurora' ? 'aurora' : 'calm';
  $('#background-motion').disabled = motionIsReduced();
  $('#sound-setting').setAttribute('aria-checked', String(state.sound));
  $('#motion-setting').setAttribute('aria-checked', String(state.reduceMotion));
  $$('[data-theme-choice]').forEach(b => { const on = b.dataset.themeChoice === palette; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on)); });
  $$('.color-dot[data-accent]').forEach(b => { const on = b.dataset.accent === state.accent && !state.profile.customAccent; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  const customAccent = $('#custom-accent'); if (customAccent) customAccent.value = /^#[0-9a-f]{6}$/i.test(state.profile.customAccent || '') ? state.profile.customAccent : '#9a81ff';
  const rgbHex = /^#[0-9a-f]{6}$/i.test(state.profile.customAccent || '') ? state.profile.customAccent : '#9a81ff';
  const rgb = [1,3,5].map(i => parseInt(rgbHex.slice(i,i+2),16));
  ['r','g','b'].forEach((key,i) => { const slider=$(`#accent-${key}`), output=$(`#accent-${key}-value`); if(slider) slider.value=String(rgb[i]); if(output) { output.value=String(rgb[i]); output.textContent=String(rgb[i]); } });
  const hexOutput=$('#accent-hex-value'); if(hexOutput) hexOutput.textContent=rgbHex.toLowerCase();
  $('#daily-goal').value = String(state.dailyGoal);
  $('#feedback-sound-style').value = state.soundStyle || 'soft';
  $('#sound-toggle').style.color = state.sound ? 'var(--accent)' : '';
  $('#sound-toggle').setAttribute('aria-pressed', String(state.sound));
  renderProfile(state);
}
let timedThemeRefresh = null;
function scheduleTimedThemeRefresh() {
  clearTimeout(timedThemeRefresh); timedThemeRefresh = null;
  if (state.themeMode !== 'time') return;
  const now=new Date(),next=new Date(now); next.setMinutes(0,0,0); next.setHours(next.getHours()+1);
  timedThemeRefresh=setTimeout(()=>{applyPreferences();scheduleTimedThemeRefresh();},Math.max(1000,next.getTime()-now.getTime()));
}

// ---------- subjects & topics ----------
function renderSubjectCards() {
  subjectsView.renderSubjectCards();
  $$('[data-practice-subject]').forEach(b => b.addEventListener('click', async () => { if (!await ensureSubjectContent(b.dataset.practiceSubject)) return; setMode('learn'); startPractice(b.dataset.practiceSubject); }));
}
function renderTopics() { return subjectsView.renderTopics(); }
async function ensureSubjectOfficialContent(subjectId) {
  if (subjectId === 'math') {
    if (!content.ensureOfficialMathLoaded) return true;
    try { await content.ensureOfficialMathLoaded(); return true; }
    catch (error) { console.error('Не вдалося завантажити офіційні завдання з математики', error); showToast('Не вдалося завантажити офіційний банк. Перевір з’єднання й спробуй ще раз.'); return false; }
  }
  return ensureSubjectContent(subjectId);
}
async function openSubjectHub(subjectId) {
  const subject = getSubject(subjectId);
  const epoch = navEpoch;
  if (!subject || !await ensureSubjectOfficialContent(subjectId) || epoch !== navEpoch) return;
  selectedSubject = subjectId;
  renderTopics();
  $('#subject-hub-topic-list').innerHTML = $('#topic-list').innerHTML;
  subjectHubView.render(subject);
  navigate('subject-hub');
}
function startOfficialYearPractice(subjectId, year) {
  cancelPendingStarts();
  const subject = getSubject(subjectId);
  const questions = (subject?.questions || []).filter(question => Number(question.format_year) === Number(year)
    && question.source && /^(ucocyao|lrczno|zno)-/.test(question.source));
  if (!questions.length) { showToast(`Для ${year} року в цьому предметі завдань поки немає.`); return; }
  selectedSubject = subjectId;
  lessonView = null;
  setMode('learn');
  questionPool = questions.map(question => ({...question, subjectId}));
  poolIndex = 0;
  session = {mode: 'learn', answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true};
  showQuestion();
  navigate('practice');
}

// ---------- recommendations & dashboard ----------
function renderRecommendations() {
  const recs = nextFocusTopics(1);
  maybeRecordRecommendationShown(recs.map(topic => topic.id), $('#recommendation-list'));
  const icons = ['↗', '⌁', '✦'];
  $('#recommendation-list').innerHTML = recs.map((t, i) => `<div class="recommendation-row"><span class="recommendation-badge" aria-hidden="true">${icons[i]}</span><span class="recommendation-copy"><b>${escapeHTML(t.title)}</b><small>${escapeHTML(t.subjectTitle)} · ${escapeHTML(t.reason)}${t.observations ? ` · ${escapeHTML(t.confidence.text)}` : ''}</small></span><span class="recommendation-actions"><button class="recommendation-cta" data-recommend-topic="${escapeAttr(t.id)}" aria-label="Тренувати тему ${escapeAttr(t.title)}">Тренувати →</button><button class="lesson-link" data-route-topic="${escapeAttr(t.id)}" aria-label="Урок з нуля: ${escapeAttr(t.title)}">Урок з нуля</button></span></div>`).join('');
  $$('[data-recommend-topic]').forEach(b => b.addEventListener('click', async () => {
    recordRecommendationEvent({action: 'open', topicId: b.dataset.recommendTopic, shownTopicIds: recs.map(topic => topic.id)});
    const t = topicById(b.dataset.recommendTopic);
    if (!await ensureSubjectContent(t.subjectId)) return;
    selectedSubject = t.subjectId; setMode('learn'); startPractice(t.subjectId, t.id); navigate('practice');
  }));
}
function renderLearningRoute() {
  const panel=$('#learning-route'); if(!panel) return;
  // The next topic itself is shown once, in «Наступний крок» (#recommendation-list).
  // This block only appears to resume a started zero-to-hero route.
  const resumeTopic = state.zeroRoute && topicById(state.zeroRoute.topicId);
  panel.hidden=Boolean(state.pilot?.enabled) || !resumeTopic;
  if(panel.hidden) return;
  const recommendations=cachedRecommendations(3).slice(0,1);
  const resume = state.zeroRoute && topicById(state.zeroRoute.topicId);
  $('#route-items').innerHTML = resume
    ? `<div class="recommendation-row"><span class="recommendation-badge" aria-hidden="true">↻</span><span class="recommendation-copy"><b>Продовжити: ${escapeHTML(resume.title)}</b><small>Маршрут збережено на кроці «${escapeHTML(state.zeroRoute.stage === 'lesson' ? 'урок' : state.zeroRoute.stage === 'base' ? 'базові завдання' : 'коротка перевірка')}».</small></span><button class="recommendation-cta" data-zero-resume>Продовжити →</button><button class="lesson-link" data-zero-cancel>Скинути</button></div>`
    : recommendations.length ? recommendations.map(topic=>`<div class="recommendation-row"><span class="recommendation-badge" aria-hidden="true">1</span><span class="recommendation-copy"><b>${escapeHTML(topic.title)}</b><small>${escapeHTML(topic.subjectTitle)} · ${escapeHTML(topic.reason)}</small></span><button class="recommendation-cta" data-route-topic="${escapeHTML(topic.id)}">Вчити з нуля →</button><button class="lesson-link" data-weak-topic="${escapeHTML(topic.id)}">5 завдань</button></div>`).join('') : emptyStateMarkup('Поки немає наступного кроку', 'Кілька відповідей допоможуть скласти корисніший маршрут.', 'Почати практику', 'practice');
  maybeRecordRecommendationShown(recommendations.map(topic=>topic.id), $('#route-items'));
}
async function startZeroRoute(topicId, stage = 'lesson') {
  cancelPendingStarts();
  const topic = topicById(topicId);
  if (!topic) return;
  if (!await ensureSubjectContent(topic.subjectId)) return;
  if (topic.subjectId === 'math' && !await ensureGeneratedMathContent()) return;
  if (topic.subjectId === 'math' && content.ensureOfficialMathLoaded) {
    try { await content.ensureOfficialMathLoaded(2026); }
    catch (error) { console.error('Не вдалося підготувати офіційні завдання маршруту', error); }
  }
  state.zeroRoute = state.zeroRoute?.topicId === topicId ? state.zeroRoute : {topicId, startedAt: Date.now(), stage: 'lesson', lessonStep: 0, baseCorrect: 0, baseSeen: [], checkSeen: [], checkCorrect: 0};
  state.zeroRoute.startedAt ||= Date.now();
  state.zeroRoute.stage = stage;
  saveState();
  if (stage === 'lesson') { openLesson(topicId, state.zeroRoute.lessonStep || 0); return; }
  startZeroRouteQuestions(stage);
}
function startZeroRouteQuestions(stage) {
  cancelPendingStarts();
  const route = state.zeroRoute, topic = topicById(route?.topicId);
  if (!route || !topic) return;
  let pool = allQuestions().filter(q => q.topic === topic.id && q.source !== 'ucocyao-nmt-2026-math-demo' && hasPurpose(q, 'practice') && !hasPurpose(q, 'exam') && !hasPurpose(q, 'lesson_check') && (q.type || 'single_choice') === 'single_choice');
  if (!route.skillId) {
    const counts = new Map();
    for (const q of pool) for (const skill of q.skills || []) counts.set(skill, (counts.get(skill) || 0) + 1);
    route.skillId = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }
  const sameSkill = pool.filter(q => !route.skillId || (q.skills || []).includes(route.skillId));
  if (sameSkill.length >= 3) pool = sameSkill;
  const preferred = pool.filter(q => q.id.startsWith('gen.'));
  const already = new Set(stage === 'base' ? route.baseSeen : route.checkSeen);
  const candidates = [...preferred, ...pool.filter(q => !preferred.includes(q))].filter(q => !already.has(q.id));
  const needed = stage === 'base' ? 3 : 2;
  if (candidates.length < needed) { showToast('Для цього маршруту поки бракує різних тренувальних завдань.'); return; }
  questionPool = randomSample(candidates, needed).map(q => ({...q, subjectId: topic.subjectId}));
  poolIndex = 0; selectedSubject = topic.subjectId;
  route.stage = stage;
  if (stage === 'base') { route.baseSeen.push(...questionPool.map(q => q.id)); route.baseCorrect = 0; }
  else { route.checkSeen.push(...questionPool.map(q => q.id)); route.checkCorrect = 0; }
  saveState();
  session = {mode: 'zeroRoute', routeStage: stage, answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true, correctStreak: 0};
  $('#exam-note').hidden = false;
  $('#exam-note').textContent = stage === 'base' ? 'Крок 2 із 3 · три базові завдання. Після помилки маршрут підбере інші числа.' : 'Крок 3 із 3 · коротка перевірка з двох інших завдань.';
  setMode('learn'); showQuestion(); requestReveal(); navigate('practice');
}
async function resumeZeroRoute() {
  const route = state.zeroRoute;
  if (!route) return;
  await startZeroRoute(route.topicId, route.stage || 'lesson');
}
function finishZeroRoute() {
  const route = state.zeroRoute, topic = topicById(route?.topicId);
  const correct = session.correct, total = session.answered;
  const mastery = getMastery({id: route?.topicId});
  const officialAvailable = allQuestions().some(q => q.topic === route?.topicId && q.source === 'ucocyao-nmt-2026-math-demo');
  state.zeroRoute = null; saveState();
  session.finished = true; session.collectionFinished = true;
  $('#question-topic').textContent = 'МАРШРУТ ЗАВЕРШЕНО';
  $('#question-prompt').textContent = correct === total ? 'Базову перевірку пройдено' : 'Маршрут завершено — тему можна ще потренувати';
  $('#answer-list').innerHTML = '';
  const feedback = $('#answer-feedback'); feedback.hidden = false; feedback.className = 'answer-feedback';
  feedback.innerHTML = `${resultRing(correct, total, 'Коротка перевірка')}${masteryDeltaMarkup([route?.topicId], route?.startedAt || session.started)}<p>${correct === total ? 'Гарна робота. Базовий маршрут завершено.' : 'Це не діагноз. Переглянь пояснення й повтори тему у зручному темпі.'}</p>${correct === total && officialAvailable && mastery.n >= 3 && mastery.p >= 0.8 ? `<button class="primary-button" data-official-topic="${escapeHTML(topic.id)}">Спробувати завдання рівня НМТ →</button>` : ''}${topic?.lesson ? `<button class="lesson-link" data-open-lesson="${escapeHTML(topic.id)}">Повернутися до уроку</button>` : ''}<button class="lesson-link" data-weak-topic="${escapeHTML(topic?.id || '')}">Ще 5 завдань</button>`;
  $('#submit-answer').hidden = true; $('#next-question').hidden = false; $('#next-question').textContent = 'Повернутися на сьогодні';
  updateSessionPanel(); renderLearningRoute();
}
async function startOfficialTopicPractice(topicId) {
  cancelPendingStarts();
  if (content.ensureOfficialMathLoaded) {
    try { await content.ensureOfficialMathLoaded(2026); }
    catch (error) { console.error('Не вдалося завантажити офіційний банк математики', error); showToast('Не вдалося завантажити завдання. Перевір з’єднання й спробуй ще раз.'); return; }
  }
  const mastery = getMastery({id: topicId});
  if (mastery.n < 3 || mastery.p < 0.8) { showToast('Спершу заверши базові вправи з цієї теми.'); return; }
  questionPool = allQuestions().filter(q => q.topic === topicId && q.source === 'ucocyao-nmt-2026-math-demo').map(q => ({...q, subjectId: 'math'}));
  if (!questionPool.length) { showToast('Для цієї теми немає офіційного завдання в локальному наборі.'); return; }
  poolIndex = 0; selectedSubject = 'math';
  session = {mode: 'learn', answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true};
  $('#exam-note').hidden = false;
  $('#exam-note').textContent = 'Завдання з офіційного демонстраційного матеріалу УЦОЯО. Воно доступне після базового маршруту; відповідь і пояснення відкриваються після спроби.';
  showQuestion(); requestReveal(); navigate('practice');
}
function startWeakPractice(topicId = '', subjectOnly = '') {
  cancelPendingStarts();
  const topics = allTopics();
  const now = Date.now();
  const weakOrder = topics.slice().sort((a, b) => {
    const ma = getMastery(a), mb = getMastery(b);
    const sa = ma.n ? ma.p : bkt.p_init, sb = mb.n ? mb.p : bkt.p_init;
    return sa - sb || Number(ma.n > 0) - Number(mb.n > 0) || topics.indexOf(a) - topics.indexOf(b);
  });
  // A mastered topic is not a weakness.  Keep it available only when its
  // scheduled review is due, otherwise a short "тільки слабке" session should
  // focus on unresolved evidence.
  const activeWeak = weakOrder.filter(topic => {
    if (topicId && topic.id === topicId) return true;
    const rows = learnerAttempts().filter(a => a.topic === topic.id && ['learn','lesson','diagnostic','mistakes'].includes(a.mode));
    const mastery = getMastery(topic);
    return !masteryReviewStatus(rows, topic.id, mastery, now).mastered || masteryReviewStatus(rows, topic.id, mastery, now).due;
  });
  const preferred = (topicId ? [topicById(topicId), ...activeWeak.filter(t => t.id !== topicId)] : activeWeak)
    .filter(topic => topic && (!subjectOnly || topic.subjectId === subjectOnly));
  const available = content.subjects.filter(subject => !subjectOnly || subject.id === subjectOnly).flatMap(subject => questionsFor('practice', subject.questions)
    .filter(q => isEligibleRandomQuestion(q) && (q.source !== 'ucocyao-nmt-2026-math-demo' || (getMastery({id: q.topic}).n >= 3 && getMastery({id: q.topic}).p >= 0.8)) && ['single_choice','multiple_choice','matching','ordering','short_answer','cloze_choice',undefined].includes(q.type))
    .map(q => ({...q, subjectId: subject.id})));
  const byTopic = new Map();
  for (const question of available) { const rows = byTopic.get(question.topic) || []; rows.push(question); byTopic.set(question.topic, rows); }
  const selected = [];
  const primarySkill = question => question.skills?.[0] || question.topic;
  for (const topic of preferred.filter(Boolean)) {
    const skillGroups = new Map();
    for (const question of byTopic.get(topic.id) || []) {
      const key = primarySkill(question), group = skillGroups.get(key) || [];
      group.push(question); skillGroups.set(key, group);
    }
    for (const group of skillGroups.values()) {
      for (const question of group) {
        if (selected.length >= 15) break;
        selected.push(question);
      }
      if (selected.length >= 15) break;
    }
    if (selected.length >= 15) break;
  }
  if (!selected.length) { showToast('Для слабких тем ще немає доступних завдань.'); return; }
  questionPool = selected;
  poolIndex = 0;
  selectedSubject = questionPool[0].subjectId;
  session = {mode: 'weakOnly', answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true, routeTopicId: topicId, topicStreak: 0, streakSkill: ''};
  $('#exam-note').hidden = false;
  $('#exam-note').textContent = 'Коротка добірка до 15 завдань за слабкими темами й навичками. Оцінка попередня; демо й перевірки уроків виключені.';
  $('#hint-button').disabled = false;
  $('#save-question').disabled = false;
  setMode('learn'); showQuestion(); requestReveal(); navigate('practice');
}
function startTopicMini(topicId) {
  cancelPendingStarts();
  startWeakPractice(topicId);
  if (session.mode === 'weakOnly') {
    questionPool = questionPool.filter(q => q.topic === topicId).slice(0, 5);
    session.routeTopicId = topicId;
    if (!questionPool.length) { startWeakPractice(); return; }
    poolIndex = 0; showQuestion();
  }
}
let knowledgeMapSubject = 'math';
const knowledgeMap = createKnowledgeMap({$, getContent: () => content, getMastery, getSubjectId: () => knowledgeMapSubject, escapeHTML, escapeAttr, percent});
function renderMastery() { const result = progressView.renderMastery(); knowledgeMap.render(); return result; }
function renderActivityAndAchievements() { return progressView.renderActivityAndAchievements(); }
function renderHistory() { return progressView.renderHistory(); }
// One answer to «what next?» for every block of the home page: a fresh entry
// diagnostic leads (until the learner practises after it), otherwise the model.
function placementLead() {
  const result = state.lastPlacementResult;
  if (state.pilot?.enabled || !result?.suggested?.length) return null;
  const practisedSince = state.attempts.some(a => a.mode !== 'placement' && Number(a.timestamp) > Number(result.at));
  if (practisedSince) return null;
  const topic = topicById(result.suggested[0]);
  if (!topic) return null;
  const n = getMastery(topic).n;
  return {...topic, id: topic.id, title: topic.title, subjectTitle: topic.subjectTitle, reason: 'помилки у вхідній діагностиці', observations: n, confidence: confidenceLabel(n)};
}
/**
 * Recommendations were recomputed 3× per home render (≈0.5 s on a weak phone). They change only with a new
 * attempt, another variant/topic set or the passage of time, so reuse the result for 30 s within one state.
 */
let recommendationCache = {key: '', at: 0, value: []};
function cachedRecommendations(limit = 3) {
  const attempts = learnerAttempts(); const topics = learnerTopics();
  const key = `${state.recommenderVariant ?? 'bkt_graph'}|${attempts.length}|${attempts.at(-1)?.timestamp ?? attempts.at(-1)?.time ?? ''}|${topics.length}|${limit}`;
  const now = Date.now();
  if (recommendationCache.key !== key || now - recommendationCache.at > 30000) recommendationCache = {key, at: now, value: dashboardRecommendations(state.recommenderVariant ?? 'bkt_graph', topics, attempts, bkt, now, limit)};
  return recommendationCache.value;
}
function nextFocusTopics(limit = 1) {
  const model = cachedRecommendations(Math.max(limit, 3));
  const lead = placementLead();
  const list = lead ? [lead, ...model.filter(t => t.id !== lead.id)] : model;
  return list.slice(0, limit);
}
// An unfinished mock (saved draft) is offered on the home page, not only when its card is reopened.
function renderExamResume() {
  const host = $('#page-home .hero-card');
  if (!host) return;
  let box = $('#exam-resume');
  const rows = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const match = key && key.startsWith(`${EXAM_DRAFT_KEY}:mock`) && !key.endsWith(':teacher') ? key.slice(EXAM_DRAFT_KEY.length + 1) : null;
      if (!match || !/^mock(Math|English|Ukrainian|History)\d+$/.test(match)) continue;
      const draft = JSON.parse(localStorage.getItem(key) || 'null');
      if (!draft || !Array.isArray(draft.questionIds) || draft.participantId !== state.participantId) continue;
      rows.push({type: match, done: Object.keys(draft.picks || {}).length, total: draft.questionIds.length, started: Number(draft.started) || 0});
    }
  } catch { /* storage unavailable */ }
  rows.sort((a, b) => b.started - a.started);
  const row = rows[0];
  if (!row) { box?.remove(); return; }
  const [, subject, number] = /^mock(Math|English|Ukrainian|History)(\d+)$/.exec(row.type);
  const title = {Math: 'математика', English: 'англійська мова', Ukrainian: 'українська мова', History: 'історія України'}[subject];
  if (!box) { box = document.createElement('section'); box.id = 'exam-resume'; box.className = 'panel exam-resume'; host.before(box); }
  box.innerHTML = `<div><div class="eyebrow">НЕЗАВЕРШЕНИЙ ПРОБНИЙ</div><b>Пробний НМТ · ${escapeHTML(title)} · варіант ${escapeHTML(number)}</b><small>Відповідей: ${row.done} із ${row.total}</small></div><button class="primary-button" data-mode="${escapeAttr(row.type)}">Продовжити <span aria-hidden="true">→</span></button>`;
}
function updateDashboard() {
  renderExamResume();
  const nextTitle = $('#home-next-title');
  const nextCopy = $('#home-next-copy');
  const nextAction = $('#home-next-action');
  delete nextAction.dataset.subject;
  const resumeTopic = state.zeroRoute && topicById(state.zeroRoute.topicId);
  const nextTopic = !resumeTopic && state.attempts.length
    ? nextFocusTopics(1)[0]
    : null;
  if (nextTitle && nextCopy && nextAction) {
    nextAction.removeAttribute('data-route-topic');
    nextAction.removeAttribute('data-zero-resume');
    nextAction.dataset.page = 'subjects';
    if (resumeTopic) {
      nextTitle.textContent = `Продовжити: ${resumeTopic.title}`;
      nextCopy.textContent = `Збережений маршрут: крок «${state.zeroRoute.stage === 'lesson' ? 'урок' : state.zeroRoute.stage === 'base' ? 'базові завдання' : 'коротка перевірка'}».`;
      nextAction.removeAttribute('data-page');
      nextAction.setAttribute('data-zero-resume', '');
      nextAction.innerHTML = 'Продовжити маршрут <span aria-hidden="true">↗</span>';
    } else if (nextTopic) {
      nextTitle.textContent = `Наступний крок: ${nextTopic.title}`;
      nextCopy.textContent = `${nextTopic.subjectTitle} · ${nextTopic.reason}. Це навчальна підказка за попередніми відповідями, не діагноз.`;
      nextAction.removeAttribute('data-page');
      nextAction.dataset.routeTopic = nextTopic.id;
      nextAction.innerHTML = 'Вивчити тему з нуля <span aria-hidden="true">↗</span>';
    } else {
      // No answers yet: the honest first step is the entry check, not a guessed topic.
      const chosen = Array.isArray(state.selectedSubjects) && state.selectedSubjects.length ? state.selectedSubjects : ['math'];
      if (chosen.includes('math')) {
        nextTitle.textContent = 'Почни з вхідної перевірки';
        nextCopy.textContent = '15 коротких завдань з математики (≈10 хв) покажуть, з якої теми почати. Це не оцінка — лише старт маршруту.';
        delete nextAction.dataset.subject;
        nextAction.dataset.page = 'placement';
        nextAction.innerHTML = 'Перевірити знання <span aria-hidden="true">↗</span>';
      } else {
        // The entry check is math-only: for other subjects start from the subject's own hub.
        const first = getSubject(chosen[0]);
        nextTitle.textContent = `Почни з предмета «${first?.title || 'обраний предмет'}»`;
        nextCopy.textContent = 'Обери урок з нуля, тематичну добірку або пробний варіант — прогрес почне накопичуватися з перших відповідей.';
        nextAction.removeAttribute('data-page');
        nextAction.dataset.subject = chosen[0];
        nextAction.innerHTML = 'Відкрити предмет <span aria-hidden="true">↗</span>';
      }
    }
  }
  if ($('#storage-recovery-alert')) $('#storage-recovery-alert').hidden = !stateStore.isCorrupt();
  const placementSummary = $('#placement-summary');
  const placementResult = state.lastPlacementResult;
  if (placementSummary) {
    placementSummary.hidden = !placementResult;
    if (placementResult) {
      const suggested = (placementResult.suggested || []).map(topicById).filter(Boolean);
      const date = new Date(Number(placementResult.at) || Date.now()).toLocaleDateString('uk-UA');
      placementSummary.innerHTML = `<div class="eyebrow">ОСТАННЯ ВХІДНА ДІАГНОСТИКА · ${date}</div><h3>${suggested.length ? 'Рекомендований наступний крок' : 'Результат збережено'}</h3>${suggested.length ? `<div class="recommendation-list">${suggested.slice(0,3).map((topic, index)=>`<div class="recommendation-row"><span class="recommendation-badge" aria-hidden="true">${index + 1}</span><span class="recommendation-copy"><b>${escapeHTML(topic.title)}</b><small>${escapeHTML(topic.subjectTitle)}</small></span><span class="recommendation-actions"><button class="recommendation-cta" data-weak-topic="${escapeAttr(topic.id)}">5 завдань →</button><button class="lesson-link" data-open-lesson="${escapeAttr(topic.id)}">Урок</button></span></div>`).join('')}</div>${suggested.length > 3 ? `<p class="muted">Також були помилки: ${suggested.slice(3).map(topic => escapeHTML(topic.title)).join(', ')}.</p>` : ''}` : '<p class="muted">У перевірених навичках не знайдено тем для термінового повторення. Частина програми може бути ще не перевірена.</p>'}<button class="text-button" data-page="placement">Пройти діагностику знову →</button>`;
    }
  }
  renderRecommendations();
  renderLearningRoute();
  renderSubjectCards();
  const topics = allTopics();
  const checked = topics.filter(t => getMastery(t).n >= 3).length;
  const learned = topics.filter(t => { const m = getMastery(t); return m.n >= 3 && m.p >= 0.7; }).length;
  const activity = activitySummary(state.attempts, new Date(), state.studyEvents);
  const weekMinutes = Math.floor(activity.weekSeconds.reduce((sum, seconds) => sum + seconds, 0) / 60);
  const todayMinutes = Math.floor(activity.todaySeconds / 60);
  const todayKey = localDayKey();
  const todayAnswers = state.attempts.filter(a => {
    const timestamp = Number(a.timestamp);
    return Number.isFinite(timestamp) && localDayKey(new Date(timestamp)) === todayKey;
  }).length;
  const todaySummary = $('#today-summary');
  if (todaySummary) todaySummary.textContent = todayAnswers
    ? `Сьогодні вже виконано ${todayAnswers} ${pluralUk(todayAnswers, ['завдання', 'завдання', 'завдань'])} · ${todayMinutes} ${pluralUk(todayMinutes, ['хвилина', 'хвилини', 'хвилин'])} у цілі.`
    : 'Почни з короткого кроку — прогрес і час за сьогодні оновляться автоматично.';
  $('#minutes-total').textContent = weekMinutes;
  const weekAnswers = state.attempts.filter(a => {
    const timestamp = Number(a.timestamp);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return Number.isFinite(timestamp) && timestamp >= start.getTime() && timestamp <= now.getTime();
  }).length;
  $('#sessions-total').textContent = weekAnswers;
  $('#sessions-word').textContent = pluralUk(weekAnswers, ['відповідь', 'відповіді', 'відповідей']);
  $('#minutes-word').textContent = pluralUk(weekMinutes, ['хвилина', 'хвилини', 'хвилин']);
  $('#streak-count').textContent = activity.streak;
  $('#streak-word').textContent = pluralUk(activity.streak, ['день', 'дні', 'днів']);
  $('#streak-pill').hidden = activity.streak < 1;
  $('#streak-pill').setAttribute('aria-label', `Серія навчання: ${activity.streak} ${pluralUk(activity.streak, ['день', 'дні', 'днів'])} поспіль`);
  const max = Math.max(1, ...activity.weekSeconds);
  $('#mini-chart').innerHTML = activity.weekSeconds.map((seconds, index) => {
    const height = seconds ? Math.max(8, Math.round(seconds / max * 90)) : 3;
    return `<span class="chart-column" title="${escapeAttr(activity.labels[index])}: ${Math.floor(seconds / 60)} хв"><i style="height:${height}%"></i></span>`;
  }).join('');
  $('#chart-days').innerHTML = activity.labels.map(label => `<span>${escapeHTML(label)}</span>`).join('');
  $('#mini-chart').setAttribute('aria-label', `Навчальна активність за тиждень: ${activity.weekSeconds.map((seconds, index) => `${activity.labels[index]} — ${Math.floor(seconds / 60)} хв`).join(', ')}`);
  const goal = Math.max(1, Number(state.dailyGoal) || 20);
  const goalPercent = Math.min(100, Math.round(todayMinutes / goal * 100));
  $('#daily-goal-progress').innerHTML = `<div class="goal-copy"><span>Ціль на сьогодні</span><b>${todayMinutes} / ${goal} хв</b></div><div class="goal-track" role="progressbar" aria-label="Виконання денної цілі" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(todayMinutes, goal)}"><i style="--progress:${goalPercent / 100}"></i></div>`;
  $('#insight-summary').innerHTML = `<div class="summary-card"><span>ПРОЙДЕНО СПРОБ</span><b>${state.attempts.length}</b><small>у всіх предметах</small></div><div class="summary-card"><span>ТЕМИ З ВИСОКОЮ ПОПЕРЕДНЬОЮ ОЦІНКОЮ</span><b>${learned} <small>/ ${checked} перевірених</small></b><small>усього тем: ${topics.length}; оцінка попередня</small></div><div class="summary-card"><span>ЧАС НАВЧАННЯ</span><b>${state.minutes} <small>хв</small></b><small>на цьому пристрої</small></div>`;
  renderMastery();
  renderHistory();
  progressView.renderExamHistory();
  renderActivityAndAchievements();
  const today = localDayKey();
  const cardSessionSize = selectCardSession(allFlashcards(), state.cardSchedule, state.newCardsSeen[today] || [], state.cardNewLimit).cards.length;
  const recommendedToday = nextFocusTopics(1)[0];
  const topicTodayStats = topicId => state.attempts.filter(attempt => {
    const timestamp = Number(attempt.timestamp);
    return Number.isFinite(timestamp) && localDayKey(new Date(timestamp)) === todayKey
      && attempt.mode !== 'diagnostic' && attempt.mode !== 'placement'
      && (attempt.topic === topicId || (Array.isArray(attempt.skills) && attempt.skills.includes(topicId)));
  });
  const topicStats = recommendedToday ? topicTodayStats(recommendedToday.id) : [];
  const topicLesson = recommendedToday && topicById(recommendedToday.id)?.lesson;
  const lessonProgress = recommendedToday ? state.courseProgress?.[recommendedToday.id] : null;
  const cardReviewsToday = (state.studyEvents || []).filter(event => event.kind === 'flashcard' && localDayKey(new Date(Number(event.timestamp))) === todayKey).length;
  // Steps count only real work (no diagnostic answers); the concrete topic comes first.
  const practiceToday = state.attempts.filter(a => !['placement', 'diagnostic'].includes(a.mode) && localDayKey(new Date(Number(a.timestamp))) === todayKey).length;
  const dailySteps = [
    ...(recommendedToday ? [topicLesson
      ? {label: `Пройти урок «${recommendedToday.title}»`, detail: lessonProgress?.quizCorrect != null ? 'Перевірку уроку пройдено' : 'Дійди до перевірки уроку', done: lessonProgress?.quizCorrect != null, action: {openLesson: recommendedToday.id, text: 'Відкрити урок'}}
      : {label: `Закріпити тему «${recommendedToday.title}»`, detail: `${topicStats.length} із 5 відповідей · ${topicStats.filter(attempt => attempt.correct).length} правильних`, done: topicStats.length >= 5 && topicStats.filter(attempt => attempt.correct).length >= 3, action: {weakTopic: recommendedToday.id, text: '5 завдань'}}] : []),
    {label: 'Повторити картки', detail: cardSessionSize ? `${Math.min(cardReviewsToday, Math.min(10, cardSessionSize))} із ${Math.min(10, cardSessionSize)} оцінено` : 'На сьогодні карток немає', done: cardSessionSize === 0 || cardReviewsToday >= Math.min(10, cardSessionSize), action: {page: 'cards', text: 'Відкрити картки'}},
    {label: 'Розв’язати 5 завдань', detail: `${practiceToday} із 5 сьогодні`, done: practiceToday >= 5, action: recommendedToday ? {weakTopic: recommendedToday.id, text: 'Відкрити тему'} : {page: 'subjects', text: 'Обрати предмет'}},
    {label: 'Досягти щоденної цілі', detail: `${todayMinutes} із ${goal} хвилин`, done: todayMinutes >= goal, action: {page: 'practice', text: 'Почати практику'}},
  ].slice(0, 4);
  const firstOpen = dailySteps.findIndex(step => !step.done);
  const plan = $('#today-plan');
  if (plan) plan.innerHTML = `<div class="today-plan-head"><b>План на сьогодні</b><span>Виконано ${dailySteps.filter(step => step.done).length} із ${dailySteps.length}</span></div>${dailySteps.map((step, index) => {
    const action = step.action.page ? `data-page="${step.action.page}"` : step.action.openLesson ? `data-open-lesson="${escapeAttr(step.action.openLesson)}"` : `data-weak-topic="${escapeAttr(step.action.weakTopic)}"`;
    const cta = step.done ? '<span class="today-step-done">Готово ✓</span>' : `<button class="lesson-link" ${action}>${index === firstOpen ? 'Почати →' : step.action.text}</button>`;
    return `<div class="today-step${step.done ? ' is-done' : ''}" data-today-step="${index}"><span class="today-step-mark" aria-hidden="true">${step.done ? '✓' : index + 1}</span><span class="today-step-copy"><b>${escapeHTML(step.label)}</b><small>${escapeHTML(step.detail)}</small></span>${cta}</div>`;
  }).join('')}`;
  $('#today-shortcuts').innerHTML = `<div class="today-shortcut"><svg aria-hidden="true"><use href="./icons.svg#cards"></use></svg><b>${cardSessionSize}</b><span>карток доступно для повторення</span></div><div class="today-shortcut"><svg aria-hidden="true"><use href="./icons.svg#chart"></use></svg><b>${checked}/${topics.length}</b><span>тем мають достатньо спроб для попередньої оцінки</span></div><div class="today-shortcut"><svg aria-hidden="true"><use href="./icons.svg#practice"></use></svg><b>${Math.max(0, goal - todayMinutes)}</b><span>хв залишилося до щоденної цілі</span></div>`;
  const courseReminder = $('#course-review-reminder');
  if (courseReminder) {
    const dueCourseReviews = courseView.dueCount();
    courseReminder.innerHTML = dueCourseReviews ? `<div class="course-today-reminder"><span>${dueCourseReviews} ${pluralUk(dueCourseReviews, ['урок чекає', 'уроки чекають', 'уроків чекають'])} на повторення</span><button class="text-button" data-page="course">Відкрити курс →</button></div>` : '';
  }
}
// After each answer the home and topic screens (usually hidden at that moment) were redrawn synchronously,
// delaying feedback by ~0.5 s on weak phones. Coalesce into one redraw when the browser is idle.
let refreshPending = false;
function refreshAfterAnswer() {
  if (refreshPending) return;
  refreshPending = true;
  const run = () => { refreshPending = false; updateDashboard(); renderTopics(); };
  if (globalThis.requestIdleCallback) requestIdleCallback(run, {timeout: 1500}); else setTimeout(run, 0);
}
const {detailedMarkup, errorReviewMarkup} = createFeedbackRenderer({
  getContent: () => content,
  getState: () => state,
  topicById,
  questionById: id => allQuestions().find(q => q.id === id),
  lessonOrPracticeButton,
  escapeHTML,
  responseDisplay,
  misconceptionForResponse,
});
const quizRenderer = createQuizRenderer({
  escapeHTML, topicById, formatNumericOption, showToast,
  getState: () => state, playFeedbackSound, detailedMarkup, errorReviewMarkup,
});
const questionResponseRenderer = createQuestionResponseRenderer({
  $, getContent: () => content, getSelectedAnswer: () => selectedAnswer,
  setSelectedAnswer: value => { selectedAnswer = value; }, escapeHTML,
  formatNumericOption, openQuestionImage,
});
const diagnosticView = createDiagnosticView({
  $, getState: () => state, topicById, questionById,
  attemptAnswerLabel, escapeHTML, hypothesisText, emptyStateMarkup,
  lessonOrPracticeButton,
});
const errorLogView = createErrorLogView({
  $, getContent: () => content, getState: () => state, allTopics,
  topicById, questionById, fillSelect, filterErrorLog, escapeHTML, escapeAttr,
  emptyStateMarkup, attemptAnswerLabel, hypothesisText, responseDisplay,
  modeLabels: MODE_LABELS, lessonOrPracticeButton, pluralUk,
});
const lessonScreen = createLessonView({
  $, getLessonView: () => lessonView, getContent: () => content,
  getState: () => state, topicById, questionById, hasPurpose,
  escapeHTML, escapeAttr, renderQuiz,
  recordAnswer, afterWrongAnswer, saveState, refreshAfterAnswer,
});
const progressView = createProgressView({
  $, getState: () => state, getContent: () => content, emptyStateMarkup,
  allTopics, getProgressSubject: () => progressSubjectFilter, getMastery, confidenceLabel, percent, escapeHTML, escapeAttr,
  pluralUk, activitySummary, topicById, getSubject,
});
const subjectsView = createSubjectsView({
  $, getContent: () => content, getSelectedSubject: () => selectedSubject,
  getSession: () => session, subjectColors, glyphs, getMastery, allTopics,
  getSubject, confidenceLabel, pluralUk, percent, escapeHTML, escapeAttr,
  hasPurpose, getChosenSubjects: () => (Array.isArray(state.selectedSubjects) && state.selectedSubjects.length ? state.selectedSubjects : null),
  isSubjectLoaded: id => !content.isSubjectLoaded || content.isSubjectLoaded(id),
});
const subjectHubView = createSubjectHubView({$, escapeHTML, escapeAttr, subjectColors, glyphs, pluralUk});
const courseView = createCourse({root: $('#course-content'), getState: () => state, saveState, onProgress: () => updateDashboard(), onSubjectChange: id => { selectedSubject = id; }});


function localDayKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
let quizResults = [];
const cards = createCardsController({
  getContent: () => content,
  getState: () => state,
  isPilotRequested: () => pilotRequested,
  allQuestions,
  topicById,
  localDayKey,
  $, $$, escapeHTML, showToast, saveState, pluralUk,
});
const {allFlashcards, renderCards, renderDailyChallenge, stopCardGame, startPairGame, startLightningGame, startTypedGame, startClozeGame, startDailyChallenge,
  revealScheduledCard, flipScheduledCard, rateScheduledCard, speakScheduledEnglishCard} = cards;
import {createLearningTools} from './learning_tools.js';
const learningTools = createLearningTools({
  getContent: () => content, getState: () => state, saveState, allTopics, topicById, allFlashcards, questionById, getSubject, lessonOrPracticeButton,
  $, $$, escapeHTML, pluralUk, getMastery, startPractice: (...args) => startPractice(...args), navigate, showToast,
});
const {renderSummaries, renderPlanner, renderSearch} = learningTools;
// ---------- navigation ----------
// On the narrow layout the closed menu is moved off-screen.
const NARROW = window.matchMedia('(max-width: 850px)');
const isNarrow = () => NARROW.matches;
let handlingLocation = false;
let activeDiagnosticHypothesis = '';

async function startTopicTest() {
  cancelPendingStarts();
  const subject = getSubject($('#quiz-subject').value);
  const topicIds = [...$('#quiz-topic').selectedOptions].map(o => o.value);
  if (!subject || !topicIds.length) { showToast('Обери принаймні одну тему.'); return; }
  if (!await ensureSubjectContent(subject.id)) return;
  const loadedSubject = getSubject(subject.id);
  const questions = loadedSubject.questions.map(q => ({...q, subjectId: loadedSubject.id}));
  questionPool = selectTopicQuiz(questions, topicIds, Number($('#quiz-count').value));
  if (!questionPool.length) { showToast('У вибраних темах немає доступних завдань.'); return; }
  const timerMinutes = Math.max(0, Number($('#quiz-timer').value) || 0);
  session = {mode: 'topicQuiz', answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true, timerSeconds: timerMinutes * 60};
  poolIndex = 0; setMode('learn'); showQuestion(); requestReveal(); navigate('practice');
}

function syncSidebar() {
  const open = $('#sidebar').classList.contains('open');
  $('#sidebar').inert = isNarrow() && !open;
  $('#mobile-menu').setAttribute('aria-expanded', String(open));
}
function performNavigation(page) {
  if ((page === 'cards' || page === 'search') && !content.englishVocabulary?.loaded && !state.pilot?.enabled) void ensureEnglishVocabularyContent();
  if (page !== 'cards') stopCardGame();
  const moreMenu = $('#more-menu');
  if (moreMenu?.open) moreMenu.close();
  if (!handlingLocation) {
    let hash = `#/${page}`;
    if (page === 'subject-hub') hash += `/${encodeURIComponent(selectedSubject)}`;
    if (page === 'lesson' && lessonView?.topicId) hash += `/${encodeURIComponent(lessonView.topicId)}?step=${lessonView.step || 0}`;
    if (page === 'diagnostic' && activeDiagnosticHypothesis) hash += `/${encodeURIComponent(activeDiagnosticHypothesis)}`;
    if (location.hash !== hash) history.pushState({page}, '', hash);
  }
  $$('.page').forEach(p => p.classList.toggle('active', p.id === `page-${page}`));
  document.dispatchEvent(new CustomEvent('vektor:page', {detail:{page}}));
  const navPage = page === 'subject-hub' ? 'subjects' : page === 'placement' ? 'diagnostics' : page;
  $$('.nav-item[data-page]').forEach(b => { const on = b.dataset.page === navPage; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $$('.bottom-nav [data-page]').forEach(b => { if (b.dataset.page === navPage) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  // The hub crumb names the subject itself: «Предмет» alone does not tell where you are.
  $('#page-crumb').textContent = (page === 'subject-hub' && getSubject(selectedSubject)?.title) || pageNames[page] || 'Головна';
  const heading = $(`#page-${page} h1`);
  if (heading && 'IntersectionObserver' in window) {
    titleObserver?.disconnect();
    titleObserver = new IntersectionObserver(([entry]) => $('.topbar')?.classList.toggle('title-compact', !entry.isIntersecting), {rootMargin:'-66px 0px 0px 0px'});
    titleObserver.observe(heading);
  } else $('.topbar')?.classList.remove('title-compact');
  if (heading) { heading.tabIndex = -1; heading.focus({preventScroll: true}); }
  document.title = `${heading?.textContent?.trim() || pageNames[page] || 'AXON'} · AXON`;
  if (page !== 'lesson') lessonView = null;
  const focusWasInMenu = $('#sidebar').contains(document.activeElement);
  $('#sidebar').classList.remove('open');
  syncSidebar();
  // On the narrow layout the menu closes and becomes inert, so move focus to the new page heading.
  if (focusWasInMenu && isNarrow()) { const h = $(`#page-${page} h1`); if (h) { h.tabIndex = -1; h.focus({preventScroll: true}); } }
  if (page === 'subjects') renderTopics();
  if (page === 'course') void courseView.start(selectedSubject);
  if (page === 'subject-hub') {
    renderTopics();
    $('#subject-hub-topic-list').innerHTML = $('#topic-list').innerHTML;
    subjectHubView.render(getSubject(selectedSubject));
  }
  if (page === 'practice' && !currentQuestion && !questionPool.length && !practiceStarting) startPractice(selectedSubject);
  if (page === 'home') updateDashboard();
  if (page === 'insights') updateDashboard();
  if (page === 'errors') { renderErrorLog(); void completeErrorLogContent(); }
  if (page === 'diagnostics') renderDiagnosticCenter();
  if (page === 'placement' && !placement?.hasRun()) { $('#placement-start').hidden = false; $('#placement-session').hidden = true; $('#placement-result').hidden = true; renderLastPlacement(); }
  if (page === 'cards') renderCards();
  if (page === 'summaries') renderSummaries($('#summary-filter')?.value || '');
  if (page === 'planner') renderPlanner();
  // Profile counters (streak, hours, answers) were painted once at start-up and went stale.
  if (page === 'settings') renderProfile(state);
  if (page === 'practice' && pendingReveal) { pendingReveal = false; revealQuestion(); }
  else window.scrollTo({top: 0, behavior: state.reduceMotion ? 'auto' : 'smooth'});
}
let titleObserver = null;
let activeViewTransition = null;

function motionIsReduced() {
  return Boolean(state.reduceMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** Bumped on every navigation: a slow load started on an old screen must not drag the learner back. */
let navEpoch = 0;
function navigate(page) {
  navEpoch++;
  const run = () => performNavigation(page);
  if (motionIsReduced()) { run(); return; }
  if (activeViewTransition) { run(); return; }
  document.body.dataset.navigationDirection = handlingLocation ? 'back' : 'forward';
  if (!document.startViewTransition) { run(); setTimeout(() => delete document.body.dataset.navigationDirection, 350); return; }
  try {
    const transition = document.startViewTransition(run);
    activeViewTransition = transition;
    transition.ready.catch(() => {});
    transition.finished.catch(() => {}).finally(() => {
      if (activeViewTransition === transition) activeViewTransition = null;
      delete document.body.dataset.navigationDirection;
    });
  } catch { activeViewTransition = null; run(); }
}

function applyLocationRoute() {
  const match = location.hash.match(/^#\/?([^/?]+)?(?:\/([^?]+))?(?:\?step=(\d+))?/);
  const candidate = match?.[1] || 'home';
  const page = Object.hasOwn(pageNames, candidate) ? candidate : 'home';
  let id = '';
  try { id = match?.[2] ? decodeURIComponent(match[2]) : ''; } catch { id = ''; }
  const step = Math.max(0, Number(match?.[3]) || 0);
  handlingLocation = true;
  try {
    if (page === 'lesson' && id) openLesson(id, step);
    else if (page === 'diagnostic' && id) openDiagnostic(id);
    else if (page === 'subject-hub' && id && getSubject(id)) { selectedSubject = id; void openSubjectHub(id); }
    else navigate(page);
  } finally { handlingLocation = false; }
}

// ---------- practice: learning mode and exam mode ----------
function setMode(mode) { $$('[data-mode]').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on)); }); }
const EXAM_SUBJECT_LABELS = {math: 'Математика', ukrainian: 'Українська мова', history: 'Історія України', english: 'Англійська мова'};
const EXAM_LIBRARY_GROUPS = [
  {id: 'official', title: 'Офіційні демоваріанти', copy: 'Матеріали УЦОЯО для знайомства з форматом.', modes: [['officialExamMath','Математика 2026','22 завдання · 60 хв'],['officialExamUkrainian','Українська мова 2026','30 завдань · 60 хв'],['officialExamHistory','Історія України 2026','23 завдання · 60 хв'],['officialExamEnglish','Англійська мова 2026','20 завдань · 60 хв'],['officialMath2023','Банк математики 2023','22 завдання'],['officialMath2024','Банк математики 2024','22 завдання'],['officialMath2026','Банк математики 2026','22 завдання']]},
  {id: 'mock', title: 'Пробні блоки', copy: 'Варіанти у форматі НМТ: перед стартом бачиш кількість завдань і час. Результат — у тестових балах, без переведення у шкалу 100–200.', modes: [['mockMath1','Математика · варіант 1','22 завдання · 60 хв'],['mockMath2','Математика · варіант 2','22 завдання · 60 хв'],['mockMath3','Математика · варіант 3','22 завдання · 60 хв'],['mockMath4','Математика · варіант 4','22 завдання · 60 хв'],['mockMath5','Математика · варіант 5','22 завдання · 60 хв'],['mockMath6','Математика · варіант 6','22 завдання · 60 хв'],['mockEnglish1','Англійська · варіант 1','20 завдань · 60 хв'],['mockEnglish2','Англійська · варіант 2','20 завдань · 60 хв'],['mockEnglish3','Англійська · варіант 3','20 завдань · 60 хв'],['mockEnglish4','Англійська · варіант 4','20 завдань · 60 хв'],['mockEnglish5','Англійська · варіант 5','20 завдань · 60 хв'],['mockUkrainian1','Українська · варіант 1','29 завдань · 60 хв'],['mockUkrainian2','Українська · варіант 2','28 завдань · 60 хв'],['mockUkrainian3','Українська · варіант 3','27 завдань · 60 хв'],['mockHistory1','Історія · варіант 1','29 завдань · 60 хв'],['mockHistory2','Історія · варіант 2','28 завдань · 60 хв'],['mockHistory3','Історія · варіант 3','29 завдань · 60 хв'],['mockHistory4','Історія · варіант 4','29 завдань · 60 хв'],['mockHistory5','Історія · варіант 5','26 завдань · 60 хв']]},
  {id: 'sets', title: 'Тематичні добірки', copy: '52 навчальні добірки на предмет із різною складністю. Це тренувальні набори, а не офіційні варіанти.', generated: true}
];
function hiddenExternalIds() {
  return new Set([...(content.geminiPack2?.hiddenIds || []), ...(content.geminiVektor1?.hiddenIds || []), ...(content.geminiVektor1?.manifest?.hidden_ids || [])]);
}
let pendingReveal = false;
/** Ask to show the question once the practice page is on screen (explicit starts only). */
function requestReveal() {
  pendingReveal = true;
  setTimeout(() => { if (pendingReveal && $('#page-practice')?.classList.contains('active')) { pendingReveal = false; revealQuestion(); } }, 150);
}
/** Bring the question into view after a session starts (the library above it is long). */
function revealQuestion() {
  requestAnimationFrame(() => {
    const panel = $('.question-panel');
    if (!panel) return;
    panel.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches || state.reduceMotion ? 'auto' : 'smooth'});
    $('#question-prompt')?.focus?.({preventScroll: true});
  });
}
// One difficulty scale (1–3) for every bank: some store a number, official items an object.
const LEVEL_WORDS = {'базовий': 1, 'середній': 2, 'високий': 3, 'поглиблений': 3};
function difficultyLevel(q) {
  const raw = q?.difficulty;
  if (Number.isFinite(Number(raw)) && raw !== null && raw !== '') return Math.max(1, Math.min(3, Number(raw)));
  return LEVEL_WORDS[String(raw?.level || '').toLowerCase()] || 2;
}
// The NMT-2026 math sheet: single choice with five options (А–Д), matching 3 × 5.
function fitsNmtMathFormat(q) {
  const type = q.type || 'single_choice';
  if (type === 'single_choice') return (q.choices || []).length === 5;
  if (type === 'matching') return (q.left || []).length === 3 && (q.right || []).length === 5;
  return type === 'short_answer';
}
// Old ZNO matching (4 × 5) becomes the NMT-2026 shape (3 × 5) by keeping the first three rows.
function toNmtMathFormat(q) {
  if ((q.type || '') !== 'matching' || (q.left || []).length !== 4 || (q.right || []).length !== 5 || !Array.isArray(q.answer)) return q;
  const pairs = q.explanation?.pairs;
  return {...q, left: q.left.slice(0, 3), answer: q.answer.slice(0, 3),
    explanation: q.explanation && typeof q.explanation === 'object' && Array.isArray(pairs) ? {...q.explanation, pairs: pairs.slice(0, 3)} : q.explanation};
}
function generatedExamPool(subject, variant) {
  const source = allQuestions().filter(q => q.subject === subject && (hasPurpose(q, 'practice') || hasPurpose(q, 'exam')) && q.status !== 'hidden')
    .map(q => (subject === 'math' ? toNmtMathFormat(q) : q)).filter(q => subject !== 'math' || fitsNmtMathFormat(q));
  if (!source.length) return [];
  let seed = [...`${subject}:${variant}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const randomKey = () => (seed = (seed * 1664525 + 1013904223) >>> 0);
  const shuffled = source.map(q => ({q, key: randomKey()})).sort((a,b) => a.key - b.key).map(row => row.q);
  const target = subject === 'math' ? 22 : 20;
  const unique = []; const seen = new Set();
  const add = q => { if (!q || seen.has(q.id) || unique.length >= target) return false; seen.add(q.id); unique.push({...q, subjectId: subject}); return true; };
  if (subject !== 'math') {
    // Other subject banks are still draft; retain deterministic variety without
    // pretending their source files already match the official type blueprint.
    const order = [3, 2, 1, 2, 3, 2, 1, 2];
    for (let i = 0; unique.length < target; i += 1) {
      const level = order[i % order.length];
      add(shuffled.find(q => !seen.has(q.id) && difficultyLevel(q) === level) || shuffled.find(q => !seen.has(q.id)));
    }
    return unique;
  }
  // NMT mathematics blueprint: 15 single-choice, 3 matching and 4 short-answer.
  // A generated set must also expose the high-load topics that were missing from
  // the old level-sorted pool (stereometry, functions, combinatorics, inequalities,
  // vectors and exponential/logarithmic transformations).
  const blueprint = [['single_choice', 15], ['matching', 3], ['short_answer', 4]];
  const advancedTopics = ['math.solids', 'math.functions', 'math.combinatorics', 'math.inequalities', 'math.vectors', 'math.exponential_logarithmic'];
  for (const topic of advancedTopics) {
    const candidate = shuffled.find(q => q.topic === topic && difficultyLevel(q) === 3 && !seen.has(q.id));
    if (candidate) add(candidate);
  }
  const difficultyCycle = [1, 2, 3, 2, 1, 3, 2, 2, 3, 1, 2, 3];
  for (const [type, count] of blueprint) {
    const selectedType = unique.filter(q => q.type === type).length;
    for (let i = selectedType; i < count; i += 1) {
      const desired = difficultyCycle[(unique.length + i) % difficultyCycle.length];
      add(shuffled.find(q => q.type === type && difficultyLevel(q) === desired && !seen.has(q.id)) || shuffled.find(q => q.type === type && !seen.has(q.id)));
    }
  }
  // If an imported bank lacks one format, fill from the remaining questions while
  // preserving deterministic order and the difficulty mix above.
  for (const q of shuffled) if (unique.length < target) add(q);
  return unique.slice(0, target);
}
function startGeneratedExam(subject, variant) {
  cancelPendingStarts();
  const pool = generatedExamPool(subject, variant);
  if (pool.length < 10) { showToast('Для цієї добірки ще не завантажено достатньо завдань.'); return; }
  selectedSubject = subject; questionPool = pool; poolIndex = 0;
  session = {mode:'exam', examType:`generated-${subject}-${variant}`, examInfo:null, assisted:false, answered:0, correct:0, picks:{}, started:Date.now(), finished:false, timerSeconds:3600};
  $('#exam-note').hidden = false;
  $('#exam-note').textContent = `Навчальна добірка ${variant}/52 · ${EXAM_SUBJECT_LABELS[subject]} · ${taskCountLabel(pool.length)}. Рівень і ключі ще проходять ручну перевірку; це не бал НМТ.`;
  showQuestion(); requestReveal(); navigate('practice');
}
function examCard(mode, label, meta, generated = false, subject = '') {
  if (generated) return `<button class="exam-library-card exam-library-generated" type="button" data-generated-exam="${subject}" data-generated-variant="${mode}"><span class="exam-card-title">${label}</span><span class="exam-card-meta">${meta}</span><span class="exam-card-badge">навчальна</span></button>`;
  return `<button class="exam-library-card" type="button" data-mode="${mode}"><span class="exam-card-title">${label}</span><span class="exam-card-meta">${meta}</span></button>`;
}
function renderExamLibrary(filter = $('#exam-library-subject')?.value || 'all') {
  const root = $('#exam-library-sections'); if (!root) return;
  root.innerHTML = EXAM_LIBRARY_GROUPS.map(group => {
    if (group.generated) {
      // 4×52 cards would make the page ~26 000 px tall on a phone: one collapsible block per subject.
      const subjects = ['math','ukrainian','history','english'].filter(subject => filter === 'all' || filter === subject);
      return `<section class="exam-library-group"><div class="exam-library-group-heading"><h3>${group.title}</h3><span>${countUk(52 * subjects.length, ['добірка', 'добірки', 'добірок'])}</span></div><p class="muted">${group.copy}</p>${subjects.map(subject => `<details class="exam-library-sets"${filter !== 'all' ? ' open' : ''}><summary><span>${EXAM_SUBJECT_LABELS[subject]}</span><small>52 добірки · ${subject === 'math' ? '22 завдання' : '20 завдань'} · 60 хв</small></summary><div class="exam-library-grid">${Array.from({length:52}, (_, i) => examCard(String(i+1), `Добірка ${String(i+1).padStart(2,'0')}`, subject === 'math' ? '22 завдання · 60 хв' : '20 завдань · 60 хв', true, subject)).join('')}</div></details>`).join('')}</section>`;
    }
    const modes = group.modes.filter(([mode]) => { const m = mode.match(/(?:Math|English|Ukrainian|History)/)?.[0]?.toLowerCase(); return filter === 'all' || !m || m === filter; });
    return `<section class="exam-library-group"><div class="exam-library-group-heading"><h3>${group.title}</h3><span>${modes.length} варіантів</span></div><p class="muted">${group.copy}</p><div class="exam-library-grid">${modes.map(row => examCard(...row)).join('')}</div></section>`;
  }).join('');
  root.querySelectorAll('[data-generated-exam]').forEach(button => button.addEventListener('click', async () => { const subject = button.dataset.generatedExam; if (!await ensureSubjectContent(subject)) return; startGeneratedExam(subject, Number(button.dataset.generatedVariant)); }));
}

// The latest start request wins: a slow content load for an earlier (default)
// request must not replace the topic the learner has just asked for.
let practiceRequest = 0;
let practiceStarting = false;
/** Any new session start makes a still-loading earlier request (e.g. «Помилки») stale, so it cannot replace the new one. */
function cancelPendingStarts() { practiceRequest++; practiceStarting = false; }
function startPractice(subjectId = selectedSubject, topicId = null, mode = 'learn', includeExtra = false, token = ++practiceRequest) {
  if (token !== practiceRequest) return;
  const resume = ready => { practiceStarting = false; if (ready && token === practiceRequest) startPractice(subjectId, topicId, mode, includeExtra, token); };
  // Bookmarks, mistakes and the random set span every bank: load them all first,
  // otherwise saved items from a not-yet-opened subject silently disappear.
  if (['mistakes', 'bookmarks', 'random20'].includes(mode) && !allContentReady) {
    practiceStarting = true;
    void ensureAllOfficialContent().then(resume);
    return;
  }
  if (subjectId === 'math' && content.ensureGeneratedMathLoaded && !content.isGeneratedMathLoaded()) {
    practiceStarting = true;
    void ensureGeneratedMathContent().then(resume);
    return;
  }
  if (content.isSubjectLoaded && !content.isSubjectLoaded(subjectId)) {
    practiceStarting = true;
    void ensureSubjectContent(subjectId, topicId).then(resume);
    return;
  }
  selectedSubject = subjectId;
  const subject = getSubject(subjectId);
  if (!subject) return;
  const allPractice = content.subjects.flatMap(s => questionsFor('practice', s.questions).filter(isEligibleRandomQuestion).map(q => ({...q, subjectId: s.id})));
  const allBookmarkedQuestions = allQuestions().map(q => ({...q, subjectId: topicById(q.topic)?.subjectId || q.subjectId}));
  const practice = questionsFor('practice', subject.questions).filter(q => q.source !== 'ucocyao-nmt-2026-math-demo' || (getMastery({id: q.topic}).n >= 3 && getMastery({id: q.topic}).p >= 0.8)).map(q => ({...q, subjectId}));
  const extraPractice = includeExtra && topicId ? questionsFor('extra_practice', subject.questions).filter(q => q.topic === topicId).map(q => ({...q, subjectId})) : [];
  let eligible = includeExtra
    ? extraPractice
    : practice.filter(q => !topicId || q.topic === topicId);
  if (mode === 'learn' && !topicId) {
    const masteryByTopic = new Map(allTopics().map(topic => [topic.id, getMastery(topic)]));
    const grouped = new Map();
    for (const item of eligible) { const rows = grouped.get(item.topic) || []; rows.push(item); grouped.set(item.topic, rows); }
    const weakFirst = [...grouped.entries()].sort((a, b) => {
      const ma = masteryByTopic.get(a[0]), mb = masteryByTopic.get(b[0]);
      return (ma?.n ? ma.p : bkt.p_init) - (mb?.n ? mb.p : bkt.p_init);
    });
    eligible = weakFirst.flatMap(([, rows]) => randomSample(rows, rows.length));
  }
  if (mode === 'mistakes') {
    const failedIds = latestWrongQuestionIds(state.attempts, state.errorLogClearedAt || 0);
    questionPool = failedIds.map(id => allPractice.find(q => q.id === id)).filter(Boolean);
  } else if (mode === 'bookmarks') {
    questionPool = state.bookmarks.map(id => allBookmarkedQuestions.find(q => q.id === id)).filter(Boolean);
  } else if (mode === 'flashcards') {
    questionPool = practice;
  } else if (mode === 'random20') {
    // Five per subject, so the set really covers all four subjects.
    const bySubject = new Map();
    for (const q of allPractice) { const rows = bySubject.get(q.subjectId) || []; rows.push(q); bySubject.set(q.subjectId, rows); }
    const picked = [...bySubject.values()].flatMap(rows => randomSample(rows, 5));
    const rest = allPractice.filter(q => !picked.includes(q));
    questionPool = randomSample([...picked, ...randomSample(rest, Math.max(0, 20 - picked.length))], 20);
  } else {
    questionPool = (eligible.length ? eligible : practice);
  }
  // A topic without its own tasks silently became «the whole subject»: say so instead.
  const topicFallback = Boolean(topicId && !includeExtra && mode === 'learn' && !eligible.length && questionPool.length);
  if (!questionPool.length) {
    const message = mode === 'mistakes' ? 'Помилок для повторення поки немає. Неправильні відповіді з’являться тут після тренування.' : mode === 'bookmarks' ? 'Обране поки порожнє. Натисни ☆ біля завдання, щоб зберегти його.' : 'Для цієї теми ще немає завдань.';
    showToast(message);
    currentQuestion = null;
    session = {mode, answered: 0, correct: 0, started: Date.now()};
    $('#question-prompt').textContent = message;
    $('#answer-list').innerHTML = emptyStateMarkup(
      mode === 'mistakes' ? 'Немає помилок для повторення' : mode === 'bookmarks' ? 'Обране поки порожнє' : 'Завдань поки немає',
      message,
      mode === 'mistakes' ? 'До тренування' : 'Обрати предмет',
      mode === 'mistakes' ? 'practice' : 'subjects',
    );
    $('#answer-feedback').hidden = true;
    $('#exam-note').hidden = true;
    // Nothing to solve: the previous task's figure, counter and draft pad must not linger.
    $('#question-stimulus').hidden = true;
    $('#question-workpad').hidden = true;
    $('#question-count').textContent = 'Немає завдань';
    $('#question-topic').textContent = '';
    $('#submit-answer').hidden = true;
    $('#next-question').hidden = true;
    $('#hint-button').disabled = true;
    $('#save-question').disabled = true;
    return;
  }
  const notes = {
    mistakes: `Повторюються завдання, де остання відповідь була неправильною. Після відповіді одразу побачиш розбір.`,
    bookmarks: `Збережені тобою завдання; це приватний список у цьому браузері.`,
    flashcards: `Картка показує завдання; спробуй пригадати відповідь, перш ніж відкрити пояснення.`,
    random20: `20 випадкових завдань: по 5 з кожного з чотирьох предметів.`
  };
  $('#exam-note').hidden = !notes[mode];
  if (notes[mode]) $('#exam-note').textContent = notes[mode];
  if (topicFallback) {
    $('#exam-note').hidden = false;
    $('#exam-note').textContent = `Для теми «${topicById(topicId)?.title || topicId}» окремих завдань поки немає, тому тут завдання з усього предмета.`;
  }
  if (includeExtra && extraPractice.length) {
    $('#exam-note').hidden = false;
    $('#exam-note').textContent = `Додаткові варіанти для теми. У звичайному тренуванні показуються 3 приклади кожного шаблону; ці запитання відкрили окремо на прохання учня.`;
  }
  poolIndex = 0;
  session = {mode, answered: 0, correct: 0, picks: {}, started: Date.now(), finite: mode !== 'learn'};
  $('#hint-button').disabled = false;
  $('#save-question').disabled = false;
  renderSubjectCards();
  showQuestion();
  if (topicId || mode !== 'learn' || includeExtra) requestReveal();
}
function startExam(examType = 'demo', studyMode = 'exam') {
  cancelPendingStarts();
  // The frozen eight-question demo stays isolated from the sourced official math set.
  const officialYear = examType.startsWith('officialMath') ? Number(examType.slice('officialMath'.length)) : null;
  const officialMath = Boolean(officialYear);
  const officialSubject = examType.startsWith('officialExam') ? examType.slice('officialExam'.length).toLowerCase() : null;
  const mockMatch = /^(mock(Math|English|Ukrainian|History))(\d+)$/.exec(examType);
  const mockSubject = mockMatch ? ({Math:'math',English:'english',Ukrainian:'ukrainian',History:'history'}[mockMatch[2]]) : null;
  const mockExam = mockMatch ? [...(content.geminiPack2?.mockExams || []), ...(content.geminiVektor1?.mockExams || [])].find(row => row.subject === mockSubject && Number(row.variant) === Number(mockMatch[3])) : null;
  if (mockMatch && !mockExam) { showToast(navigator.onLine === false ? 'Немає з’єднання: цей варіант ще не збережено на пристрої. Відкрий його один раз з інтернетом — далі він працюватиме офлайн.' : 'Не вдалося завантажити цей пробний варіант. Спробуй ще раз.'); return; }
  const subjectExam = officialSubject ? buildNmt2026Practice(officialSubject, findSubject(content, officialSubject)?.questions || []) : null;
  const officialSourceId = officialMath ? `ucocyao-nmt-${officialYear}-math-demo` : null;
  questionPool = subjectExam
    ? subjectExam.questions
    : mockExam
    ? mockExam.items.filter(q => !q.hidden && !hiddenExternalIds().has(q.id)).map(q => ({...q, subjectId: mockExam.subject}))
    : officialMath
    ? getSubject('math').questions.filter(q => q.source === officialSourceId).sort((a, b) => a.original_number - b.original_number).map(q => ({...q, subjectId: 'math'}))
    : content.subjects.flatMap(s => questionsFor('exam', s.questions).map(q => ({...q, subjectId: s.id})));
  const officialPractice = officialMath || Boolean(subjectExam) || Boolean(mockExam);
  $('#exam-note').hidden = false;
  const assisted = studyMode === 'teacher';
  // «З учителем» has no countdown: the note must not promise a timer that never starts.
  const timerText = minutes => assisted ? 'Без таймера: у режимі «З учителем» працюєш у своєму темпі.' : `Таймер — ${minutes} хвилин.`;
  const subjectLabels = {math: 'математика', ukrainian: 'українська мова', history: 'історія України', english: 'англійська мова'};
  $('#exam-note').textContent = mockExam
    ? `Пробний НМТ · ${subjectLabels[mockExam.subject] || mockExam.subject} · варіант ${mockExam.variant}: ${taskCountLabel(questionPool.length)}. ${timerText(mockExam.time_minutes)} Після завершення відкриється результат без переведення у шкалу 100–200.${mockExam.format_differs_from_nmt?.length ? ` Завдання ${mockExam.format_differs_from_nmt.join(', ')} подано в тренувальному форматі — він відрізняється від НМТ-2026.` : ''}`
    : subjectExam
    ? `Навчальний блок НМТ-2026 · ${subjectExam.title}. У завантаженому банку є ${subjectExam.questions.length} із ${subjectExam.target} позицій. ${timerText(60)} ${subjectExam.complete ? 'Це навчальна симуляція, не офіційний тест і не прогноз бала.' : 'Це неповна навчальна добірка, не повний формат і не прогноз бала.'}`
    : officialMath
    ? `Математичний блок демоваріанта УЦОЯО-${officialYear}: ${taskCountLabel(questionPool.length)}. ${timerText(60)} Це тренування на офіційних завданнях, а не прогноз вступного бала.`
    : 'Демонстраційний варіант: ' + taskCountLabel(questionPool.length) + ' із чотирьох предметів. Це не офіційний НМТ і не прогноз бала.';
  $('#exam-note').textContent += ' Можна переходити до будь-якого номера; вибрана відповідь зберігається під час переходу.';
  if (!questionPool.length) return;
  poolIndex = 0;
  session = {mode: 'exam', examType, examInfo: subjectExam, assisted, answered: 0, correct: 0, picks: {}, started: Date.now(), finished: false, timerSeconds: officialPractice && !assisted ? (mockExam?.time_minutes ? mockExam.time_minutes * 60 : 60 * 60) : 0};
  const draftKey = examDraftKey(examType, assisted);
  let savedDraft = null;
  try { savedDraft = parseExamDraft(JSON.parse(localStorage.getItem(draftKey) || 'null'), questionPool.map(q => q.id), state.participantId, content.content_version || 'unknown'); } catch { try { localStorage.removeItem(draftKey); } catch { /* storage disabled */ } }
  const begin = resume => {
    let restoredComplete = false;
    if (resume) {
      poolIndex = savedDraft.poolIndex; session.picks = savedDraft.picks; session.started = Number(savedDraft.started) || Date.now();
      session.answered = Object.keys(session.picks).length;
      if (session.answered >= questionPool.length) restoredComplete = true;
      else if (session.picks[questionPool[poolIndex]?.id] && poolIndex < questionPool.length - 1) poolIndex++;
    } else {
      try { localStorage.removeItem(draftKey); } catch { /* storage disabled */ }
      saveExamDraft();
    }
    if (officialPractice && !resume && !assisted) { const seconds = session.timerSeconds; $('#session-time').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }
    $('#hint-button').disabled = !assisted;
    if (assisted) $('#exam-note').textContent += ' Режим «З учителем»: підказка й розбір доступні після твоєї спроби.';
    renderSubjectCards(); showQuestion(); requestReveal();
    if (restoredComplete) finishExam();
  };
  const answeredBefore = Object.keys(savedDraft?.picks || {}).length;
  if (!savedDraft || !answeredBefore) { begin(false); return; }
  void askConfirm(`Знайдено незавершений варіант (відповідей: ${answeredBefore} з ${questionPool.length}). Продовжити з місця, де зупинився?`, {ok: 'Продовжити', cancel: 'Почати заново'}).then(begin);
}
// Phone: the exam clock sits below the question; a small sticky pill keeps it visible.
function updateExamPill() {
  let pill = document.getElementById('exam-pill');
  const active = session.mode === 'exam' && !session.finished && questionPool.length > 1 && $('#page-practice')?.classList.contains('active');
  // A running exam hides the subject switcher: one click there used to abandon the variant.
  document.body.classList.toggle('exam-running', Boolean(active));
  if (!active) { if (pill) pill.hidden = true; return; }
  if (!pill) {
    pill = document.createElement('div');
    pill.id = 'exam-pill'; pill.className = 'exam-pill'; pill.setAttribute('aria-hidden', 'true');
  }
  // In the panel flow (sticky), so it never covers the question text.
  const panel = $('#page-practice .question-panel');
  if (panel && pill.parentElement !== panel) panel.prepend(pill);
  pill.hidden = false;
  pill.textContent = `№ ${poolIndex + 1}/${questionPool.length} · ${$('#session-time')?.textContent || ''}`;
}
function examDraftKey(examType, assisted = session?.assisted) {
  // Teacher mode shows answers: its draft must never be resumed as a strict exam.
  return examDraftBaseKey(examType) + (assisted ? ':teacher' : '');
}
function examDraftBaseKey(examType) {
  if (/^mock(Math|English|Ukrainian|History)/.test(examType)) return `${EXAM_DRAFT_KEY}:${examType}`;
  if (examType.startsWith('officialMath')) return `${EXAM_DRAFT_KEY}:official-math-${examType.slice('officialMath'.length)}`;
  if (examType.startsWith('officialExam')) return `${EXAM_DRAFT_KEY}:official-exam-${examType.slice('officialExam'.length).toLowerCase()}`;
  return EXAM_DRAFT_KEY;
}
function saveExamDraft() {
  if (session.mode !== 'exam' || session.finished || !questionPool.length) return;
  const draftKey = examDraftKey(session.examType);
  try { localStorage.setItem(draftKey, serializeExamDraft({participantId:state.participantId,contentVersion:content.content_version||'unknown',questionIds:questionPool.map(q=>q.id),poolIndex,picks:session.picks||{},started:session.started})); } catch { /* the in-memory exam still works */ }
}
function responseIsComplete(item, response) {
  const type = item?.type || 'single_choice';
  if (response == null) return false;
  if (type === 'short_answer') return /^\s*[-−–]?\s*\d+(?:[.,]\d+)?\s*$/.test(String(response));
  if (type === 'matching') {
    const values = Object.values(response || {}).filter(value => value !== '' && value != null);
    // On the exam each correct pair scores, so a partial matching is a valid (savable) answer.
    if (session.mode === 'exam') return values.length > 0 && new Set(values).size === values.length;
    return values.length === (item.left || []).length && new Set(values).size === values.length;
  }
  if (type === 'multiple_choice') return Array.isArray(response) && response.length === (Number(item.select) || (item.answer || []).length);
  if (type === 'ordering') return Array.isArray(response) && response.length >= 2 && !response.untouched;
  return Number.isInteger(Number(response));
}
function updateExamQuestionNav() {
  const nav = $('#exam-question-nav');
  if (!nav) return;
  const visible = session.mode === 'exam' && questionPool.length > 1 && !session.finished;
  nav.hidden = !visible;
  if (!visible) { nav.innerHTML = ''; return; }
  const answeredCount = questionPool.filter(item => responseIsComplete(item, session.picks?.[item.id]?.response)).length;
  // Phone: the 22–30 number grid pushed the task below the first screen; it starts folded there.
  if (examNavOpen === null) examNavOpen = !window.matchMedia?.('(max-width: 700px)').matches;
  nav.innerHTML = `<div class="exam-question-nav-head"><button type="button" class="exam-question-nav-toggle" data-exam-nav-toggle aria-expanded="${examNavOpen}" aria-controls="exam-question-grid"><span>Усі завдання</span> <small>відповідей ${answeredCount} з ${questionPool.length}</small> <span class="exam-nav-chevron" aria-hidden="true">▾</span></button><button type="button" class="secondary-button exam-finish-button" data-exam-finish>Завершити варіант</button></div>`
    + `<div id="exam-question-grid" class="exam-question-nav-body"${examNavOpen ? '' : ' hidden'}><p class="exam-question-nav-hint">Позначений номер має збережену відповідь. Натисни номер, щоб перейти до завдання.</p><div class="exam-question-grid">` + questionPool.map((item, index) => {
    const answered = responseIsComplete(item, session.picks?.[item.id]?.response);
    const current = index === poolIndex;
    return `<button type="button" class="exam-question-number${current ? ' current' : ''}${answered ? ' answered' : ''}" data-exam-jump="${index}" ${current ? 'aria-current="step"' : ''} aria-label="Завдання ${index + 1}${current ? ', поточне' : ''}${answered ? ', відповідь збережена' : ', без відповіді'}">${index + 1}</button>`;
  }).join('') + '</div></div>';
}
let examNavOpen = null;
/** NMT lets you hand in the test at any moment: save the current choice, warn about blanks, finish. */
function requestFinishExam() {
  if (session.mode !== 'exam' || session.finished) return;
  saveCurrentExamSelection();
  const unanswered = questionPool.filter(item => !session.picks?.[item.id]).length;
  if (!unanswered) { finishExam(); return; }
  void askConfirm(`Без відповіді ${countUk(unanswered, FORMS.task)}. Завершити варіант?`, {ok: 'Завершити', cancel: 'Повернутися'}).then(yes => { if (yes) finishExam(); });
}
function saveCurrentExamSelection() {
  if (session.mode !== 'exam' || session.answerSubmitted || !currentQuestion || !responseIsComplete(currentQuestion, selectedAnswer)) return;
  const isNewResponse = !session.picks?.[currentQuestion.id];
  session.picks ||= {};
  session.picks[currentQuestion.id] = {answer: selectedAnswer, response: selectedAnswer, seconds: Math.max(1, Math.round((Date.now() - questionClock) / 1000))};
  if (isNewResponse) session.answered++;
  session.answerSubmitted = true;
  saveExamDraft();
}
function jumpToExamQuestion(index) {
  if (session.mode !== 'exam' || !Number.isInteger(index) || index < 0 || index >= questionPool.length || index === poolIndex) return;
  saveCurrentExamSelection();
  poolIndex = index;
  saveExamDraft();
  showQuestion();
}
function showQuestion() {
  const item = questionPool[poolIndex];
  if (!item) return;
  currentQuestion = item;
  session.helpUsed = false;
  document.dispatchEvent(new CustomEvent('vektor:question', {detail:{question:{...item, topicTitle: item.topicTitle || topicById(item.topic)?.title || getSubject(item.subjectId)?.title || ''}, exam:session.mode==='exam' && !session.assisted}}));
  selectedAnswer = session.mode === 'exam' ? (session.picks?.[item.id]?.response ?? null) : null;
  questionClock = Date.now();
  $('#question-prompt').dataset.questionId = item.id;
  session.answerSubmitted = false;
  const subject = getSubject(item.subjectId);
  const topic = topicById(item.topic);
  $('#question-count').textContent = questionCounterLabel({index: poolIndex, total: questionPool.length, finite: session.mode === 'exam' || Boolean(session.finite), mode: session.mode, flashcard: session.mode === 'flashcards'});
  // A finished result screen hides these; every new question brings them back.
  $('#save-question').hidden = false; $('#flag-question').hidden = false;
  $('#question-subject').textContent = subject?.title || '';
  const topicLabel = (typeof item.topic_title === 'string' && item.topic_title.length <= 70 ? item.topic_title : '') || topic?.title || (/[а-яіїєґ]/i.test(String(currentQuestion.topic || '')) ? String(currentQuestion.topic) : EXAM_SUBJECT_LABELS[currentQuestion.subjectId] || 'Завдання');
  $('#question-topic').textContent = topicLabel.toLocaleUpperCase('uk-UA');
  $('#question-prompt').textContent = item.prompt;
  const flashcard = session.mode === 'flashcards';
  $('#answer-list').hidden = flashcard;
  const saved = state.bookmarks.includes(item.id);
  $('#save-question').classList.toggle('saved', saved);
  $('#save-question').setAttribute('aria-pressed', String(saved));
  $('#save-question').setAttribute('aria-label', saved ? 'Прибрати завдання з обраного' : 'Зберегти завдання до обраного');
  $('#save-question').innerHTML = `${saved ? '★' : '☆'} <span>${saved ? 'Збережено' : 'Зберегти'}</span>`;
  $('#question-progress').style.removeProperty('width');
  $('#question-progress').style.setProperty('--progress', String(Math.min(1, (poolIndex + 1) / questionPool.length)));
  $('.question-panel')?.classList.remove('answer-correct-motion', 'answer-wrong-motion');
  renderQuestionResponse(item);
  $('#question-hint')?.remove();
  syncReportButton(item);
  const workpad = $('#question-workpad');
  workpad.hidden = item.subjectId !== 'math';
  const workpadText = $('#question-workpad-text');
  workpadText.value = state.questionNotes?.[item.id] || '';
  workpadText.oninput = () => {
    state.questionNotes ||= {};
    state.questionNotes[item.id] = workpadText.value;
    saveState();
  };
  const feedback = $('#answer-feedback');
  feedback.hidden = true; feedback.className = 'answer-feedback';
  const responseReady = responseIsComplete(item, selectedAnswer);
  $('#submit-answer').hidden = false; $('#submit-answer').disabled = flashcard ? false : !responseReady;
  const strictExam = session.mode === 'exam' && !session.assisted;
  $('#submit-answer').innerHTML = flashcard ? 'Показати відповідь <span aria-hidden="true">→</span>' : strictExam ? 'Зберегти відповідь <span aria-hidden="true">→</span>' : 'Перевірити відповідь <span aria-hidden="true">→</span>';
  // On a strict exam there is no help at all: hide the hint instead of showing a dead button.
  $('#hint-button').hidden = strictExam;
  $('#next-question').hidden = session.mode !== 'exam';
  $('#next-question').textContent = flashcard ? 'Наступна картка →' : (session.mode === 'exam' && poolIndex === questionPool.length - 1 ? 'Завершити варіант →' : session.mode === 'exam' ? 'Пропустити →' : 'Наступне завдання →');
  updateSessionPanel();
  updateExamQuestionNav();
}
function updateSessionPanel() {
  // A finite set (exam, topic test, mistakes) shows «N / total»; an open-ended practice queue shows just N.
  const finite = session.mode === 'exam' || session.finite || questionPool.length <= 30;
  $('#session-answered').textContent = finite ? `${session.answered} / ${questionPool.length}` : String(session.answered);
  $('#session-correct').textContent = session.mode === 'flashcards' || (session.mode === 'exam' && !session.finished) ? '—' : String(session.correct);
}
function renderQuestionResponse(item) { return questionResponseRenderer.renderQuestionResponse(item); }

function openQuestionImage(svg, alt, trigger) {
  if (!svg) return;
  const dialog = $('#figure-zoom-dialog');
  const figure = $('#figure-zoom-content');
  const caption = $('#figure-zoom-caption');
  figure.querySelector('svg')?.remove();
  figure.insertAdjacentHTML('afterbegin', svg);
  caption.textContent = alt;
  const close = $('#figure-zoom-close');
  dialog.__returnFocusTarget = trigger;
  dialog.onclose = () => {
    const target = dialog.__returnFocusTarget;
    dialog.dataset.closeEventSeen = 'yes';
    if (target?.isConnected) setTimeout(() => {
      target.focus({preventScroll: true});
      dialog.dataset.focusRestoreSucceeded = String(document.activeElement === target);
    }, 120);
  };
  close.onclick = () => dialog.close();
  dialog.showModal();
  close.focus();
}
function revealAnswer() {
  if (!currentQuestion) return;
  if (session.mode === 'flashcards') {
    session.answered++;
    $('#submit-answer').hidden = true;
    $('#next-question').hidden = false;
    $('#next-question').textContent = poolIndex === questionPool.length - 1 ? 'Завершити картки →' : 'Наступна картка →';
    $('#hint-button').disabled = true;
    const feedback = $('#answer-feedback');
    feedback.hidden = false;
    feedback.className = 'answer-feedback';
    feedback.innerHTML = `<b>Відповідь:</b> ${escapeHTML(currentQuestion.choices[currentQuestion.answer])}<br>${escapeHTML(explanationText(currentQuestion))}`;
    updateSessionPanel();
    feedback.tabIndex = -1; feedback.focus({preventScroll: true});
    return;
  }
  if (session.answerSubmitted || selectedAnswer === null || $('#submit-answer').disabled) return;
  session.answerSubmitted = true;
  document.dispatchEvent(new CustomEvent('vektor:answer', {detail:{question:currentQuestion, selected:selectedAnswer, exam:session.mode==='exam' && !session.assisted}}));
  $$('.answer-option').forEach(b => { b.disabled = true; });
  $$('#answer-list input, #answer-list select, #answer-list button').forEach(control => { control.disabled = true; });
  $('#submit-answer').hidden = true;
  $('#next-question').hidden = false;
  const feedback = $('#answer-feedback');
  feedback.hidden = false;

  if (session.mode === 'exam' && !session.assisted) {
    // Exam mode: store the choice, reveal nothing until the variant is finished.
    const isNewResponse = !session.picks?.[currentQuestion.id];
    session.picks[currentQuestion.id] = {answer: selectedAnswer, response: selectedAnswer, seconds: Math.max(1, Math.round((Date.now() - questionClock) / 1000))};
    saveExamDraft();
    if (isNewResponse) session.answered++;
    feedback.className = 'answer-feedback';
    feedback.textContent = 'Відповідь збережена. Правильність і пояснення з’являться після завершення варіанта.';
    $('#next-question').textContent = poolIndex === questionPool.length - 1 ? 'Завершити варіант →' : 'Наступне завдання →';
    updateSessionPanel();
    updateExamQuestionNav();
    feedback.tabIndex = -1; feedback.focus({preventScroll: true});
    return;
  }

  if (session.mode === 'topicQuiz') {
    session.picks[currentQuestion.id] = {answer: selectedAnswer, response: selectedAnswer, seconds: Math.max(1, Math.round((Date.now() - questionClock) / 1000))};
    session.answered++;
    feedback.className = 'answer-feedback';
    feedback.textContent = 'Відповідь записана. Розбір буде після завершення тесту.';
    $('#next-question').textContent = poolIndex === questionPool.length - 1 ? 'Показати результат →' : 'Наступне завдання →';
    updateSessionPanel();
    $('#next-question').focus();
    return;
  }

  const result = scoreAnswer(currentQuestion, selectedAnswer);
  const correct = result.correct;
  $('.question-panel')?.classList.remove('answer-correct-motion', 'answer-wrong-motion');
  $('.question-panel')?.classList.add(correct ? 'answer-correct-motion' : 'answer-wrong-motion');
  const previousAttempts = [...state.attempts];
  playFeedbackSound(correct);
  if (!motionIsReduced() && state.sound && typeof navigator.vibrate === 'function') navigator.vibrate(8);
  session.picks ||= {};
  session.picks[currentQuestion.id] = {answer: selectedAnswer, response: selectedAnswer, score: result.score, max: result.max, seconds: Math.max(1, Math.round((Date.now() - questionClock) / 1000)), assisted: Boolean(session.helpUsed)};
  session.answered++; if (correct) session.correct++;
  if (session.mode === 'weakOnly' && !session.routeTopicId) {
    const skill = currentQuestion.skills?.[0] || currentQuestion.topic;
    if (session.streakSkill !== skill) { session.streakSkill = skill; session.topicStreak = 0; }
    session.topicStreak = correct ? session.topicStreak + 1 : 0;
  }
  if (session.mode === 'zeroRoute') {
    const route = state.zeroRoute;
    if (session.routeStage === 'base') {
      session.correctStreak = correct ? session.correctStreak + 1 : 0;
      route.baseCorrect = session.correctStreak;
    } else if (session.routeStage === 'check') {
      route.checkCorrect = (route.checkCorrect || 0) + Number(correct);
    }
    saveState();
  }
  const chosenText = responseDisplay(currentQuestion, selectedAnswer);
  const attempt = recordAnswer(currentQuestion, currentQuestion.subjectId, correct, session.picks[currentQuestion.id].seconds, {chosen: selectedAnswer, response: selectedAnswer, score: result.score, max: result.max, chosenText, mode: session.mode === 'weakOnly' ? 'learn' : session.mode, assisted: Boolean(session.helpUsed)});
  const followUp = correct ? '' : afterWrongAnswer(currentQuestion, attempt);
  state.sessions = Math.max(state.sessions, 1);
  saveState();
  if (['single_choice', 'cloze_choice', undefined].includes(currentQuestion.type)) $$('.answer-option').forEach(b => { const i = Number(b.dataset.answer); if (i === currentQuestion.answer) b.classList.add('correct'); else if (i === selectedAnswer && !correct) b.classList.add('incorrect'); });
  feedback.className = `answer-feedback${correct ? '' : ' wrong'}`;
  const assistanceLabel = session.helpUsed ? '<p class="privacy-note">Відповідь позначено як отриману з допомогою; вона не підвищує самостійну оцінку.</p>' : '';
  const selectedWrongReason = (() => {
    const specific = wrongChoiceReason(currentQuestion, selectedAnswer);
    if (specific) return specific;
    const subject = currentQuestion.subjectId;
    return subject === 'math' ? 'Схоже, помилка в обчисленні або у виборі правила.'
      : subject === 'ukrainian' ? 'Перевір написання й правило української мови.'
      : subject === 'history' ? 'Зістав відповідь із датою, подією та діячами в умові.'
      : subject === 'english' ? 'Знайди в тексті або реченні слова, які підтверджують правильний варіант.'
      : 'Перевір умову завдання та пояснення до вибраного варіанта.';
  })();
  feedback.innerHTML = correct
    ? `<b>Чудово, правильно.</b> ${escapeHTML(explanationText(currentQuestion))}${assistanceLabel}${detailedMarkup(currentQuestion)}`
    : `<b>${result.score ? `Частково правильно: ${result.score}/${result.max}.` : 'Розберімо помилку.'}</b>${assistanceLabel}<p>${escapeHTML(selectedWrongReason)}</p>${chosenText ? `<p class="feedback-yours"><b>Твоя відповідь:</b> ${escapeHTML(chosenText)}</p>` : ''}<p class="feedback-key"><b>Правильна відповідь:</b> ${escapeHTML(correctAnswerDisplay(currentQuestion))}</p>${explanationText(currentQuestion) ? `<p class="feedback-why">${escapeHTML(shortExplanation(explanationText(currentQuestion)))}</p>` : ''}${followUp}<details class="detailed-explanation"><summary>Детальніше · повний розбір і твої попередні помилки</summary>${errorReviewMarkup(currentQuestion, selectedAnswer, result.score, result.max, previousAttempts)}</details>`;
  $('#hint-button').hidden = true;
  // «Пропустити →» made no sense once the answer was checked (mock «З учителем»), and the last item of a finite set ends it.
  $('#next-question').textContent = nextAfterAnswerLabel({mode: session.mode, finite: Boolean(session.finite), isLast: poolIndex >= questionPool.length - 1});
  updateSessionPanel();
  refreshAfterAnswer();
  $('#answer-feedback').tabIndex = -1;
  $('#answer-feedback').focus({preventScroll: true});
  if (window.matchMedia('(max-width: 600px)').matches) {
    const nextStep = $('#answer-feedback [data-open-lesson], #answer-feedback [data-weak-topic]');
    const target = nextStep || $('#answer-feedback');
    const scroller = document.scrollingElement;
    if (scroller && target) {
      const rect = target.getBoundingClientRect();
      const previousBehavior = scroller.style.scrollBehavior;
      scroller.style.scrollBehavior = 'auto';
      scroller.scrollTop = Math.max(0, rect.top + scroller.scrollTop - (window.innerHeight * 0.44) + rect.height / 2);
      requestAnimationFrame(() => { scroller.style.scrollBehavior = previousBehavior; });
    }
  }
}
function finishExam() {
  // The timer can end the variant while «Завершити?» is open; a second call recorded every answer twice.
  if (session.finished) return;
  document.querySelectorAll('dialog.confirm-dialog[open]').forEach(d => { try { d.close('no'); } catch { /* already closed */ } });
  $('#exam-note').hidden = true; // the rules of a running exam are noise on the result screen
  let score = 0, selfScore = 0, maxScore = 0, fullyCorrect = 0;
  const review = [];
  const skipped = [];
  const topicScores = new Map();
  questionPool.forEach(item => {
    const pick = session.picks[item.id];
    const result = scoreAnswer(item, pick ? (pick.response ?? pick.answer) : null);
    maxScore += result.max;
    const topicRow = topicScores.get(item.topic) || {score: 0, max: 0};
    topicRow.max += result.max;
    if (!pick) { topicScores.set(item.topic, topicRow); skipped.push(item); return; }
    score += result.score;
    if (!pick.assisted) selfScore += result.score;
    if (result.correct) fullyCorrect++;
    topicRow.score += result.score; topicScores.set(item.topic, topicRow);
    if (!session.assisted) recordAnswer(item, item.subjectId, result.correct, pick.seconds, {chosen: pick.response ?? pick.answer, response: pick.response ?? pick.answer, score: result.score, max: result.max, chosenText: responseDisplay(item, pick.response ?? pick.answer), mode: 'exam'});
    if (!result.correct) review.push({item, pick, response: pick.response ?? pick.answer, result});
  });
  session.correct = fullyCorrect; session.finished = true;
  const mockSubject = session.examType.match(/^mock(Math|English|Ukrainian|History)/)?.[1];
  const subjectTitle = mockSubject ? ({Math: 'математика', English: 'англійська мова', Ukrainian: 'українська мова', History: 'історія України'}[mockSubject]) : (session.examInfo?.title || 'НМТ');
  state.examHistory = Array.isArray(state.examHistory) ? state.examHistory : [];
  state.examHistory.push({id: `${session.examType}-${session.started}`, examType: session.examType, subjectId: questionPool[0]?.subjectId || selectedSubject, title: mockSubject ? `Пробний НМТ · варіант ${session.examType.match(/\d+$/)?.[0] || ''}` : /^generated-/.test(session.examType) ? `Навчальна добірка ${session.examType.match(/\d+$/)?.[0] || ''}` : (session.examInfo?.title || session.examType), subjectTitle, finishedAt: Date.now(), startedAt: session.started, seconds: Math.max(0, Math.floor((Date.now() - session.started) / 1000)), score, maxScore, errorQuestionIds: review.map(row => row.item.id), skippedQuestionIds: skipped.map(item => item.id)});
  state.examHistory = state.examHistory.slice(-50);
  const draftKey = examDraftKey(session.examType);
  try { localStorage.removeItem(draftKey); } catch { /* storage disabled */ }
  state.sessions++;
  saveState();
  showResultChrome();
  $('#question-topic').textContent = 'РЕЗУЛЬТАТ';
  $('#question-prompt').textContent = session.examInfo
    ? `${session.examInfo.title}: ${score} із ${maxScore} тестових балів`
    : session.examType.startsWith('officialMath')
      ? 'Математичний блок завершено: ' + score + ' із ' + maxScore + ' тестових балів'
      : `Варіант завершено: ${score} із ${maxScore} тестових балів · повністю правильно ${fullyCorrect} із ${questionPool.length}`;
  $('#answer-list').innerHTML = '';
  const feedback = $('#answer-feedback');
  feedback.hidden = false; feedback.className = 'answer-feedback';
  const previous = state.attempts.filter(attempt => Number(attempt.timestamp) < session.started);
  const byTopic = [...topicScores].map(([id, row]) => '<li>' + escapeHTML(topicById(id)?.title || id) + ' — ' + row.score + '/' + row.max + ' балів</li>').join('');
  const examCompleteness = session.examInfo && !session.examInfo.complete
    ? `<p>У банку зараз ${session.examInfo.questions.length} із ${session.examInfo.target} позицій. Це неповна навчальна добірка; у ній немає оцінки за відсутні завдання.</p>` : '';
  // Practice variants shortened by hidden items cannot reach the full NMT-2026 maximum: say so plainly.
  const fullMax = {math: 32, english: 32, ukrainian: 45, history: 54}[/^mock(Math|English|Ukrainian|History)/.exec(session.examType || '')?.[1]?.toLowerCase()];
  const shortenedNote = fullMax && maxScore < fullMax ? `<p class="muted">Цей пробний варіант скорочено: частину завдань приховано до перевірки, тому максимум — ${maxScore} замість ${fullMax} балів НМТ-2026. Порівнюй відсоток, а не суму балів.</p>` : '';
  const skippedCount = questionPool.length - Object.keys(session.picks || {}).length;
  const assistedCount = Object.values(session.picks || {}).filter(p => p.assisted).length;
  feedback.innerHTML = resultRing(score, maxScore, 'Пробний варіант') + shortenedNote + masteryDeltaMarkup([...topicScores.keys()], session.started) + '<p>Загальний результат: ' + score + '/' + maxScore + '. Самостійно: ' + selfScore + '/' + maxScore + (assistedCount ? `; із допомогою — ${assistedCount} завд.` : '') + `${skippedCount ? `. Без відповіді: ${countUk(skippedCount, FORMS.task)}` : ''}. Результат не переведено у шкалу 100–200.</p>` + examCompleteness + '<h3>Результат за темами</h3><ul>' + byTopic + '</ul>' +
    `<div class="exam-result-actions"><button class="subtle-button" data-page="home">На головну</button>${review.length ? '<span class="muted">Нижче — розбір відповідей, які варто повторити.</span>' : (skipped.length ? `<span class="muted">Помилок серед відповідей немає, але без відповіді залишилось ${countUk(skipped.length, FORMS.task)}.</span>` : '<span class="muted">Чудова робота: у цьому варіанті помилок немає.</span>')}</div>` +
    (review.length ? '<h3>Помилки та пояснення</h3>' + review.map(row => errorReviewMarkup(row.item, row.response, row.result.score, row.result.max, previous)).join('') : (skipped.length ? '' : '<p>Усі відповіді правильні.</p>')) + (skipped.length ? `<h3>Без відповіді (${skipped.length})</h3><ol class="exam-skipped">${skipped.map(item => `<li>${escapeHTML(String(item.prompt || '').slice(0, 160))}</li>`).join('')}</ol>` : '');
  $('#submit-answer').hidden = true; $('#next-question').hidden = false;
  $('#next-question').textContent = 'Пройти ще раз ↻';
  $('#question-progress').style.setProperty('--progress', '1');
  updateSessionPanel();
  updateExamQuestionNav();
  refreshAfterAnswer();
}
async function startExamErrorReview(historyId) {
  cancelPendingStarts();
  const record = (state.examHistory || []).find(row => row.id === historyId);
  const reviewIds = [...(record?.errorQuestionIds || []), ...(record?.skippedQuestionIds || [])];
  if (!reviewIds.length) { showToast('У цьому варіанті немає помилок чи пропущених завдань.'); return; }
  // Mock-exam items live outside the subject banks: load the subject's mocks and search them too.
  const subject = record.subjectId || record.subject;
  if (subject) {
    await ensureSubjectContent(subject);
    await content.ensureVektor1Mocks?.(subject);
    await content.ensureGeminiPack2Mocks?.(subject);
  }
  const mockItems = [...(content.geminiPack2?.mockExams || []), ...(content.geminiVektor1?.mockExams || [])].flatMap(exam => (exam.items || []).map(q => ({...q, subjectId: exam.subject})));
  const byId = new Map([...mockItems, ...allQuestions()].map(q => [q.id, q]));
  questionPool = reviewIds.map(id => byId.get(id)).filter(Boolean).map(q => ({...q, subjectId: q.subjectId || topicById(q.topic)?.subjectId}));
  if (!questionPool.length) { showToast('Помилки цього варіанта більше не завантажені.'); return; }
  selectedSubject = questionPool[0].subjectId || selectedSubject;
  poolIndex = 0; session = {mode: 'learn', answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true};
  setMode('learn');
  const skippedCount = (record.skippedQuestionIds || []).filter(id => byId.has(id)).length;
  $('#exam-note').hidden = false;
  $('#exam-note').textContent = `Розбір: ${record.title || 'пробний варіант'} — ${countUk(questionPool.length, FORMS.task)}${skippedCount ? `, з них без відповіді: ${skippedCount}` : ''}. Після кожної відповіді одразу видно розбір.`;
  showQuestion(); requestReveal(); navigate('practice');
}
function nextQuestion() {
  if (session.mode === 'exam' && !session.finished) saveCurrentExamSelection();
  if (session.mode === 'zeroRoute' && !session.finished) {
    if (session.routeStage === 'base' && session.correctStreak >= 3) { startZeroRouteQuestions('check'); return; }
    if (session.routeStage === 'base' && poolIndex >= questionPool.length - 1) {
      const route = state.zeroRoute;
      const topicQuestions = allQuestions().filter(q => q.topic === route?.topicId && q.source !== 'ucocyao-nmt-2026-math-demo' && hasPurpose(q, 'practice') && !hasPurpose(q, 'exam') && !hasPurpose(q, 'lesson_check') && (q.type || 'single_choice') === 'single_choice' && !route.baseSeen.includes(q.id));
      const next = topicQuestions.find(q => q.id.startsWith('gen.')) || topicQuestions[0];
      if (next && route.baseSeen.length < 8) { questionPool.push({...next, subjectId: topicById(route.topicId).subjectId}); route.baseSeen.push(next.id); saveState(); }
      else { startZeroRouteQuestions('check'); return; }
    } else if (session.routeStage === 'check' && poolIndex >= questionPool.length - 1) { finishZeroRoute(); return; }
  }
  if (session.mode === 'weakOnly' && !session.routeTopicId && !session.finished) {
    const current = questionPool[poolIndex];
    const skillOf = q => q?.skills?.[0] || q?.topic;
    const currentSkill = skillOf(current);
    const nextSame = questionPool.slice(poolIndex + 1).some(q => skillOf(q) === currentSkill);
    if (session.topicStreak >= 3 && nextSame) {
      let nextIndex = poolIndex + 1;
      while (skillOf(questionPool[nextIndex]) === currentSkill) nextIndex++;
      poolIndex = nextIndex - 1;
    } else if (session.topicStreak < 3 && !nextSame && poolIndex >= questionPool.length - 1) {
      const seen = new Set(questionPool.map(q => q.id));
      const retry = allQuestions().find(q => skillOf(q) === currentSkill && q.source !== 'ucocyao-nmt-2026-math-demo' && hasPurpose(q, 'practice') && !hasPurpose(q, 'exam') && !hasPurpose(q, 'lesson_check') && !seen.has(q.id) && (q.type || 'single_choice') === 'single_choice');
      if (retry && session.answered < 15) questionPool.push({...retry, subjectId: topicById(retry.topic)?.subjectId});
    }
    if (session.answered >= 15) { finishPracticeCollection(); return; }
  }
  if (session.mode === 'exam' && session.finished) {
    // «Пройти ще раз» repeats the same set in the same mode.
    const generated = /^generated-(\w+)-(\d+)$/.exec(session.examType);
    if (generated) startGeneratedExam(generated[1], Number(generated[2]));
    else startExam(session.examType, session.assisted ? 'teacher' : 'exam');
  }
  else if (session.mode === 'topicQuiz' && session.finished) startTopicTest();
  else if (session.finished && session.mode === 'weakOnly') { navigate('home'); return; }
  else if (session.finished) startPractice(selectedSubject, null, session.mode);
  else if (session.mode === 'exam' && poolIndex >= questionPool.length - 1) {
    const unanswered = questionPool.filter(item => !session.picks?.[item.id]).length;
    if (unanswered) { void askConfirm(`Без відповіді ${countUk(unanswered, FORMS.task)}. Завершити варіант?`, {ok: 'Завершити', cancel: 'Повернутися'}).then(yes => { if (yes) finishExam(); }); return; }
    finishExam();
  }
  else if (session.finite && poolIndex >= questionPool.length - 1) finishPracticeCollection();
  else { poolIndex = session.finite ? poolIndex + 1 : (poolIndex + 1) % questionPool.length; if (session.mode === 'exam') saveExamDraft(); showQuestion(); }
  // The pressed button is hidden for a new question: keep keyboard focus on the question text, not on <body>.
  if ($('#next-question').hidden) { const prompt = $('#question-prompt'); prompt.tabIndex = -1; prompt.focus({preventScroll: true}); }
}
/** Result screens replace the question: drop the last task's figure, draft pad and per-task buttons. */
function showResultChrome() {
  $('#question-count').textContent = 'Підсумок';
  $('#question-stimulus').hidden = true;
  $('#question-workpad').hidden = true;
  $('#question-workpad').open = false;
  $('#save-question').hidden = true;
  $('#flag-question').hidden = true;
  $('#hint-button').hidden = true;
  $('#question-hint')?.remove();
}
function finishPracticeCollection() {
  if (session.collectionFinished) return;
  session.collectionFinished = true;
  showResultChrome();
  const total = session.answered;
  const score = session.correct;
  $('#question-topic').textContent = session.mode === 'flashcards' ? 'КАРТКИ ПЕРЕГЛЯНУТО' : 'ДОБІРКУ ЗАВЕРШЕНО';
  $('#question-prompt').textContent = session.mode === 'flashcards' ? `Переглянуто карток: ${total}` : `Правильно: ${score} із ${total}`;
  $('#answer-list').innerHTML = '';
  const feedback = $('#answer-feedback');
  session.finished = true;
  feedback.hidden = false;
  feedback.className = 'answer-feedback';
  if (session.mode === 'topicQuiz') {
    const previousAttempts = state.attempts.filter(attempt => Number(attempt.timestamp) < session.started);
    const byTopic = new Map();
    quizResults = questionPool.map(item => {
      const pick = session.picks[item.id];
      const response = pick?.response ?? pick?.answer;
      const result = pick ? scoreAnswer(item, response) : {score: 0, max: item.max_score || 1, correct: false};
      const correct = result.correct;
      const group = byTopic.get(item.topic) || {correct: 0, total: 0};
      group.total++; if (correct) group.correct++;
      byTopic.set(item.topic, group);
      if (pick) recordAnswer(item, item.subjectId, correct, pick.seconds || 1, {chosen: response, response, score: result.score, max: result.max, chosenText: responseDisplay(item, response), mode: 'topicQuiz'});
      return {item, pick, response, result, correct};
    });
    session.correct = quizResults.filter(x => x.correct).length;
    const earned = quizResults.reduce((sum, row) => sum + row.result.score, 0);
    const available = quizResults.reduce((sum, row) => sum + row.result.max, 0);
    saveState();
    $('#question-topic').textContent = 'РЕЗУЛЬТАТ ТЕСТУ';
    $('#question-prompt').textContent = `Бал: ${earned} із ${available} · повністю правильно: ${session.correct} із ${questionPool.length}`;
    $('#answer-list').innerHTML = '';
    const breakdown = [...byTopic].map(([id, g]) => `<li>${escapeHTML(topicById(id)?.title || id)} — ${g.correct}/${g.total}</li>`).join('');
    const errors = quizResults.filter(x => !x.correct);
    feedback.innerHTML = `${resultRing(earned, available, 'Тест за темою')}${masteryDeltaMarkup([...byTopic.keys()], session.started)}<h3>Результат за темами</h3><ul>${breakdown}</ul><h3>Пояснення помилок</h3>${quizResults.map(({item, pick, response, result, correct}) => correct ? `<details><summary>✓ ${escapeHTML(topicById(item.topic)?.title || '')}: ${escapeHTML(item.prompt)} — ${result.score}/${result.max}</summary>${detailedMarkup(item)}</details>` : errorReviewMarkup(item, pick ? response : null, result.score, result.max, previousAttempts)).join('')}<button class="subtle-button" id="retry-topic-errors" ${errors.length ? '' : 'disabled'}>Повторити помилки цього тесту (${errors.length})</button>`;
    feedback.querySelector('#retry-topic-errors')?.addEventListener('click', () => {
      questionPool = errors.map(x => ({...x.item, subjectId: x.item.subjectId}));
      session = {mode: 'mistakes', answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true};
      poolIndex = 0; showQuestion();
    });
    feedback.querySelectorAll('[data-open-lesson]').forEach(button => button.addEventListener('click', () => openLesson(button.dataset.openLesson)));
  } else if (session.mode === 'flashcards') {
    feedback.textContent = 'Спробуй пригадати відповідь, перш ніж відкрити пояснення.';
  } else {
    const rows = questionPool.map(item => {
      const pick = session.picks?.[item.id];
      const response = pick?.response ?? pick?.answer ?? null;
      const result = pick ? scoreAnswer(item, response) : {score: 0, max: item.max_score || 1, correct: false};
      return {item, pick, response, result};
    });
    const earned = rows.reduce((sum, row) => sum + row.result.score, 0);
    const max = rows.reduce((sum, row) => sum + row.result.max, 0);
    const wrong = rows.filter(row => !row.result.correct);
    const previousAttempts = state.attempts.filter(attempt => Number(attempt.timestamp) < session.started);
    feedback.innerHTML = `<b>${session.mode === 'mistakes' ? 'Повторення завершено.' : 'Добірку завершено.'} Набрано ${earned} із ${max} балів.</b><p>Минулі помилки й підказки — це спостереження, а не діагноз.</p><h3>Пояснення помилок</h3>${wrong.length ? wrong.map(({item, pick, response, result}) => errorReviewMarkup(item, pick ? response : null, result.score, result.max, previousAttempts)).join('') : '<p>У цій добірці немає помилок, які потрібно розбирати.</p>'}<button class="subtle-button" id="retry-session-errors" ${wrong.length ? '' : 'disabled'}>Пройти лише помилки цієї добірки (${wrong.length})</button>`;
    feedback.querySelector('#retry-session-errors')?.addEventListener('click', () => {
      questionPool = wrong.map(row => ({...row.item}));
      session = {mode: 'mistakes', answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true};
      poolIndex = 0; showQuestion();
    });
    feedback.querySelectorAll('[data-open-lesson]').forEach(button => button.addEventListener('click', () => openLesson(button.dataset.openLesson)));
  }
  $('#submit-answer').hidden = true;
  $('#next-question').hidden = false;
  $('#next-question').textContent = session.mode === 'weakOnly' ? 'Повернутися на сьогодні' : 'Пройти добірку ще раз ↻';
  $('#question-progress').style.setProperty('--progress', '1');
  updateSessionPanel();
}
function showHint() {
  if (!currentQuestion || session.mode === 'exam') return;
  session.helpUsed = true;
  // A persistent block: a toast disappears before a learner can use it.
  let box = $('#question-hint');
  if (!box) {
    box = document.createElement('p');
    box.id = 'question-hint'; box.className = 'question-hint'; box.setAttribute('role', 'note');
    $('#answer-list').after(box);
  }
  box.innerHTML = `<b>Підказка.</b> ${escapeHTML(currentQuestion.hint || 'Розділи задачу на кроки й перевір кожен крок.')}`;

}

const REPORT_TYPES = [['key', 'Неправильна відповідь'], ['prompt', 'Помилка в умові'], ['explanation', 'Незрозумілий розбір'], ['other', 'Інше']];
function toggleQuestionReport() {
  const existing = $('#question-report');
  if (existing) { existing.remove(); $('#flag-question').focus(); return; }
  if (!currentQuestion) return;
  const form = document.createElement('form');
  form.id = 'question-report'; form.className = 'question-report';
  form.innerHTML = `<fieldset><legend>Що не так із завданням?</legend>${REPORT_TYPES.map(([id, label], i) => `<label class="chip"><input type="radio" name="report-type" value="${id}" ${i === 0 ? 'checked' : ''}>${label}</label>`).join('')}</fieldset><label>Коментар (необов’язково)<textarea name="comment" maxlength="600" placeholder="Наприклад: правильна відповідь має бути Б, бо…"></textarea></label><div class="report-actions"><button class="primary-button" type="submit">Зберегти позначку</button><button class="text-button" type="button" data-report-cancel>Скасувати</button><small class="muted">Позначка зберігається на цьому пристрої й потрапляє в резервну копію (Налаштування → Дані), яку можна надіслати автору.</small></div>`;
  $('#page-practice .question-top').after(form);
  form.querySelector('input').focus();
  form.querySelector('[data-report-cancel]').addEventListener('click', toggleQuestionReport);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    state.questionReports = [...(state.questionReports || []), {questionId: currentQuestion.id, type: String(data.get('report-type') || 'other'), comment: String(data.get('comment') || '').trim().slice(0, 600), contentVersion: content.content_version || 'unknown', at: Date.now()}].slice(-300);
    saveState();
    form.remove();
    $('#flag-question').setAttribute('aria-pressed', 'true');
    $('#flag-question').innerHTML = '⚑ <span>Позначено</span>';
    showToast('Дякуємо! Позначку збережено.');
  });
}
function syncReportButton(item) {
  $('#question-report')?.remove();
  const reported = (state.questionReports || []).some(row => row.questionId === item?.id);
  $('#flag-question').setAttribute('aria-pressed', String(reported));
  $('#flag-question').innerHTML = reported ? '⚑ <span>Позначено</span>' : '⚑ <span>Повідомити про помилку</span>';
}


// ---------- hypotheses about prerequisites ----------
// Cached flat view of all loaded questions; rebuilt when a lazy bank adds questions.
let questionIndex = {signature: '', list: [], byId: new Map()};
function questionIndexFor() {
  const signature = content.subjects.map(sub => `${sub.id}:${sub.questions.length}`).join('|');
  if (questionIndex.signature !== signature) {
    const list = content.subjects.flatMap(sub => sub.questions.map(q => ({...q, subjectId: sub.id})));
    questionIndex = {signature, list, byId: new Map(list.map(q => [q.id, q]))};
  }
  return questionIndex;
}
function allQuestions() { return questionIndexFor().list.map(q => ({...q})); }
function questionById(id) { const q = questionIndexFor().byId.get(id); return q ? {...q} : undefined; }
async function ensureSubjectContent(subjectId, topicId = null) {
  if (!content.ensureSubjectLoaded) return true;
  ensureSubjectContent.inFlight ||= new Map();
  const existing = ensureSubjectContent.inFlight.get(subjectId);
  if (existing) return existing;
  const pending = (async () => {
  try {
    const changed = await content.ensureSubjectLoaded(subjectId);
    const geminiChanged = await content.ensureGeminiPack2Subject?.(subjectId, topicId);
    const vektorChanged = await content.ensureVektor1Subject?.(subjectId);
    if (changed || geminiChanged || vektorChanged) { renderTopics(); renderSearch($('#global-search')?.value || ''); }
    return true;
  } catch (error) {
    console.error(`Не вдалося завантажити банк предмета ${subjectId}`, error);
    showToast('Не вдалося завантажити банк предмета. Перевір з’єднання й спробуй ще раз.');
    return false;
  }
  })();
  ensureSubjectContent.inFlight.set(subjectId, pending);
  try { return await pending; } finally { ensureSubjectContent.inFlight.delete(subjectId); }
}
async function ensureGeneratedMathContent() {
  if (!content.ensureGeneratedMathLoaded || content.isGeneratedMathLoaded?.()) return true;
  try {
    await content.ensureGeneratedMathLoaded();
    return true;
  } catch (error) {
    console.error('Не вдалося завантажити згенеровані математичні завдання', error);
    showToast('Не вдалося завантажити математичні завдання. Перевір з’єднання й спробуй ще раз.');
    return false;
  }
}
let allContentReady = false;
async function ensureAllOfficialContent() {
  if (!content.ensureAllOfficialContentLoaded) return true;
  try {
    await content.ensureAllOfficialContentLoaded();
    allContentReady = true;
    renderSearch($('#global-search')?.value || '');
    return true;
  } catch (error) {
    console.error('Не вдалося завантажити мовні банки', error);
    showToast('Не вдалося завантажити всі мовні банки. Перевір з’єднання й спробуй ще раз.');
    return false;
  }
}
async function ensureEnglishVocabularyContent() {
  if (content.ensureVektor1CardsLoaded) {
    try { await content.ensureVektor1CardsLoaded(); } catch (error) { console.warn('Додаткові картки VEKTOR не завантажено', error); }
  }
  if (!content.ensureEnglishVocabularyLoaded || content.englishVocabulary?.loaded) return true;
  try {
    const changed = await content.ensureEnglishVocabularyLoaded();
    if (changed) {
      renderCards();
      renderSearch($('#global-search')?.value || '');
      updateDashboard();
    }
    return true;
  } catch (error) {
    console.error('Не вдалося завантажити англійські картки', error);
    showToast('Не вдалося завантажити словник. Перевір з’єднання й спробуй ще раз.');
    return false;
  }
}
function attachGeneratedVektor1Cards() {
  if (content.ensureVektor1CardsLoaded) return;
  let loading;
  content.ensureVektor1CardsLoaded = async () => {
    if (loading) return loading;
    loading = (async () => {
      const hidden = new Set(content.geminiVektor1?.manifest?.hidden_ids || []);
      const [ukr, hist, vocab] = await Promise.all([
        fetch('../data/generated/vektor1/cards_ukrainian.json').then(r => r.ok ? r.json() : {cards: []}),
        fetch('../data/generated/vektor1/cards_history.json').then(r => r.ok ? r.json() : {cards: []}),
        fetch('../data/generated/vektor1/english_vocab.json').then(r => r.ok ? r.json() : {words: []}),
      ]);
      const imported = [];
      for (const card of [...(ukr.cards || []), ...(hist.cards || [])]) {
        if (card.hidden || hidden.has(card.id) || card.deck === 'Наголоси') continue;
        const subject = card.id.startsWith('XH.') ? 'history' : 'ukrainian';
        imported.push({id: card.id, subject, deckId: `gemini.${subject}:${card.deck || 'знання'}`, front: card.front, back: card.back, note: card.note, status: 'draft', source: 'gemini-vektor1'});
      }
      for (const [index, word] of (vocab.words || []).entries()) {
        if (!word.word || !word.uk) continue;
        imported.push({id: `eng-vocab-gemini-${index + 1}`, subject: 'english', deckId: `eng.vocabulary:${String(word.topic || 'general').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, front: word.word, back: `${word.uk}${word.example ? `\nПриклад: ${word.example}` : ''}`, vocabWord: true, status: 'draft', source: 'gemini-vektor1'});
      }
      const existing = new Set((content.cards || []).map(card => card.id));
      content.cards = [...(content.cards || []), ...imported.filter(card => !existing.has(card.id))];
      return imported.length;
    })();
    return loading;
  };
}
function lessonOrPracticeButton(topic, label = null) {
  if (!topic) return '';
  return topic.lesson
    ? `<button class="lesson-link" data-open-lesson="${escapeAttr(topic.id)}">${escapeHTML(label || `Урок «${topic.title}»`)} →</button>`
    : `<button class="lesson-link" data-practice-topic="${escapeAttr(topic.id)}">${escapeHTML(label || `Тренувати «${topic.title}»`)} →</button>`;
}
/**
 * After a wrong answer (practice or lesson check): open a hypothesis about a direct
 * prerequisite if a real question exists for it; otherwise give a plain recommendation.
 * Returns HTML for the feedback area.
 */
function afterWrongAnswer(question, attempt) {
  const topic = topicById(question.topic);
  // Questions already have a matching card. Put it at the front of the due
  // queue after an error instead of creating a duplicate or falsifying BKT.
  const errorCardId = `question:${question.id}`;
  const previousCard = state.cardSchedule[errorCardId];
  state.cardSchedule[errorCardId] = {box: 1, dueAt: Date.now(), reviews: Number(previousCard?.reviews) || 0, lastRating: 'unknown'};
  const plan = planDiagnostic(question.topic, allTopics(), allQuestions(), state.attempts.filter(a => a.id !== attempt.id));
  if (plan.kind === 'diagnostic') {
    const {hypothesis, created} = openHypothesis(state.hypotheses, {topic: question.topic, prerequisite: plan.prerequisite.id, question: plan.question.id, triggerAttempt: attempt.id});
    if (created) state.hypotheses = [hypothesis, ...state.hypotheses].slice(0, 50);
    return `<div class="answer-next-step"><button class="primary-button" data-diagnostic="${escapeAttr(hypothesis.id)}">Перевірити базову тему →</button><details><summary>Чому цей крок</summary><p>Помилка у «${escapeHTML(topic?.title || 'темі')}» може бути пов’язана з «${escapeHTML(plan.prerequisite.title)}». Одна відповідь не доводить прогалину: потрібні дві різні перевірки.</p></details></div>`;
  }
  const advice = plan.kind === 'insufficient'
    ? `Тема спирається на «${escapeHTML(plan.prerequisites.map(t => t.title).join('», «'))}», але діагностичного завдання для неї ще немає — тож перевірку не починаємо й висновків не робимо. Повтори пояснення й типові помилки цієї теми.`
    : 'Повтори пояснення й типові помилки цієї теми, а потім спробуй схоже завдання.';
  return `<div class="answer-next-step">${topic?.lesson && !lessonView ? lessonOrPracticeButton(topic, 'Відкрити урок') : ''}<details><summary>Чому цей крок</summary><p>${advice}</p></details></div>`;
}

// ---------- one-question quiz (lesson check and diagnostic) ----------
function renderQuiz(container, question, onAnswer) { return quizRenderer.renderQuiz(container, question, onAnswer); }

// ---------- lesson screen ----------
let lessonView = null; // {topicId, step}
function openLesson(topicId, step = 0) {
  const topic = topicById(topicId);
  if (!topic?.lesson) { showToast('Для цієї теми уроку ще немає.'); return; }
  const safeStep = Math.max(0, Math.min(LESSON_STEPS.length - 1, Number(step) || 0));
  lessonView = {topicId, step: safeStep, visited: new Set([safeStep])};
  selectedSubject = topic.subjectId;
  navigate('lesson');
  renderLesson();
}
function renderLesson() { return lessonScreen.renderLesson(); }
function goLessonStep(step) {
  if (!lessonView) return;
  lessonView.step = Math.max(0, Math.min(LESSON_STEPS.length - 1, step));
  if (state.zeroRoute?.topicId === lessonView.topicId && state.zeroRoute.stage === 'lesson') { state.zeroRoute.lessonStep = lessonView.step; saveState(); }
  lessonView.visited.add(lessonView.step);
  const fromTab = $('#lesson-steps').contains(document.activeElement);
  renderLesson();
  window.scrollTo({top: 0, behavior: state.reduceMotion ? 'auto' : 'smooth'});
  // Step tabs are re-rendered and «Далі» hides on the last step: keep keyboard focus on a live element.
  if (fromTab) $(`[data-lesson-step="${lessonView.step}"]`)?.focus({preventScroll: true});
  else if (!document.activeElement || document.activeElement === document.body || document.activeElement.hidden) {
    const heading = $('#lesson-body h2'); if (heading) { heading.tabIndex = -1; heading.focus({preventScroll: true}); }
  }
}

// ---------- diagnostic screen ----------
/** These wrappers keep the route/event layer independent from the view markup. */
function diagnosticNextStep(hypothesis) { return diagnosticView.diagnosticNextStep(hypothesis); }
function renderDiagnosticCenter() { return diagnosticView.renderDiagnosticCenter(); }
/** Make sure an open check points at a valid, unused diagnostic question of ITS prerequisite. */
function ensureNextProbe(hypothesis) {
  const q = questionById(hypothesis.question);
  const used = new Set((hypothesis.evidence || []).map(e => e.question));
  if (q && hasPurpose(q, 'diagnostic') && q.topic === hypothesis.prerequisite && !used.has(q.id)) return hypothesis;
  const plan = planDiagnostic(hypothesis.topic, allTopics(), allQuestions(), state.attempts, hypothesis);
  return plan.kind === 'diagnostic' ? {...hypothesis, question: plan.question.id} : {...hypothesis, status: 'insufficient', resolved: Date.now()};
}
function openDiagnostic(hypothesisId) {
  let hypothesis = state.hypotheses.find(h => h.id === hypothesisId);
  if (!hypothesis || hypothesis.status !== 'open') { showToast('Цю перевірку вже завершено.'); navigate('diagnostics'); return; }
  activeDiagnosticHypothesis = hypothesisId;
  const checked = ensureNextProbe(hypothesis);
  if (checked !== hypothesis) { state.hypotheses = state.hypotheses.map(h => h.id === hypothesisId ? checked : h); saveState(); hypothesis = checked; }
  if (hypothesis.status !== 'open') { navigate('diagnostics'); showToast('Для цієї базової теми немає ще одного діагностичного завдання: даних недостатньо, висновку немає.'); return; }
  const question = questionById(hypothesis.question);
  lessonView = null;
  const prereq = topicById(hypothesis.prerequisite);
  const count = (hypothesis.evidence || []).length;
  navigate('diagnostic');
  $('#diagnostic-why').textContent = `Перевірка ${count + 1} із 2 для базової теми «${prereq?.title}». Висновку з однієї відповіді не буде. Якщо дві відповіді відрізнятимуться, система утримається від висновку.`;
  renderQuiz($('#diagnostic-quiz'), question, ({correct, chosen, seconds}) => {
    const attempt = recordAnswer(question, question.subjectId, correct, seconds, {chosen, mode: 'diagnostic', hypothesis: hypothesis.id});
    let resolved = resolveHypothesis(hypothesis, {question: question.id, correct, attemptId: attempt.id});
    if (resolved.status === 'open') resolved = ensureNextProbe(resolved); // no second task → explicit "insufficient", never a substitute
    state.hypotheses = state.hypotheses.map(h => h.id === hypothesis.id ? resolved : h);
    const saved = saveState();
    refreshAfterAnswer();
    renderDiagnosticCenter();
    const note = saved ? '' : '<p>Увага: браузер не зберіг результат — після перезавантаження його не буде.</p>';
    return `<div class="hypothesis-box"><span class="hypothesis-status ${resolved.status}">${escapeHTML(hypothesisText(resolved))}</span>${note}<div class="quiz-actions">${diagnosticNextStep(resolved)}<button class="lesson-link" data-page-link="diagnostics">До діагностичного центру →</button></div></div>`;
  });
}

// ---------- error log ----------
function fillSelect(select, options, value) {
  select.innerHTML = options.map(([v, label]) => `<option value="${escapeHTML(v)}">${escapeHTML(label)}</option>`).join('');
  select.value = options.some(([v]) => v === value) ? value : '';
}
function renderErrorLog() { return errorLogView.renderErrorLog(); }
/** Mistakes from lazily loaded banks showed a raw id and no correct answer: load their banks, then redraw. */
async function completeErrorLogContent() {
  const missing = state.attempts.filter(a => !a.correct && a.question && !questionById(a.question));
  if (!missing.length) return;
  // Non-enumerable: a UI flag must never be written into saved progress.
  Object.defineProperty(state, 'errorLogLoading', {value: true, writable: true, enumerable: false, configurable: true}); renderErrorLog();
  try {
  const subjects = [...new Set(missing.map(a => a.subject || topicById(a.topic)?.subjectId).filter(Boolean))];
  await Promise.all(subjects.map(id => ensureSubjectContent(id)));
  if (state.attempts.some(a => !a.correct && a.question && !questionById(a.question))) await ensureAllOfficialContent();
  } finally { state.errorLogLoading = false; }
  if ($('#page-errors')?.classList.contains('active')) renderErrorLog();
}
/** After a reload the placement page showed only «Почати»; keep the last result visible on its start screen. */
function renderLastPlacement() {
  const start = $('#placement-start'); if (!start) return;
  let box = $('#placement-last');
  const last = state.lastPlacementResult;
  if (!last?.at) { box?.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'placement-last'; box.className = 'placement-last'; start.prepend(box); }
  const titles = ids => (ids || []).map(id => topicById(id)?.title).filter(Boolean);
  const start3 = titles(last.suggested).slice(0, 3);
  const when = new Date(last.at).toLocaleDateString('uk-UA', {day: 'numeric', month: 'long'});
  box.innerHTML = `<div class="eyebrow">ОСТАННІЙ РЕЗУЛЬТАТ · ${escapeHTML(when)}</div><p>${countUk(last.answered || 0, FORMS.task)}. ${start3.length ? `Почати варто з: <b>${start3.map(escapeHTML).join(', ')}</b>.` : 'Помилок не було — можна рухатися далі за планом.'}</p>${start3.length ? `<button type="button" class="secondary-button" data-route-topic="${escapeAttr(last.suggested[0])}">Відкрити першу тему</button>` : ''}`;
}

/** The app's own confirmation dialog (a native confirm() looks foreign in the PWA). */
function askConfirm(message, {ok = 'Так', cancel = 'Скасувати', danger = false} = {}) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog';
    dialog.setAttribute('aria-labelledby', 'confirm-dialog-text');
    dialog.innerHTML = `<p id="confirm-dialog-text">${escapeHTML(message)}</p><div class="confirm-dialog-actions"><button type="button" class="secondary-button" data-confirm="no">${escapeHTML(cancel)}</button><button type="button" class="${danger ? 'danger-button' : 'primary-button'}" data-confirm="yes">${escapeHTML(ok)}</button></div>`;
    const opener = document.activeElement;
    let settled = false;
    const done = value => { if (settled) return; settled = true; dialog.close(); dialog.remove(); opener?.focus?.(); resolve(value); };
    // Closed from outside (finished exam, swipe-back): settle as «no» instead of leaving the caller hanging.
    dialog.addEventListener('close', () => { if (!settled) { settled = true; dialog.remove(); resolve(false); } });
    dialog.addEventListener('click', event => { const b = event.target.closest('[data-confirm]'); if (b) done(b.dataset.confirm === 'yes'); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); done(false); });
    document.body.append(dialog);
    if (dialog.showModal) { dialog.showModal(); dialog.querySelector('[data-confirm="yes"]').focus(); }
    else resolve(confirm(message));
  });
}
async function clearErrorLog() {
  if (!await askConfirm('Очистити журнал помилок? Записи до цього моменту буде приховано, попередні сигнали видалено. Спроби для оцінки прогресу залишаться.', {ok: 'Очистити', danger: true})) return;
  state.errorLogClearedAt = Date.now();
  state.hypotheses = [];
  saveState();
  renderErrorLog();
  showToast('Журнал помилок очищено');
}

// ---------- wiring ----------
function bindEvents() {
  renderExamLibrary();
  $('#exam-library-subject')?.addEventListener('change', event => renderExamLibrary(event.target.value));
  const pilotActive = pilotRequested || state.pilot.enabled;
  let edgeGesture = null;
  document.addEventListener('pointerdown', event => {
    if (window.innerWidth > 600 || event.pointerType !== 'touch' || event.clientX > 18 || document.querySelector('dialog[open]')) return;
    if (event.target.closest('input,textarea,select,button,a,[contenteditable="true"]')) return;
    edgeGesture = {id:event.pointerId, x:event.clientX, y:event.clientY};
  }, {passive:true});
  document.addEventListener('pointerup', event => {
    if (!edgeGesture || edgeGesture.id !== event.pointerId) return;
    const dx = event.clientX - edgeGesture.x, dy = event.clientY - edgeGesture.y;
    edgeGesture = null;
    if (dx > 90 && Math.abs(dy) < 50 && history.state?.page) history.back();
  }, {passive:true});
  document.addEventListener('pointercancel', () => { edgeGesture = null; }, {passive:true});
  let sheetGesture = null;
  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || event.button > 0 || motionIsReduced()) return;
    const dialog = event.target.closest('dialog[open]');
    if (!dialog || event.clientY > dialog.getBoundingClientRect().top + 64 || event.target.closest('button,input,textarea,select')) return;
    sheetGesture = {dialog, id:event.pointerId, x:event.clientX, y:event.clientY};
  }, {passive:true});
  document.addEventListener('pointerup', event => {
    if (!sheetGesture || sheetGesture.id !== event.pointerId) return;
    const {dialog,x,y} = sheetGesture; sheetGesture = null;
    if (event.clientY - y > 100 && Math.abs(event.clientX - x) < 60 && dialog.open && dialog.scrollTop <= 0) dialog.close();
  }, {passive:true});
  document.addEventListener('pointercancel', () => { sheetGesture = null; }, {passive:true});
  const demoButton = $('[data-mode="exam"]');
  if (demoButton) demoButton.hidden = pilotActive;
  $$('[data-mode^="officialExam"]').forEach(button => {
    const subjectId = button.dataset.mode.slice('officialExam'.length).toLowerCase();
    button.hidden = pilotActive && !isPilotSubjectInScope(subjectId);
  });
  $('#quiz-subject').innerHTML = content.subjects.map(s => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.title)}</option>`).join('');
  $('#participant-code').value = state.participantId;
  $('#search-subject').innerHTML = `<option value="all">Усі предмети</option>` + content.subjects.map(subject => `<option value="${escapeHTML(subject.id)}">${escapeHTML(subject.title)}</option>`).join('');
  renderPilotStatus();
  const refreshQuizTopics = () => {
    const subject = getSubject($('#quiz-subject').value);
    $('#quiz-topic').innerHTML = (subject?.topics || []).map(t => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.title)}</option>`).join('');
    [...$('#quiz-topic').options].forEach((o, i) => { o.selected = i === 0; });
  };
  refreshQuizTopics();
  $('#quiz-subject').addEventListener('change', refreshQuizTopics);
  $('#start-topic-quiz').addEventListener('click', startTopicTest);
  $('#start-placement').addEventListener('click', () => placement.start());
  $('#card-deck').addEventListener('change', () => { cards.clearActiveCard(); renderCards(); });
  $('#card-new-limit').addEventListener('change', e => { const value = Number(e.target.value); state.cardNewLimit = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 10; saveState(); renderCards(); });
  $('#reveal-card').addEventListener('click', revealScheduledCard);
  $$('[data-card-rating]').forEach(button => button.addEventListener('click', () => rateScheduledCard(button.dataset.cardRating)));
  const studyCard = $('#study-card');
  let cardSwipe = null;
  studyCard.addEventListener('pointerdown', event => {
    // Reduced-motion disables visual animation, not the card gesture itself.
    if ($('#card-back').hidden || event.button > 0) return;
    cardSwipe = {id:event.pointerId, x:event.clientX, y:event.clientY};
    try { studyCard.setPointerCapture?.(event.pointerId); } catch { /* synthetic or expired pointer */ }
  });
  studyCard.addEventListener('pointermove', event => {
    if (!cardSwipe || cardSwipe.id !== event.pointerId) return;
    const dx = event.clientX - cardSwipe.x, dy = event.clientY - cardSwipe.y;
    if (Math.abs(dx) < Math.abs(dy)) return;
    studyCard.style.setProperty('--swipe-x', `${dx}px`);
    studyCard.style.setProperty('--swipe-tilt', `${Math.max(-8, Math.min(8, dx / 22))}deg`);
  });
  const finishCardSwipe = event => {
    if (!cardSwipe || cardSwipe.id !== event.pointerId) return;
    const dx = event.clientX - cardSwipe.x;
    cardSwipe = null;
    studyCard.style.removeProperty('--swipe-x');
    studyCard.style.removeProperty('--swipe-tilt');
    if (Math.abs(dx) >= 105 && !$('#card-back').hidden) rateScheduledCard(dx > 0 ? 'known' : 'unknown');
  };
  studyCard.addEventListener('pointerup', finishCardSwipe);
  studyCard.addEventListener('pointercancel', () => { cardSwipe = null; studyCard.style.removeProperty('--swipe-x'); studyCard.style.removeProperty('--swipe-tilt'); });
  $('#speak-card').addEventListener('click', speakScheduledEnglishCard);
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', () => {
    const button = $('#speak-card');
    const available = speechSynthesis.getVoices().some(voice => /^en([_-]|$)/i.test(voice.lang || ''));
    button.hidden = !cards.getActiveCard()?.reverse || $('#card-back').hidden || !available;
  });
  $('#game-pairs').addEventListener('click', startPairGame);
  $('#game-lightning').addEventListener('click', startLightningGame);
  $('#game-type').addEventListener('click', startTypedGame);
  $('#game-cloze').addEventListener('click', startClozeGame);
  $('#start-daily-challenge').addEventListener('click', async () => {
    if (await ensureEnglishVocabularyContent()) startDailyChallenge();
  });
  $('#summary-filter').addEventListener('input', e => renderSummaries(e.target.value));
  $('#print-summaries').addEventListener('click', () => { if (inEmbeddedFrame) { showToast('У вбудованому вікні друк заблоковано браузером. Відкрий AXON у звичайній вкладці й натисни ще раз.'); return; } window.print(); });
  $('#global-search').addEventListener('input', async e => {
    const query = e.target.value;
    if (query.trim() && !await ensureGeneratedMathContent()) return;
    renderSearch(query);
  });
  $('#search-subject').addEventListener('change', async () => {
    const subjectId = $('#search-subject').value;
    const ready = subjectId === 'all' ? await ensureAllOfficialContent() : await ensureSubjectContent(subjectId);
    if (ready) renderSearch();
  });
  $('#exam-date').addEventListener('change', e => {
    const value = e.target.value;
    if (value) {
      const chosen = new Date(`${value}T00:00:00`); const today = new Date(); today.setHours(0, 0, 0, 0);
      const limit = new Date(today); limit.setFullYear(limit.getFullYear() + 2);
      if (!Number.isFinite(chosen.getTime()) || chosen < today || chosen > limit) {
        e.target.value = state.planner.examDate || '';
        showToast('Обери дату від сьогодні до двох років наперед.'); renderPlanner(); return;
      }
    }
    state.planner.examDate = value; saveState(); renderPlanner(); renderProfile(state);
  });
  $('#target-score').addEventListener('change', e => {
    const value = Number(e.target.value);
    if (e.target.value && (!Number.isInteger(value) || value < 100 || value > 200)) {
      e.target.value = state.planner.targetScore || '';
      showToast('Ціль має бути цілим числом від 100 до 200.');
      return;
    }
    state.planner.targetScore = e.target.value ? value : null;
    saveState(); renderPlanner(); renderProfile(state);
  });
  $('#plan-minutes').addEventListener('change', e => { state.planner.minutesPerDay = Math.max(5, Math.min(180, Number(e.target.value) || 20)); saveState(); renderPlanner(); renderProfile(state); });
  $('#export-backup').addEventListener('click', async () => {
    const attempts = attemptStore ? await attemptStore.getAll().catch(() => state.attempts) : state.attempts;
    const events = attemptStore?.getRecommendationEvents ? await attemptStore.getRecommendationEvents().catch(() => recommendationEvents) : recommendationEvents;
    const participantId = state.pilot?.enabled ? state.pilot.code : state.participantId;
    const ownEvents = events.filter(event => event.participantId === participantId);
    await saveTextFile(JSON.stringify(makeBackup({...state, attempts, recommendationEvents: ownEvents}), null, 2), `vektor-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json',attemptStore ? 'Повну резервну копію завантажено.' : 'Резервну копію доступних спроб завантажено. Сховище обмежене.');
  });
  $('#storage-recovery-dismiss')?.addEventListener('click', () => { stateStore.markHealthy(); saveState(); $('#storage-recovery-alert').hidden = true; });
  $('#import-backup').addEventListener('change', async e => {
    const file = e.target.files?.[0]; if (!file) return;
    let previousAttempts = null, previousEvents = null, previousState = state;
    const previousRawState = storageGet(STORE_KEY);
    try {
      const result = parseBackupText(await file.text());
      if (!result.ok) throw new Error(result.reason);
      if (!await askConfirm('Замінити поточний локальний прогрес даними з резервної копії?', {ok: 'Замінити', danger: true})) return;
      const restored = repairState({...defaultState(), ...result.state});
      restored.planner.focusTopics = restored.planner.focusTopics.filter(id => topicById(id));
      const wasPilotBackup = Boolean(restored.pilot.enabled);
      if (wasPilotBackup) {
        restored.pilot = {...defaultState().pilot};
        restored.participantId = makeParticipantId();
        restored.recommenderVariant = 'bkt_graph';
      }
      const importedAttempts = restored.attempts.map(a => ({...a, participantId: a.participantId || restored.participantId}));
      previousAttempts = attemptStore ? await attemptStore.getAll().catch(() => []) : [...state.attempts];
      previousEvents = attemptStore?.getRecommendationEvents ? await attemptStore.getRecommendationEvents().catch(() => [...recommendationEvents]) : [...recommendationEvents];
      if (attemptStore) await attemptStore.replaceAll(importedAttempts);
      else restored.attempts = importedAttempts.slice(0, 200);
      const importedEvents = Array.isArray(result.state.recommendationEvents) ? result.state.recommendationEvents.filter(row => row && typeof row === 'object') : [];
      if (attemptStore?.clearRecommendationEvents) {
        await attemptStore.clearRecommendationEvents();
        for (const event of importedEvents) await attemptStore.putRecommendationEvent(event);
      }
      recommendationEvents = importedEvents;
      stateStore.markHealthy();
      restored.mastery = replayAttempts(restored.attempts, bkt);
      state = restored;
      if (!saveState()) throw new Error('Не вдалося атомарно записати резервну копію.');
      renderAttemptStorageStatus(); renderPilotStatus(); updateDashboard(); renderTopics(); renderCards(); renderErrorLog(); renderDiagnosticCenter(); showToast(wasPilotBackup ? 'Копію відновлено. Пілот вимкнено; для участі потрібна нова згода.' : 'Прогрес відновлено.');
    } catch (error) {
      // Restore IndexedDB if localStorage failed after it was replaced.
      try {
        if (previousAttempts && attemptStore) await attemptStore.replaceAll(previousAttempts);
        if (previousEvents && attemptStore?.clearRecommendationEvents) {
          await attemptStore.clearRecommendationEvents();
          for (const event of previousEvents) await attemptStore.putRecommendationEvent(event);
        }
      } catch (rollbackError) { console.error('Не вдалося відкотити імпорт резервної копії', rollbackError); }
      state = previousState;
      recommendationEvents = previousEvents || recommendationEvents;
      try {
        if (previousRawState == null) localStorage.removeItem(STORE_KEY);
        else localStorage.setItem(STORE_KEY, previousRawState);
        stateStore.markHealthy();
      } catch (restoreError) { console.error('Не вдалося відновити локальний стан після імпорту', restoreError); }
      showToast(error.message || 'Не вдалося прочитати цей файл.');
    }
    finally { e.target.value = ''; }
  });
  $('#open-more-menu').addEventListener('click', () => $('#more-menu').showModal());
  $$('[data-open-more]').forEach(button => button.addEventListener('click', () => $('#more-menu').showModal()));
  $('#close-more-menu').addEventListener('click', () => $('#more-menu').close());
  $('#onboarding-next').addEventListener('click', () => renderOnboardingStep(onboardingStep + 1));
  $('#onboarding-back')?.addEventListener('click', () => renderOnboardingStep(onboardingStep - 1));
  $('#onboarding-skip').addEventListener('click', () => completeOnboarding('home', {skip: true}));
  $('#onboarding-to-placement').addEventListener('click', () => completeOnboarding('placement'));
  $('#onboarding-to-subjects').addEventListener('click', () => completeOnboarding('subjects'));
  $('#first-run-dialog').addEventListener('close', () => document.body.classList.remove('onboarding-open'));
  // Esc means «not now»: treat it like «Пропустити» so the dialog does not return on every visit.
  $('#first-run-dialog').addEventListener('cancel', event => { event.preventDefault(); if (!state.onboardingDone) completeOnboarding('home', {skip: true}); });
  $('#start-weak-practice')?.addEventListener('click', () => startWeakPractice());
  $('#more-menu').addEventListener('click', event => { if (event.target === $('#more-menu')) $('#more-menu').close(); });
  $('#subject-select').addEventListener('change', e => { selectedSubject = e.target.value; renderTopics(); });
  $('#progress-subject').addEventListener('change', e => { progressSubjectFilter = e.target.value; renderMastery(); });
  $('#km-subject')?.addEventListener('change', e => { knowledgeMapSubject = e.target.value; knowledgeMap.render(); });
  $('#submit-answer').addEventListener('click', revealAnswer);
  $('#next-question').addEventListener('click', nextQuestion);
  $('#hint-button').addEventListener('click', showHint);
  $('#mobile-menu').addEventListener('click', () => {
    const open = $('#sidebar').classList.toggle('open');
    syncSidebar();
    if (open) $('#sidebar .nav-item.active, #sidebar .nav-item')?.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('#sidebar').classList.contains('open')) { $('#sidebar').classList.remove('open'); syncSidebar(); $('#mobile-menu').focus(); }
    if ($('#page-cards').classList.contains('active') && cards.getActiveCard() && !isPracticeHotkeyTargetInteractive(event.target)) {
      if (event.code === 'Space') { event.preventDefault(); flipScheduledCard(); return; }
      const rating = {'1': 'unknown', '2': 'hard', '3': 'known'}[event.key];
      if (rating && !$('#card-back').hidden) { rateScheduledCard(rating); return; }
    }
    if (!$('#page-practice').classList.contains('active')) return;
    if (event.key === 'Enter' && !isPracticeHotkeyTargetInteractive(event.target)) {
      if (!$('#submit-answer').hidden && !$('#submit-answer').disabled) revealAnswer();
      else if (!$('#next-question').hidden && !$('#next-question').disabled) nextQuestion();
      return;
    }
    if (isPracticeHotkeyTargetInteractive(event.target)) return;
    const hotkey = practiceHotkey(event);
    if (typeof hotkey === 'number' && !$('#submit-answer').hidden) $$('[data-answer]')[hotkey - 1]?.click();
    if (hotkey === 'hint' && !$('#hint-button').hidden && !$('#hint-button').disabled) showHint();
    if (hotkey === 'bookmark' && currentQuestion && !$('#save-question').hidden) $('#save-question').click();
  });
  NARROW.addEventListener?.('change', syncSidebar);
  syncSidebar();
  scheduleTimedThemeRefresh();
  const toggleSound = () => { state.sound = !state.sound; saveState(); applyPreferences(); showToast(state.sound ? 'Звук увімкнено' : 'Звук вимкнено'); };
  $('#sound-toggle').addEventListener('click', toggleSound);
  $('#sound-setting').addEventListener('click', toggleSound);
  $$('[data-theme-choice]').forEach(b => b.addEventListener('click', () => { state.theme = b.dataset.themeChoice; state.themeMode = 'manual'; $('#theme-mode').value = 'manual'; saveState(); applyPreferences(); }));
  $('#theme-mode').addEventListener('change', e => { state.themeMode = ['manual','system','time'].includes(e.target.value) ? e.target.value : 'manual'; saveState(); applyPreferences(); scheduleTimedThemeRefresh(); });
  $$('.color-dot[data-accent]').forEach(b => b.addEventListener('click', () => { state.accent = b.dataset.accent; saveState(); applyPreferences(); }));
  $('#exam-mode-cancel')?.addEventListener('click', () => $('#exam-mode-dialog')?.close());
  // Cancel, Esc or a backdrop close leave the running session as it was: un-highlight the card that was not started.
  $('#exam-mode-dialog')?.addEventListener('close', () => {
    if (!pendingExamType) return;
    pendingExamType = null;
    setMode(session.mode === 'exam' ? session.examType : (session.mode || 'learn'));
  });
  $$('[data-exam-mode]').forEach(button => button.addEventListener('click', () => {
    if (!pendingExamType) return;
    const type = pendingExamType; const studyMode = button.dataset.examMode === 'teacher' ? 'teacher' : 'exam';
    pendingExamType = null; $('#exam-mode-dialog')?.close(); setMode(type); startExam(type, studyMode);
  }));
  $('#custom-accent')?.addEventListener('input', e => { const value=e.target.value; if (/^#[0-9a-f]{6}$/i.test(value)) { state.profile.customAccent=value.toLowerCase(); saveState(); applyPreferences(); } });
  $('#reset-custom-accent')?.addEventListener('click', () => { state.profile.customAccent=''; saveState(); applyPreferences(); showToast('Акцент повернено до палітри теми.'); });
  $('#pet-character')?.addEventListener('change', event => { state.profile.petCharacter = event.target.value; saveState(); applyPreferences(); document.dispatchEvent(new CustomEvent('vektor:pet-character', {detail: {id: event.target.value}})); showToast('Персонажа помічника змінено.'); });
  const petSettingChange = () => { state.profile.petEnabled = Boolean($('#pet-enabled')?.checked); state.profile.petScale = Number($('#pet-scale')?.value) || 3; state.profile.petOpacity = (Number($('#pet-opacity')?.value) || 100) / 100; state.profile.petStyle = $('#pet-style')?.value === 'pixel' ? 'pixel' : 'hd'; state.profile.petRememberPosition = Boolean($('#pet-remember-position')?.checked); saveState(); applyPreferences(); };
  ['#pet-enabled','#pet-scale','#pet-opacity','#pet-style','#pet-remember-position'].forEach(sel => $(sel)?.addEventListener('change', petSettingChange));
  $('#pet-reset-settings')?.addEventListener('click', () => { state.profile.petEnabled = true; state.profile.petScale = 3; state.profile.petOpacity = 1; state.profile.petStyle = 'hd'; state.profile.petRememberPosition = true; saveState(); applyPreferences(); showToast('Налаштування помічника скинуто.'); });
  $('#pet-reset-position')?.addEventListener('click', () => { document.dispatchEvent(new CustomEvent('vektor:pet-reset-position')); const pet=document.querySelector('[data-pet-widget]'); if (pet) pet.dataset.petPosition='right'; showToast('Помічника повернуто в куток.'); });
  const customThemeSnapshot = name => ({name: name.trim().slice(0,24), theme: state.theme, themeMode: 'manual', accent: state.accent, customAccent: state.profile.customAccent || '', texture: state.profile.texture || 'none', textureIntensity: Number(state.profile.textureIntensity) || 0.04});
  $('#save-custom-theme')?.addEventListener('click', () => {
    const name = $('#custom-theme-name')?.value?.trim();
    if (!name) { showToast('Дай темі коротку назву.'); return; }
    const themes = Array.isArray(state.profile.customThemes) ? state.profile.customThemes : [];
    const item = customThemeSnapshot(name);
    const existing = themes.findIndex(row => row.name.toLocaleLowerCase('uk') === name.toLocaleLowerCase('uk'));
    if (existing >= 0) themes[existing] = item; else themes.push(item);
    state.profile.customThemes = themes.slice(-10); saveState(); applyPreferences();
    $('#custom-theme-name').value = ''; showToast('Тему збережено на цьому пристрої.');
  });
  $('#custom-theme-select')?.addEventListener('change', event => {
    const item = state.profile.customThemes?.[Number(event.target.value)];
    if (!item) return;
    state.theme = item.theme; state.themeMode = 'manual'; state.accent = item.accent || 'violet'; state.profile.customAccent = item.customAccent || ''; state.profile.texture = item.texture || 'none'; state.profile.textureIntensity = Number(item.textureIntensity) || 0.04;
    saveState(); applyPreferences(); showToast(`Тему «${item.name}» застосовано.`);
  });
  $('#delete-custom-theme')?.addEventListener('click', () => {
    const select = $('#custom-theme-select'); const index = Number(select?.value);
    if (!Number.isInteger(index) || index < 0 || !Array.isArray(state.profile.customThemes?.slice())) { showToast('Спочатку обери збережену тему.'); return; }
    state.profile.customThemes.splice(index,1); saveState(); applyPreferences(); showToast('Збережену тему видалено.');
  });
  const updateRgbAccent = () => {
    const values = ['r','g','b'].map(key => Math.max(0,Math.min(255,Number($(`#accent-${key}`)?.value || 0))));
    const hex = `#${values.map(value => value.toString(16).padStart(2,'0')).join('')}`;
    state.profile.customAccent = hex; saveState(); applyPreferences();
  };
  ['r','g','b'].forEach(key => $(`#accent-${key}`)?.addEventListener('input', updateRgbAccent));
  const saveTypography = field => {
    const key = field.dataset.typography;
    if (!key) return;
    const numeric = ['uiScale','uiWeight','readingScale','lineHeight','letterSpacing','columnWidth'].includes(key);
    state.profile.typography[key] = numeric ? Number(field.value) : field.value;
    saveState(); applyPreferences();
    if(key==='uiScale') $('#ui-scale-output').value = `${field.value}%`;
    if(key==='readingScale') $('#reading-scale-output').value = `${field.value}%`;
  };
  $$('[data-typography]').forEach(field => { field.addEventListener('input', () => saveTypography(field)); field.addEventListener('change', () => saveTypography(field)); });
  $('#reset-typography').addEventListener('click', () => { state.profile.typography = {...defaultState().profile.typography}; saveState(); applyPreferences(); showToast('Рекомендовані налаштування читання відновлено.'); });
  $('#profile-name').addEventListener('input', e => { state.profile.name = e.target.value.trim().slice(0,40); saveState(); renderProfile(state); });
  $('#profile-avatar').addEventListener('change', e => { state.profile.avatarColor = e.target.value; saveState(); renderProfile(state); });
  for (const id of ['math','ukrainian','history','english']) $(`#profile-goal-${id}`).addEventListener('change', e => {
    const value = e.target.value ? Number(e.target.value) : null;
    if(value!==null && (!Number.isInteger(value)||value<100||value>200)){e.target.value=state.planner.targetScores[id]||'';showToast('Ціль має бути цілим числом від 100 до 200.');return;}
    state.planner.targetScores[id]=value;saveState();
  });
  $('#profile-exam-date').addEventListener('change', e => {
    const value=e.target.value;
    if(value){const chosen=new Date(`${value}T00:00:00`),today=new Date();today.setHours(0,0,0,0);const limit=new Date(today);limit.setFullYear(limit.getFullYear()+2);if(!Number.isFinite(chosen.getTime())||chosen<today||chosen>limit){e.target.value=state.planner.examDate||'';showToast('Обери дату від сьогодні до двох років наперед.');return;}}
    state.planner.examDate=value;saveState();$('#exam-date').value=value;renderPlanner();
  });
  $('#profile-minutes-per-day').addEventListener('change', e => {state.planner.minutesPerDay=Math.max(5,Math.min(180,Number(e.target.value)||20));e.target.value=String(state.planner.minutesPerDay);saveState();$('#plan-minutes').value=String(state.planner.minutesPerDay);renderPlanner();});
  $('#feedback-sound-style').addEventListener('change', e => { state.soundStyle = e.target.value === 'classic' ? 'classic' : 'soft'; saveState(); });
  $('#soundscape-choice').addEventListener('change', async e => { state.soundscape.kind = e.target.value; saveState(); if(ambientSound.getState()!=='off'){ if(e.target.value==='off') await ambientSound.stop(); else await ambientSound.start(e.target.value,{volume:state.soundscape.volume,sleepMinutes:state.soundscape.sleepMinutes}); } });
  $('#soundscape-volume').addEventListener('input', e => { state.soundscape.volume = Number(e.target.value)/100; ambientSound.setVolume(state.soundscape.volume); saveState(); });
  $('#soundscape-timer').addEventListener('change', e => { state.soundscape.sleepMinutes = Number(e.target.value); saveState(); });
  $('#soundscape-toggle').addEventListener('click', async () => {
    if(ambientSound.getState()!=='off'){await ambientSound.stop();showToast('Фоновий звук зупинено.');return;}
    const kind=$('#soundscape-choice').value;
    if(kind==='off'){showToast('Спочатку обери звук.');return;}
    const ok=await ambientSound.start(kind,{volume:state.soundscape.volume,sleepMinutes:state.soundscape.sleepMinutes});
    if(!ok)showToast('Цей браузер не підтримує фонове відтворення звуку.');
  });
  const systemTheme = globalThis.matchMedia?.('(prefers-color-scheme: light)');
  systemTheme?.addEventListener?.('change', () => { if(state.themeMode==='system') applyPreferences(); });
  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('motion-paused', document.hidden);
    if(state.themeMode==='time' && !document.hidden) { applyPreferences(); scheduleTimedThemeRefresh(); }
  });
  $('#motion-setting').addEventListener('click', () => { state.reduceMotion = !state.reduceMotion; saveState(); applyPreferences(); });
  $('#background-texture').addEventListener('change', event => { state.profile.texture = Object.hasOwn(TEXTURES, event.target.value) ? event.target.value : 'none'; saveState(); applyPreferences(); });
  $('#texture-intensity').addEventListener('input', event => { state.profile.textureIntensity = Math.max(0, Math.min(0.12, Number(event.target.value) / 100)); applyPreferences(); });
  $('#texture-intensity').addEventListener('change', () => saveState());
  $('#background-motion').addEventListener('change', event => {
    state.profile.visualMotion = event.target.value === 'aurora' ? 'aurora' : 'calm';
    saveState(); applyPreferences();
  });
  $('#daily-goal').addEventListener('change', e => { state.dailyGoal = Number(e.target.value); saveState(); updateDashboard(); showToast('Ціль на день оновлено'); });
  $('#save-participant-code').addEventListener('click', async () => {
    const code = $('#participant-code').value.trim();
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(code)) { showToast('Введи код з 4–64 латинських літер, цифр, дефісів або підкреслень.'); return; }
    if (code === state.participantId) { showToast('Цей код уже використовується.'); return; }
    if (state.pilot?.enabled) { showToast('Щоб змінити код пілоту, спершу заверши участь.'); return; }
    if (!await askConfirm('Новий код використовуватиметься лише для майбутніх відповідей. Старі записи залишаться зі старим псевдонімом. Продовжити?', {ok: 'Продовжити'})) return;
    state = withFutureParticipantCode(state, code);
    saveState(); showToast('Код учасника оновлено для історії на цьому пристрої.');
  });
  $('#export-attempts').addEventListener('click', async () => {
    const attempts = attemptStore ? await attemptStore.getAll().catch(() => state.attempts) : state.attempts;
    await saveTextFile(attemptsToCsv(attempts, state.participantId), `vektor-attempts-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8',attemptStore ? `${attempts.length} спроб експортовано локально.` : 'Експортовано останні доступні спроби.');
  });
  $('#export-pilot').addEventListener('click', exportPilotFile);
  $('#start-pilot').addEventListener('click', () => {
    state.pilot.declined = false; saveState(); $('#pilot-consent-error').textContent = ''; $('#pilot-code').value = '';
    $('#pilot-consent').showModal();
  });
  $('#leave-pilot').addEventListener('click', async () => {
    if (!await askConfirm('Завершити участь у пілоті? Локальні спроби залишаться на пристрої; перед виходом можна завантажити файл для керівника.', {ok: 'Завершити участь', danger: true})) return;
    state.pilot.enabled = false; state.pilot.declined = true; state.recommenderVariant = 'bkt_graph'; state.participantId = makeParticipantId(); saveState();
    $('#participant-code').value = state.participantId;
    renderPilotStatus(); updateDashboard(); showToast('Участь у пілоті завершено. Нові відповіді збережуться окремо.');
  });
  $('#pilot-accept').addEventListener('click', async () => {
    const rawCode = $('#pilot-code').value.trim();
    const code = rawCode.toUpperCase();
    const error = $('#pilot-consent-error');
    if (!$('#pilot-consent-check').checked) { error.textContent = 'Потрібно підтвердити ознайомлення та наявність згоди.'; return; }
    if (/^Р\d{2}$/i.test(rawCode)) { error.textContent = 'Використай латинську літеру P, не кириличну «Р». Наприклад: P07.'; return; }
    if (!validPilotCode(code)) { error.textContent = 'Введи виданий керівником код від P01 до P99.'; return; }
    if (!await askConfirm(`Твій код ${code}? Перевір, що це саме код, виданий керівником.`, {ok: 'Так, мій код', cancel: 'Змінити'})) return;
    if (!attemptStore) { error.textContent = 'Для пілоту потрібне повне локальне сховище IndexedDB. На цьому пристрої його немає; користуйся застосунком поза пілотом.'; return; }
    if (pilotCloud.enabled && await pilotCloud.checkCode(code) === false) { error.textContent = `Код ${code} не знайдено серед виданих. Перевір його з керівником.`; return; }
    const now = new Date().toISOString();
    state.pilot = {enabled: true, declined: false, code, startedAt: now, consentedAt: now, lastExportAt: null};
    state.participantId = code; state.recommenderVariant = pilotVariant(code); saveState();
    $('#participant-code').value = code;
    if (pilotCloud.enabled) {
      pilotCloud.enqueue('pilot_sessions', {id: `s-${code}-${Date.parse(now).toString(36)}`, participant_code: code, payload: {variant: state.recommenderVariant, consent_at: now, app_version: APP_VERSION, content_version: content.content_version || 'unknown', bkt_version: bkt.version}});
      void backfillPilotCloud();
    }
    $('#pilot-consent').close(); renderPilotStatus(); updateDashboard(); showToast(pilotCloud.enabled ? 'Пілот увімкнено. Відповіді надсилатимуться в базу дослідження під твоїм кодом.' : 'Пілот увімкнено. Відповіді зберігаються локально.');
  });
  setupSusDialog();
  $('#pilot-decline').addEventListener('click', () => {
    state.pilot.declined = true; saveState(); $('#pilot-consent').close();
    showToast('Пілот не увімкнено. Можеш користуватися застосунком без участі.');
  });
  $('#reset-progress').addEventListener('click', async () => {
    if (!await askConfirm('Очистити локальний прогрес, журнал помилок і попередні сигнали? Налаштування, план і вибрані предмети залишаться.', {ok: 'Очистити', danger: true})) return;
    await ambientSound.stop();
    // Reset learning data while preserving preferences and any legacy local files.
    const keep = {theme: state.theme, themeMode: state.themeMode, accent: state.accent, sound: state.sound, soundStyle: state.soundStyle, soundscape: {...state.soundscape, enabled:false}, profile: state.profile, reduceMotion: state.reduceMotion, dailyGoal: state.dailyGoal, onboardingDone: state.onboardingDone, selectedSubjects: state.selectedSubjects, planner: {...state.planner, focusTopics: []}};
    if (attemptStore) {
      try { await attemptStore.clear(); }
      catch (error) { showToast('Не вдалося повністю очистити історію. Спробуй ще раз.'); return; }
      try { await attemptStore.clearRecommendationEvents?.(); } catch { showToast('Спроби очищено, але журнал показів рекомендацій видалити не вдалося.'); return; }
    }
    recommendationEvents = [];
    stateStore.markHealthy();
    state = {...defaultState(), ...keep};
    $('#participant-code').value = state.participantId;
    saveState(); updateDashboard(); renderTopics(); showToast('Локальний прогрес очищено');
  });
  $('#lesson-prev').addEventListener('click', () => { if (lessonView) goLessonStep(lessonView.step - 1); });
  $('#lesson-next').addEventListener('click', () => { if (lessonView) goLessonStep(lessonView.step + 1); });
  ['#log-subject', '#log-topic', '#log-period', '#log-type'].forEach(id => $(id).addEventListener('change', renderErrorLog));
  $('#clear-log').addEventListener('click', clearErrorLog);
  // Delegated: these buttons are re-rendered often (feedback, topic list, error log).
  document.addEventListener('click', async event => {
    const el = event.target.closest('[data-open-lesson],[data-diagnostic],[data-practice-topic],[data-extra-practice-topic],[data-exam-jump],[data-exam-finish],[data-exam-nav-toggle],[data-exam-review],[data-lesson-step],[data-page-link],[data-open-question],[data-open-card-search],[data-page],[data-hub-action],[data-subject],[data-placement-next],[data-weak-topic],[data-placement-practice],[data-placement-plan],[data-route-topic],[data-zero-start],[data-zero-resume],[data-zero-cancel],[data-official-topic],#restart-placement');
    if (!el) return;
    if (el.hasAttribute('data-exam-jump')) jumpToExamQuestion(Number(el.dataset.examJump));
    else if (el.hasAttribute('data-exam-finish')) requestFinishExam();
    else if (el.hasAttribute('data-exam-nav-toggle')) { examNavOpen = !examNavOpen; el.setAttribute('aria-expanded', String(examNavOpen)); const body = $('#exam-question-grid'); if (body) body.hidden = !examNavOpen; }
    else if (el.dataset.examReview) {
      const record = (state.examHistory || []).find(row => row.id === el.dataset.examReview);
      const subject = record?.examType?.match(/^mock(Math|English|Ukrainian|History)/)?.[1]?.toLowerCase();
      const subjectId = subject === 'math' ? 'math' : subject === 'english' ? 'english' : subject === 'ukrainian' ? 'ukrainian' : subject === 'history' ? 'history' : null;
      if (subjectId) { await ensureSubjectContent(subjectId); await content.ensureGeminiPack2Mocks?.(subjectId); await content.ensureVektor1Mocks?.(subjectId); }
      startExamErrorReview(el.dataset.examReview);
    }
    else if (el.hasAttribute('data-placement-next')) placement.renderQuestion();
    else if (el.dataset.weakTopic) { const topic = topicById(el.dataset.weakTopic); if (topic && await ensureSubjectContent(topic.subjectId, topic.id)) startTopicMini(el.dataset.weakTopic); }
    else if (el.dataset.routeTopic) { const topic = topicById(el.dataset.routeTopic); if (topic) { await ensureSubjectContent(topic.subjectId, topic.id); if (topicById(el.dataset.routeTopic)) await startZeroRoute(el.dataset.routeTopic); } }
    else if (el.dataset.officialTopic) void startOfficialTopicPractice(el.dataset.officialTopic);
    else if (el.dataset.extraPracticeTopic) {
      const topic = topicById(el.dataset.extraPracticeTopic);
      if (topic && await ensureSubjectContent(topic.subjectId, topic.id)) {
        setMode('learn'); startPractice(topic.subjectId, topic.id, 'learn', true); navigate('practice');
      }
    }
    else if (el.hasAttribute('data-zero-start')) await startZeroRoute(el.dataset.zeroStart, 'base');
    else if (el.hasAttribute('data-zero-resume')) await resumeZeroRoute();
    else if (el.hasAttribute('data-zero-cancel')) { state.zeroRoute = null; saveState(); renderLearningRoute(); }
    else if (el.dataset.placementPractice) startTopicMini(el.dataset.placementPractice);
    else if (el.dataset.placementPlan) {
      const id = el.dataset.placementPlan;
      state.planner.focusTopics = [...new Set([...(state.planner.focusTopics || []).filter(x => topicById(x)), id])].slice(-10);
      saveState(); navigate('planner'); showToast('Тему додано до пріоритетів планера.');
    }
    else if (el.id === 'restart-placement') { placement.reset(); placement.start(); }
    else if (el.dataset.openLesson) { const topic = topicById(el.dataset.openLesson); if (topic) { await ensureSubjectContent(topic.subjectId, topic.id); if (topicById(el.dataset.openLesson)?.lesson) openLesson(el.dataset.openLesson); } }
    else if (el.dataset.diagnostic) openDiagnostic(el.dataset.diagnostic);
    else if (el.dataset.lessonStep) goLessonStep(Number(el.dataset.lessonStep));
    else if (el.dataset.pageLink) navigate(el.dataset.pageLink);
    else if (el.dataset.subject) await openSubjectHub(el.dataset.subject);
    else if (el.dataset.hubAction) {
      const subjectId = selectedSubject;
      const action = el.dataset.hubAction;
      if (action === 'topics') { navigate('subjects'); renderTopics(); }
      else if (action === 'course') navigate('course');
      else if (action === 'year') startOfficialYearPractice(subjectId, Number(el.dataset.hubYear));
      else if (action === 'weak') startWeakPractice('', subjectId);
      else if (action === 'errors') {
        // Open at once; the journal itself loads only the banks its mistakes come from.
        navigate('errors');
        $('#log-subject').value = subjectId;
        renderErrorLog();
      }
      else if (action === 'exam') {
        navigate('practice');
        const mode = `officialExam${subjectId[0].toUpperCase()}${subjectId.slice(1)}`;
        $$('[data-mode]').find(button => button.dataset.mode === mode)?.click();
      }
      else if (action === 'cards') {
        if (subjectId === 'english' && !await ensureEnglishVocabularyContent()) return;
        navigate('cards'); cards.selectSubjectDeck(subjectId);
      }
      else if (action === 'summaries') navigate('summaries');
      else if (action === 'progress') { progressSubjectFilter = subjectId; $('#progress-subject').value = subjectId; navigate('insights'); }
    }
    else if (el.dataset.page) {
      if (['cards', 'search'].includes(el.dataset.page) && !await ensureEnglishVocabularyContent()) return;
      // These screens used to wait for all 47 banks (~19 MB, >1 min on a slow phone) before opening.
      // Now the screen opens immediately and fills in as banks arrive (search re-runs itself on load).
      const page = el.dataset.page;
      navigate(page);
      if (page === 'search' || page === 'diagnostics') void ensureAllOfficialContent().then(ok => { if (ok && page === 'diagnostics' && $('#page-diagnostics')?.classList.contains('active')) renderDiagnosticCenter(); });
    }
    else if (el.dataset.openQuestion) {
      if (!await ensureAllOfficialContent()) return;
      const q = questionById(el.dataset.openQuestion); if (!q) return;
      selectedSubject = q.subjectId; setMode('learn');
      if (hasPurpose(q, 'practice')) {
        startPractice(q.subjectId, q.topic);
        // Put the mistake first: it used to open as «Завдання 61» with a ¾-full progress bar.
        const found = questionPool.find(x => x.id === q.id);
        questionPool = [found || {...q, subjectId: q.subjectId}, ...questionPool.filter(x => x.id !== q.id)]; poolIndex = 0;
      } else {
        questionPool = [{...q, subjectId: q.subjectId}];
        poolIndex = 0;
        session = {mode: 'learn', answered: 0, correct: 0, picks: {}, started: Date.now(), finite: true};
      }
      showQuestion(); requestReveal(); navigate('practice');
    }
    else if (el.hasAttribute('data-open-card-search')) {
      if (!await ensureEnglishVocabularyContent()) return;
      const card = allFlashcards().find(item => item.flashId === el.dataset.openCardSearch);
      navigate('cards');
      if (card) cards.setSearchCard(card);
    }
    else if (el.dataset.practiceTopic) { const t = topicById(el.dataset.practiceTopic); if (!t || !await ensureSubjectContent(t.subjectId, t.id)) return; lessonView = null; setMode('learn'); startPractice(t.subjectId, t.id); navigate('practice'); }
    else if (el.dataset.extraPracticeTopic) { const t = topicById(el.dataset.extraPracticeTopic); if (!t || !await ensureSubjectContent(t.subjectId, t.id)) return; lessonView = null; setMode('learn'); startPractice(t.subjectId, t.id, 'learn', true); navigate('practice'); }
  });
  $('#flag-question').addEventListener('click', toggleQuestionReport);
  // The task comes first on the practice page; the mock library sits below it.
  document.addEventListener('click', event => {
    const link = event.target.closest('[data-scroll-to]');
    if (!link) return;
    const target = document.getElementById(link.dataset.scrollTo);
    if (!target) return;
    target.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
    target.setAttribute('tabindex', '-1'); target.focus({preventScroll: true});
  });
  $('#save-question').addEventListener('click', () => {
    if (!currentQuestion) return;
    const saved = state.bookmarks.includes(currentQuestion.id);
    state.bookmarks = saved ? state.bookmarks.filter(id => id !== currentQuestion.id) : [...state.bookmarks, currentQuestion.id].slice(-500);
    saveState();
    const nowSaved = state.bookmarks.includes(currentQuestion.id);
    $('#save-question').classList.toggle('saved', nowSaved);
    $('#save-question').setAttribute('aria-pressed', String(nowSaved));
    $('#save-question').setAttribute('aria-label', nowSaved ? 'Прибрати завдання з обраного' : 'Зберегти завдання до обраного');
    $('#save-question').innerHTML = `${nowSaved ? '★' : '☆'} <span>${nowSaved ? 'Збережено' : 'Зберегти'}</span>`;
    showToast(nowSaved ? 'Завдання збережено в обраному' : 'Завдання прибрано з обраного');
  });
  // Delegated: exam-library cards are re-rendered by the subject filter.
  document.addEventListener('click', async event => {
    const b = event.target.closest?.('[data-mode]');
    if (!b || b.disabled) return;
    const mode = b.dataset.mode;
    const requestToken = ++practiceRequest;
    const stale = () => requestToken !== practiceRequest;
    // Opening a variant can take seconds on a slow phone (bank + mock files): show that the tap registered.
    b.classList.add('is-loading'); b.setAttribute('aria-busy', 'true');
    const unbusy = () => { b.classList.remove('is-loading'); b.removeAttribute('aria-busy'); };
    setTimeout(unbusy, 20000);
    const examSubject = mode.startsWith('officialExam') ? mode.slice('officialExam'.length).toLowerCase() : (mode.startsWith('mockMath') ? 'math' : mode.startsWith('mockEnglish') ? 'english' : mode.startsWith('mockUkrainian') ? 'ukrainian' : mode.startsWith('mockHistory') ? 'history' : null);
    if (pilotRequested && examSubject && !isPilotSubjectInScope(examSubject)) { showToast('У пілоті доступний лише предмет математика.'); return; }
    if (!await ensureSubjectContent(examSubject || selectedSubject) || stale()) return;
    if ((mode.startsWith('mockMath') || mode.startsWith('mockEnglish') || mode.startsWith('mockUkrainian') || mode.startsWith('mockHistory'))) {
      const subject = examSubject || selectedSubject;
      if (content.ensureVektor1Mocks) await content.ensureVektor1Mocks(subject);
      if (content.ensureGeminiPack2Mocks) await content.ensureGeminiPack2Mocks(subject);
      if (stale()) return;
    }
    if (examSubject === 'math' && content.ensureOfficialMathLoaded) {
      try { await content.ensureOfficialMathLoaded(2026); }
      catch (error) { console.error('Не вдалося завантажити банк математики НМТ-2026', error); showToast('Не вдалося завантажити банк математики. Перевір з’єднання й спробуй ще раз.'); return; }
    }
    const officialYear = mode.startsWith('officialMath') ? Number(mode.slice('officialMath'.length)) : null;
    if (officialYear && content.ensureOfficialMathLoaded) {
      try { await content.ensureOfficialMathLoaded(officialYear); }
      catch (error) { console.error('Не вдалося завантажити офіційний математичний банк', error); showToast('Не вдалося завантажити завдання. Перевір з’єднання й спробуй ще раз.'); return; }
    }
    unbusy();
    if (stale()) return;
    setMode(mode);
    if (mode === 'exam') startExam();
    else if (/^mock(Math|English|Ukrainian|History)\d+$/.test(mode) || mode === 'officialMath2026' || mode === 'officialMath2024' || mode === 'officialMath2023' || mode.startsWith('officialExam')) {
      pendingExamType = mode;
      const dialog = $('#exam-mode-dialog');
      // Name the chosen variant: the sheet alone did not say which of 30 cards was pressed.
      const variant = $('#exam-mode-variant');
      if (variant) {
        const title = b.querySelector('.exam-card-title')?.textContent.trim() || '';
        const meta = b.querySelector('.exam-card-meta')?.textContent.trim() || '';
        variant.textContent = [title, meta].filter(Boolean).join(' · ');
        variant.hidden = !title;
      }
      if (dialog?.showModal) dialog.showModal(); else startExam(mode, 'exam');
    }
    else startPractice(selectedSubject, null, mode);
  });
  $('#today-date').innerHTML = `<span aria-hidden="true">◷</span> ${new Date().toLocaleDateString('uk-UA', {weekday: 'short', day: 'numeric', month: 'numeric'})}`;
  renderCards(); renderSummaries(); renderPlanner(); renderSearch();
  if (sessionClock !== null) clearInterval(sessionClock);
  sessionClock = setInterval(() => {
    if (session.finished) { updateExamPill(); return; } // the result screen shows the final time, the clock stops
    const elapsed = Math.floor((Date.now() - session.started) / 1000);
    if ((session.mode === 'topicQuiz' && session.timerSeconds > 0) || (session.mode === 'exam' && !session.assisted && (session.examType.startsWith('officialMath') || session.examType.startsWith('officialExam') || session.examType.startsWith('mockMath') || session.examType.startsWith('mockEnglish') || session.examType.startsWith('mockUkrainian') || session.examType.startsWith('mockHistory') || session.examType.startsWith('generated-')) && !session.finished)) {
      const limit = session.timerSeconds || 60 * 60;
      const remain = Math.max(0, limit - elapsed);
      $('#session-time').textContent = `${String(Math.floor(remain / 60)).padStart(2, '0')}:${String(remain % 60).padStart(2, '0')}`;
      // Time is up: keep the answer the learner had picked but not yet saved.
      if (!remain) { if (session.mode === 'exam') { saveCurrentExamSelection(); finishExam(); } else finishPracticeCollection(); }
    } else $('#session-time').textContent = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
    updateExamPill();
  }, 1000);
  window.addEventListener('pagehide', () => {
    if (sessionClock !== null) clearInterval(sessionClock);
    sessionClock = null;
  }, {once: true});
}

function showLoadError(message) {
  $('#question-prompt').textContent = 'Матеріали не завантажилися.';
  $('#recommendation-list').innerHTML = `<div class="empty-copy">${escapeHTML(message)}</div>`;
  showToast(message);
}

const ONBOARDING_STEPS = [
  {title: 'Навчайся у своєму темпі', copy: 'Уроки, картки й тренування допоможуть підготуватися до НМТ з чотирьох предметів. Можна почати з основ або одразу перейти до знайомої теми.'},
  {title: 'Обери зручний старт', copy: 'Коротка діагностика підкаже, які математичні теми варто повторити. Якщо хочеш самостійно обрати напрям, відкрий список предметів.'},
  {title: 'Твій прогрес залишається в тебе', copy: 'Відповіді та налаштування зберігаються лише в цьому браузері. Частина матеріалів — навчальні чернетки, які ще не перевірив учитель.'},
];
function renderOnboardingStep(step = onboardingStep) {
  onboardingStep = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, step));
  const row = ONBOARDING_STEPS[onboardingStep];
  $('#first-run-step').textContent = `Крок ${onboardingStep + 1} з ${ONBOARDING_STEPS.length}`;
  const brand = $('#first-run-brand'); if (brand) brand.hidden = onboardingStep !== 0;
  $('#first-run-title').textContent = row.title;
  $('#first-run-copy').textContent = row.copy;
  const last = onboardingStep === ONBOARDING_STEPS.length - 1;
  $('#onboarding-preferences').hidden = !last;
  if (last) {
    $('#onboarding-exam-date').value = state.planner.examDate || '';
    $('#onboarding-target-score').value = state.planner.targetScore || '';
    $$('[data-onboarding-subject]').forEach(input => { input.checked = (state.selectedSubjects || []).includes(input.dataset.onboardingSubject); });
  }
  $('#onboarding-next').hidden = last;
  // A way back to re-read the previous step (there was only «Далі» or «Пропустити»).
  if ($('#onboarding-back')) $('#onboarding-back').hidden = onboardingStep === 0;
  $('#onboarding-to-placement').hidden = !last;
  $('#onboarding-to-subjects').hidden = !last;
  showOnboardingError('');
  // Enter continues the tour instead of skipping it: focus the primary action.
  requestAnimationFrame(() => (last ? $('#onboarding-to-placement') : $('#onboarding-next'))?.focus({preventScroll: true}));
}
function showOnboardingError(message, field = null) {
  // Mark and focus the field that needs fixing; the message alone sat below the fold on phones.
  ['#onboarding-exam-date', '#onboarding-target-score'].forEach(id => $(id)?.removeAttribute('aria-invalid'));
  if (field) { field.setAttribute('aria-invalid', 'true'); field.setAttribute('aria-describedby', 'onboarding-error'); }
  let box = $('#onboarding-error');
  if (!box && message) {
    box = document.createElement('p');
    box.id = 'onboarding-error'; box.className = 'form-error'; box.setAttribute('role', 'alert');
    $('#onboarding-preferences')?.append(box);
  }
  if (box) { box.textContent = message; box.hidden = !message; }
  if (message) (field || box)?.focus?.({preventScroll: false});
}
function onboardingProblem() {
  if (!$$('[data-onboarding-subject]:checked').length) return {message: 'Обери хоча б один предмет.', field: $('[data-onboarding-subject]')};
  const date = $('#onboarding-exam-date')?.value || '';
  if (date && date < localDayKey()) return {message: 'Дата НМТ уже минула — вкажи майбутню дату або залиш поле порожнім.', field: $('#onboarding-exam-date')};
  const raw = $('#onboarding-target-score')?.value || '';
  const score = Number(raw);
  if (raw && !(Number.isInteger(score) && score >= 100 && score <= 200)) return {message: 'Ціль — ціле число від 100 до 200.', field: $('#onboarding-target-score')};
  return null;
}
function completeOnboarding(page = 'home', {skip = false} = {}) {
  if (!skip) {
    const problem = onboardingProblem();
    if (problem) { showOnboardingError(problem.message, problem.field); return; }
    state.selectedSubjects = $$('[data-onboarding-subject]:checked').map(input => input.dataset.onboardingSubject);
    const selectedDate = $('#onboarding-exam-date')?.value || '';
    if (selectedDate) state.planner.examDate = selectedDate;
    const raw = $('#onboarding-target-score')?.value || '';
    state.planner.targetScore = raw ? Number(raw) : null;
  }
  state.onboardingDone = true;
  saveState();
  $('#first-run-dialog').close();
  document.body.classList.remove('onboarding-open');
  if (page === 'subjects' && state.selectedSubjects.length === 1) { void openSubjectHub(state.selectedSubjects[0]); return; }
  if (page) navigate(page);
}

async function init() {
  installMathRendering();
  state = loadState();
  try { applyPreferences(); } catch { /* settings controls missing: ignore */ }
  await initializeAttemptStorage();
  try {
    content = await loadApplicationContent({pilot: pilotRequested || state.pilot.enabled});
    attachGeneratedVektor1Cards();
    window.vektorLoadGeminiReference = name => content.ensureGeminiPack2Reference?.(name);
    if (pilotRequested || state.pilot.enabled) document.body.dataset.pilotScope = 'math';
  } catch (error) {
    console.error('Не вдалося завантажити контент', error);
    showLoadError('Не вдалося відкрити матеріали. Перевір інтернет-з’єднання або відкрий застосунок через вебсервер.');
    return;
  }
  try {
    bkt = bktParamsFrom(content);
    const versionLabel = document.getElementById('app-build-version');
    if (versionLabel) versionLabel.textContent = `AXON v1.0 · матеріали ${content.content_version || 'невідомої версії'}`;
  } catch (error) {
    console.error('Некоректні параметри моделі', error);
    showLoadError(`Контент пошкоджений: ${error.message}. Перевір data/seed_content.json (python3 scripts/check_content.py).`);
    return;
  }
  placement = createPlacement();
  setupStateChannel();
  const cycle = findCycle(allTopics());
  if (cycle) console.error('Цикл у графі передумов:', cycle.join(' → '));
  state.mastery = replayAttempts(state.attempts, bkt);
  delete state.migratedFromV1;
  saveState();
  bindEvents();
  // A Back press fires both popstate and hashchange for the same URL: render once.
  let routeHandled = '';
  const onRouteEvent = () => {
    if (routeHandled === location.href) return;
    routeHandled = location.href;
    setTimeout(() => { routeHandled = ''; }, 60);
    applyLocationRoute();
  };
  window.addEventListener('popstate', onRouteEvent);
  window.addEventListener('hashchange', onRouteEvent);
  applyPreferences();
  updateDashboard();
  if (pilotRequested && !state.pilot.enabled && !state.pilot.declined) {
    $('#pilot-consent').showModal();
  }
  renderTopics();
  renderDiagnosticCenter();
  setMode('learn');
  applyLocationRoute();
  document.body.dataset.appReady = 'true';
  // The companion (≈100 KB of sprites) is not needed for the first screen: load it once the app is usable.
  const loadPet = () => import('./assistant/pet.js').catch(error => console.warn('Помічник не завантажився:', error));
  if (globalThis.requestIdleCallback) requestIdleCallback(loadPet, {timeout: 3000}); else setTimeout(loadPet, 1500);
  if (!pilotRequested && !state.pilot.enabled && !state.onboardingDone) {
    renderOnboardingStep(0);
    document.body.classList.add('onboarding-open');
    $('#first-run-dialog').showModal();
  }
  // A waiting worker is applied only after the learner chooses to reload.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(registration => {
    const banner = $('#update-banner');
    const revealUpdate = () => { if (registration.waiting && navigator.serviceWorker.controller && banner) banner.hidden = false; };
    $('#apply-update')?.addEventListener('click', () => {
      if (!registration.waiting) return;
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {once: true});
      registration.waiting.postMessage('SKIP_WAITING');
    });
    $('#dismiss-update')?.addEventListener('click', () => { if (banner) banner.hidden = true; });
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      installing?.addEventListener('statechange', () => { if (installing.state === 'installed') revealUpdate(); });
    });
    revealUpdate();
    // A PWA can stay open for days: look for a new version when it comes back to the foreground (at most hourly).
    let lastUpdateCheck = Date.now();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastUpdateCheck > 60 * 60 * 1000) { lastUpdateCheck = Date.now(); void registration.update().catch(() => {}); } });
  }).catch(error => console.warn('Service worker не зареєстровано', error));
}

init().catch(error => {
  console.error('Не вдалося запустити застосунок', error);
  document.body.dataset.appError = String(error?.message || error || 'unknown');
  showLoadError(`Застосунок не запустився: ${error?.message || 'невідома помилка'}. Перезавантаж сторінку; якщо не допоможе — імпортуй резервну копію в налаштуваннях.`);
});

function applyPilotCloudCopy() {
  if (!pilotCloud.enabled) return;
  const note = $('#pilot-storage-note');
  if (note) note.textContent = 'Відповіді автоматично надсилаються в захищену базу дослідження лише під твоїм кодом; без інтернету вони чекають на пристрої. Переглядає їх тільки керівник роботи.';
  const panel = $('#pilot-panel-note');
  if (panel) panel.textContent = 'Участь добровільна. Відповіді з математики надсилаються в базу дослідження під анонімним кодом.';
}

function setupSusDialog() {
  applyPilotCloudCopy();
  const dialog = $('#pilot-sus'); const list = $('#pilot-sus-items'); const open = $('#pilot-sus-open');
  if (!dialog || !list || !open) return;
  const scale = ['зовсім не згоден(на)', 'не згоден(на)', 'важко сказати', 'згоден(на)', 'цілком згоден(на)'];
  list.innerHTML = SUS_ITEMS.map((text, i) => `<fieldset class="sus-item"><legend>${i + 1}. ${escapeHTML(text)}</legend><div class="sus-scale">${scale.map((label, v) => `<label><input type="radio" name="sus-${i}" value="${v + 1}"><span>${v + 1}</span><small>${label}</small></label>`).join('')}</div></fieldset>`).join('');
  open.addEventListener('click', () => { $('#pilot-sus-error').textContent = ''; dialog.showModal(); });
  list.addEventListener('change', () => { $('#pilot-sus-error').textContent = ''; });
  $('#pilot-sus-cancel').addEventListener('click', () => dialog.close());
  $('#pilot-sus-submit').addEventListener('click', () => {
    const answers = SUS_ITEMS.map((_, i) => Number(dialog.querySelector(`input[name="sus-${i}"]:checked`)?.value || 0));
    const score = susScore(answers);
    if (score === null) { $('#pilot-sus-error').textContent = `Дай відповідь на всі 10 тверджень (бракує: ${answers.filter(a => !a).length}).`; return; }
    const at = new Date().toISOString();
    state.pilot.sus = {answers, score, at}; saveState();
    if (pilotCloud.enabled && state.pilot?.enabled) { pilotCloud.enqueue('pilot_surveys', {id: `sus-${state.pilot.code}-${Date.parse(at).toString(36)}`, participant_code: state.pilot.code, payload: {instrument: 'SUS', answers, score, at}}); schedulePilotFlush(0); }
    dialog.close(); renderPilotStatus(); showToast('Дякуємо! Анкету збережено.');
  });
}
