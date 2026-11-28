// Extracted from app.js (task 66, stage 3). Shared app state and helpers come through `ctx`
// (live getters/setters defined in app.js), so behaviour is unchanged.
import {$, $$, escapeHTML, showToast} from './dom.js';
import {isPilotSubjectInScope} from './pilot.js';
import {renderProfile} from './appearance.js';
import {makeBackup, parseBackupText, makeParticipantId, replayAttempts} from './model.js';
import {STORE_KEY, defaultState} from './app_state.js';
import {isPracticeHotkeyTargetInteractive, practiceHotkey} from './keyboard.js';

export function createStudyEvents(ctx) {
  function bindEventsA() {
    ctx.renderExamLibrary();
    $('#exam-library-subject')?.addEventListener('change', event => ctx.renderExamLibrary(event.target.value));
    const pilotActive = ctx.pilotRequested || ctx.state.pilot.enabled;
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
      if (event.pointerType !== 'touch' || event.button > 0 || ctx.motionIsReduced()) return;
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
    $('#quiz-subject').innerHTML = ctx.content.subjects.map(s => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.title)}</option>`).join('');
    $('#participant-code').value = ctx.state.participantId;
    $('#search-subject').innerHTML = `<option value="all">Усі предмети</option>` + ctx.content.subjects.map(subject => `<option value="${escapeHTML(subject.id)}">${escapeHTML(subject.title)}</option>`).join('');
    ctx.renderPilotStatus();
    const refreshQuizTopics = () => {
      const subject = ctx.getSubject($('#quiz-subject').value);
      $('#quiz-topic').innerHTML = (subject?.topics || []).map(t => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.title)}</option>`).join('');
      [...$('#quiz-topic').options].forEach((o, i) => { o.selected = i === 0; });
    };
    refreshQuizTopics();
    $('#quiz-subject').addEventListener('change', refreshQuizTopics);
    $('#start-topic-quiz').addEventListener('click', ctx.startTopicTest);
    $('#start-placement').addEventListener('click', () => ctx.placement.start());
    $('#card-deck').addEventListener('change', () => { ctx.cards.clearActiveCard(); ctx.renderCards(); });
    $('#card-new-limit').addEventListener('change', e => { const value = Number(e.target.value); ctx.state.cardNewLimit = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 10; ctx.saveState(); ctx.renderCards(); });
    $('#reveal-card').addEventListener('click', ctx.revealScheduledCard);
    $$('[data-card-rating]').forEach(button => button.addEventListener('click', () => ctx.rateScheduledCard(button.dataset.cardRating)));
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
      if (Math.abs(dx) >= 105 && !$('#card-back').hidden) ctx.rateScheduledCard(dx > 0 ? 'known' : 'unknown');
    };
    studyCard.addEventListener('pointerup', finishCardSwipe);
    studyCard.addEventListener('pointercancel', () => { cardSwipe = null; studyCard.style.removeProperty('--swipe-x'); studyCard.style.removeProperty('--swipe-tilt'); });
    $('#speak-card').addEventListener('click', ctx.speakScheduledEnglishCard);
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', () => {
      const button = $('#speak-card');
      const available = speechSynthesis.getVoices().some(voice => /^en([_-]|$)/i.test(voice.lang || ''));
      button.hidden = !ctx.cards.getActiveCard()?.reverse || $('#card-back').hidden || !available;
    });
    $('#game-pairs').addEventListener('click', ctx.startPairGame);
    $('#game-lightning').addEventListener('click', ctx.startLightningGame);
    $('#game-type').addEventListener('click', ctx.startTypedGame);
    $('#game-cloze').addEventListener('click', ctx.startClozeGame);
    $('#start-daily-challenge').addEventListener('click', async () => {
      if (await ctx.ensureEnglishVocabularyContent()) ctx.startDailyChallenge();
    });
    $('#summary-filter').addEventListener('input', e => ctx.renderSummaries(e.target.value));
    $('#print-summaries').addEventListener('click', () => { if (ctx.inEmbeddedFrame) { showToast('У вбудованому вікні друк заблоковано браузером. Відкрий AXON у звичайній вкладці й натисни ще раз.'); return; } window.print(); });
    $('#global-search').addEventListener('input', async e => {
      const query = e.target.value;
      if (query.trim() && !await ctx.ensureGeneratedMathContent()) return;
      ctx.renderSearch(query);
    });
    $('#search-subject').addEventListener('change', async () => {
      const subjectId = $('#search-subject').value;
      const ready = subjectId === 'all' ? await ctx.ensureAllOfficialContent() : await ctx.ensureSubjectContent(subjectId);
      if (ready) ctx.renderSearch();
    });
  }

  function bindEventsB() {
    $('#exam-date').addEventListener('change', e => {
      const value = e.target.value;
      if (value) {
        const chosen = new Date(`${value}T00:00:00`); const today = new Date(); today.setHours(0, 0, 0, 0);
        const limit = new Date(today); limit.setFullYear(limit.getFullYear() + 2);
        if (!Number.isFinite(chosen.getTime()) || chosen < today || chosen > limit) {
          e.target.value = ctx.state.planner.examDate || '';
          showToast('Обери дату від сьогодні до двох років наперед.'); ctx.renderPlanner(); return;
        }
      }
      ctx.state.planner.examDate = value; ctx.saveState(); ctx.renderPlanner(); renderProfile(ctx.state);
    });
    $('#target-score').addEventListener('change', e => {
      const value = Number(e.target.value);
      if (e.target.value && (!Number.isInteger(value) || value < 100 || value > 200)) {
        e.target.value = ctx.state.planner.targetScore || '';
        showToast('Ціль має бути цілим числом від 100 до 200.');
        return;
      }
      ctx.state.planner.targetScore = e.target.value ? value : null;
      ctx.saveState(); ctx.renderPlanner(); renderProfile(ctx.state);
    });
    $('#plan-minutes').addEventListener('change', e => { ctx.state.planner.minutesPerDay = Math.max(5, Math.min(180, Number(e.target.value) || 20)); ctx.saveState(); ctx.renderPlanner(); renderProfile(ctx.state); });
    $('#export-backup').addEventListener('click', async () => {
      const attempts = ctx.attemptStore ? await ctx.attemptStore.getAll().catch(() => ctx.state.attempts) : ctx.state.attempts;
      const events = ctx.attemptStore?.getRecommendationEvents ? await ctx.attemptStore.getRecommendationEvents().catch(() => ctx.recommendationEvents) : ctx.recommendationEvents;
      const participantId = ctx.state.pilot?.enabled ? ctx.state.pilot.code : ctx.state.participantId;
      const ownEvents = events.filter(event => event.participantId === participantId);
      await ctx.saveTextFile(JSON.stringify(makeBackup({...ctx.state, attempts, recommendationEvents: ownEvents}), null, 2), `vektor-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json',ctx.attemptStore ? 'Повну резервну копію завантажено.' : 'Резервну копію доступних спроб завантажено. Сховище обмежене.');
    });
    $('#storage-recovery-dismiss')?.addEventListener('click', () => { ctx.stateStore.markHealthy(); ctx.saveState(); $('#storage-recovery-alert').hidden = true; });
    $('#import-backup').addEventListener('change', async e => {
      const file = e.target.files?.[0]; if (!file) return;
      let previousAttempts = null, previousEvents = null, previousState = ctx.state;
      const previousRawState = ctx.storageGet(STORE_KEY);
      try {
        const result = parseBackupText(await file.text());
        if (!result.ok) throw new Error(result.reason);
        if (!await ctx.askConfirm('Замінити поточний локальний прогрес даними з резервної копії?', {ok: 'Замінити', danger: true})) return;
        const restored = ctx.repairState({...defaultState(), ...result.state});
        restored.planner.focusTopics = restored.planner.focusTopics.filter(id => ctx.topicById(id));
        const wasPilotBackup = Boolean(restored.pilot.enabled);
        if (wasPilotBackup) {
          restored.pilot = {...defaultState().pilot};
          restored.participantId = makeParticipantId();
          restored.recommenderVariant = 'bkt_graph';
        }
        const importedAttempts = restored.attempts.map(a => ({...a, participantId: a.participantId || restored.participantId}));
        previousAttempts = ctx.attemptStore ? await ctx.attemptStore.getAll().catch(() => []) : [...ctx.state.attempts];
        previousEvents = ctx.attemptStore?.getRecommendationEvents ? await ctx.attemptStore.getRecommendationEvents().catch(() => [...ctx.recommendationEvents]) : [...ctx.recommendationEvents];
        if (ctx.attemptStore) await ctx.attemptStore.replaceAll(importedAttempts);
        else restored.attempts = importedAttempts.slice(0, 200);
        const importedEvents = Array.isArray(result.state.recommendationEvents) ? result.state.recommendationEvents.filter(row => row && typeof row === 'object') : [];
        if (ctx.attemptStore?.clearRecommendationEvents) {
          await ctx.attemptStore.clearRecommendationEvents();
          for (const event of importedEvents) await ctx.attemptStore.putRecommendationEvent(event);
        }
        ctx.recommendationEvents = importedEvents;
        ctx.stateStore.markHealthy();
        restored.mastery = replayAttempts(restored.attempts, ctx.bkt);
        ctx.state = restored;
        if (!ctx.saveState()) throw new Error('Не вдалося атомарно записати резервну копію.');
        ctx.renderAttemptStorageStatus(); ctx.renderPilotStatus(); ctx.updateDashboard(); ctx.renderTopics(); ctx.renderCards(); ctx.renderErrorLog(); ctx.renderDiagnosticCenter(); showToast(wasPilotBackup ? 'Копію відновлено. Пілот вимкнено; для участі потрібна нова згода.' : 'Прогрес відновлено.');
      } catch (error) {
        // Restore IndexedDB if localStorage failed after it was replaced.
        try {
          if (previousAttempts && ctx.attemptStore) await ctx.attemptStore.replaceAll(previousAttempts);
          if (previousEvents && ctx.attemptStore?.clearRecommendationEvents) {
            await ctx.attemptStore.clearRecommendationEvents();
            for (const event of previousEvents) await ctx.attemptStore.putRecommendationEvent(event);
          }
        } catch (rollbackError) { console.error('Не вдалося відкотити імпорт резервної копії', rollbackError); }
        ctx.state = previousState;
        ctx.recommendationEvents = previousEvents || ctx.recommendationEvents;
        try {
          if (previousRawState == null) localStorage.removeItem(STORE_KEY);
          else localStorage.setItem(STORE_KEY, previousRawState);
          ctx.stateStore.markHealthy();
        } catch (restoreError) { console.error('Не вдалося відновити локальний стан після імпорту', restoreError); }
        showToast(error.message || 'Не вдалося прочитати цей файл.');
      }
      finally { e.target.value = ''; }
    });
    $('#open-more-menu').addEventListener('click', () => $('#more-menu').showModal());
    $$('[data-open-more]').forEach(button => button.addEventListener('click', () => $('#more-menu').showModal()));
    $('#close-more-menu').addEventListener('click', () => $('#more-menu').close());
    $('#onboarding-next').addEventListener('click', () => ctx.renderOnboardingStep(ctx.onboardingStep + 1));
    $('#onboarding-back')?.addEventListener('click', () => ctx.renderOnboardingStep(ctx.onboardingStep - 1));
    $('#onboarding-skip').addEventListener('click', () => ctx.completeOnboarding('home', {skip: true}));
    $('#onboarding-to-placement').addEventListener('click', () => ctx.completeOnboarding('placement'));
    $('#onboarding-to-subjects').addEventListener('click', () => ctx.completeOnboarding('subjects'));
    $('#first-run-dialog').addEventListener('close', () => document.body.classList.remove('onboarding-open'));
    // Esc means «not now»: treat it like «Пропустити» so the dialog does not return on every visit.
    $('#first-run-dialog').addEventListener('cancel', event => { event.preventDefault(); if (!ctx.state.onboardingDone) ctx.completeOnboarding('home', {skip: true}); });
    $('#start-weak-practice')?.addEventListener('click', () => ctx.startWeakPractice());
    $('#more-menu').addEventListener('click', event => { if (event.target === $('#more-menu')) $('#more-menu').close(); });
    $('#subject-select').addEventListener('change', e => { ctx.selectedSubject = e.target.value; ctx.renderTopics(); });
    $('#progress-subject').addEventListener('change', e => { ctx.progressSubjectFilter = e.target.value; ctx.renderMastery(); });
    $('#km-subject')?.addEventListener('change', e => { ctx.knowledgeMapSubject = e.target.value; ctx.knowledgeMap.render(); });
    $('#submit-answer').addEventListener('click', ctx.revealAnswer);
    $('#next-question').addEventListener('click', ctx.nextQuestion);
    $('#hint-button').addEventListener('click', ctx.showHint);
    $('#mobile-menu').addEventListener('click', () => {
      const open = $('#sidebar').classList.toggle('open');
      ctx.syncSidebar();
      if (open) $('#sidebar .nav-item.active, #sidebar .nav-item')?.focus();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && $('#sidebar').classList.contains('open')) { $('#sidebar').classList.remove('open'); ctx.syncSidebar(); $('#mobile-menu').focus(); }
      if ($('#page-cards').classList.contains('active') && ctx.cards.getActiveCard() && !isPracticeHotkeyTargetInteractive(event.target)) {
        if (event.code === 'Space') { event.preventDefault(); ctx.flipScheduledCard(); return; }
        const rating = {'1': 'unknown', '2': 'hard', '3': 'known'}[event.key];
        if (rating && !$('#card-back').hidden) { ctx.rateScheduledCard(rating); return; }
      }
      if (!$('#page-practice').classList.contains('active')) return;
      if (event.key === 'Enter' && !isPracticeHotkeyTargetInteractive(event.target)) {
        if (!$('#submit-answer').hidden && !$('#submit-answer').disabled) ctx.revealAnswer();
        else if (!$('#next-question').hidden && !$('#next-question').disabled) ctx.nextQuestion();
        return;
      }
      if (isPracticeHotkeyTargetInteractive(event.target)) return;
      const hotkey = practiceHotkey(event);
      if (typeof hotkey === 'number' && !$('#submit-answer').hidden) $$('[data-answer]')[hotkey - 1]?.click();
      if (hotkey === 'hint' && !$('#hint-button').hidden && !$('#hint-button').disabled) ctx.showHint();
      if (hotkey === 'bookmark' && ctx.currentQuestion && !$('#save-question').hidden) $('#save-question').click();
    });
    ctx.NARROW.addEventListener?.('change', ctx.syncSidebar);
    ctx.syncSidebar();
    ctx.scheduleTimedThemeRefresh();
  }

  return {bindEventsA, bindEventsB};
}
