// Extracted from app.js (task 66, stage 3). Shared app state and helpers come through `ctx`
// (live getters/setters defined in app.js), so behaviour is unchanged.
import {installMathRendering} from './math_render.js';
import {loadApplicationContent} from './content_loader.js';
import {bktParamsFrom, findCycle, replayAttempts} from './model.js';
import {$} from './dom.js';

export function createInit(ctx) {
  // ---------- wiring ----------
  // Event wiring, split into five parts by screen area (task 66, stage 3); registration order is unchanged.
  function bindEvents() { ctx.bindEventsA(); ctx.bindEventsB(); ctx.bindEventsC(); ctx.bindEventsD(); ctx.bindEventsE(); }


  // First visit: show the welcome dialog before the ~0.8 MB content bundle arrives. On slow phones it
  // used to open seconds later and became the page's Largest Contentful Paint. Its steps need no content.
  function openFirstRunEarly() {
    try {
      if (ctx.pilotRequested || ctx.state.pilot.enabled || ctx.state.onboardingDone) return;
      const dialog = $('#first-run-dialog');
      if (!dialog || dialog.open) return;
      ctx.renderOnboardingStep(0);
      document.body.classList.add('onboarding-open');
      dialog.showModal();
      // Its buttons get their handlers only after the content loads (bindEvents). Clicks made before that
      // are queued and replayed in order, so «Пропустити» or «Далі» on a slow phone is never lost.
      const queued = [];
      const hold = event => {
        const button = event.target.closest?.('button');
        if (!button?.id || document.body.dataset.appReady) return;
        event.preventDefault(); event.stopImmediatePropagation();
        queued.push(button.id);
      };
      const holdCancel = event => { if (!document.body.dataset.appReady) { event.preventDefault(); queued.push('onboarding-skip'); } };
      dialog.addEventListener('click', hold, true);
      dialog.addEventListener('cancel', holdCancel);
      replayEarlyFirstRun = () => {
        dialog.removeEventListener('click', hold, true);
        dialog.removeEventListener('cancel', holdCancel);
        for (const id of queued.splice(0)) document.getElementById(id)?.click();
      };
    } catch { /* falls back to opening after boot */ }
  }
  let replayEarlyFirstRun = () => {};

  async function init() {
    installMathRendering();
    ctx.state = ctx.loadState();
    try { ctx.applyPreferences(); } catch { /* settings controls missing: ignore */ }
    await ctx.initializeAttemptStorage();
    openFirstRunEarly();
    document.documentElement.classList.remove('ax-first-run'); // static pre-paint of the dialog (prefetch.js) is no longer needed
    try {
      ctx.content = await loadApplicationContent({pilot: ctx.pilotRequested || ctx.state.pilot.enabled});
      ctx.attachGeneratedVektor1Cards();
      window.vektorLoadGeminiReference = name => ctx.content.ensureGeminiPack2Reference?.(name);
      if (ctx.pilotRequested || ctx.state.pilot.enabled) document.body.dataset.pilotScope = 'math';
    } catch (error) {
      console.error('Не вдалося завантажити контент', error);
      ctx.showLoadError('Не вдалося відкрити матеріали. Перевір інтернет-з’єднання або відкрий застосунок через вебсервер.');
      return;
    }
    try {
      ctx.bkt = bktParamsFrom(ctx.content);
      const versionLabel = document.getElementById('app-build-version');
      if (versionLabel) versionLabel.textContent = `AXON v1.0 · матеріали ${ctx.content.content_version || 'невідомої версії'}`;
    } catch (error) {
      console.error('Некоректні параметри моделі', error);
      ctx.showLoadError(`Контент пошкоджений: ${error.message}. Перевір data/seed_content.json (python3 scripts/check_content.py).`);
      return;
    }
    ctx.placement = ctx.createPlacement();
    ctx.setupStateChannel();
    const cycle = findCycle(ctx.allTopics());
    if (cycle) console.error('Цикл у графі передумов:', cycle.join(' → '));
    ctx.state.mastery = replayAttempts(ctx.state.attempts, ctx.bkt);
    delete ctx.state.migratedFromV1;
    ctx.saveState();
    bindEvents();
    // A Back press fires both popstate and hashchange for the same URL: render once.
    let routeHandled = '';
    const onRouteEvent = () => {
      if (routeHandled === location.href) return;
      routeHandled = location.href;
      setTimeout(() => { routeHandled = ''; }, 60);
      ctx.applyLocationRoute();
    };
    window.addEventListener('popstate', onRouteEvent);
    window.addEventListener('hashchange', onRouteEvent);
    ctx.applyPreferences();
    ctx.updateDashboard();
    if (ctx.pilotRequested && !ctx.state.pilot.enabled && !ctx.state.pilot.declined) {
      $('#pilot-consent').showModal();
    }
    ctx.renderTopics();
    ctx.renderDiagnosticCenter();
    ctx.setMode('learn');
    ctx.applyLocationRoute();
    document.body.dataset.appReady = 'true';
    // Defer companion (~100 KB) and background SW warming until after load + first interaction (or idle),
    // so initial LCP / TTI on mobile is never blocked by sprite compilation or ~250 offline fetches.
    const afterLoad = fn => {
      if (document.readyState === 'complete') fn();
      else window.addEventListener('load', fn, {once: true});
    };
    const afterFirstInteractionOrIdle = (fn, idleMs) => {
      let done = false;
      const run = () => {
        if (done) return;
        done = true;
        cleanup();
        fn();
      };
      const cleanup = () => {
        clearTimeout(timer);
        window.removeEventListener('pointerdown', run, true);
        window.removeEventListener('keydown', run, true);
        window.removeEventListener('scroll', run, true);
      };
      const timer = setTimeout(run, idleMs);
      window.addEventListener('pointerdown', run, {once: true, passive: true, capture: true});
      window.addEventListener('keydown', run, {once: true, passive: true, capture: true});
      window.addEventListener('scroll', run, {once: true, passive: true, capture: true});
    };
    const loadPet = () => import('./assistant/pet.js').catch(error => console.warn('Помічник не завантажився:', error));
    afterLoad(() => afterFirstInteractionOrIdle(() => {
      if (globalThis.requestIdleCallback) requestIdleCallback(loadPet, {timeout: 3000});
      else setTimeout(loadPet, 50);
    }, 8000));
    if (!ctx.pilotRequested && !ctx.state.pilot.enabled && !ctx.state.onboardingDone) {
      ctx.renderOnboardingStep(0);
      document.body.classList.add('onboarding-open');
      const firstRun = $('#first-run-dialog');
      if (!firstRun.open) firstRun.showModal(); // usually already opened before the content load (see openFirstRunEarly)
    }
    replayEarlyFirstRun();
    // A waiting worker is applied only after the learner chooses to reload.
    if ('serviceWorker' in navigator) afterLoad(() => navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(registration => {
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
      // After initial precache (< 5 MB), quietly warm course lessons and language mocks in the background
      // so opening a history lesson or English mock offline after first visit still works.
      const warmExtraOffline = async () => {
        const sw = navigator.serviceWorker.controller;
        if (!sw || navigator.onLine === false) return;
        const urls = [];
        for (const subj of ['english', 'ukrainian', 'history']) {
          const idxUrl = `../data/official/${subj}/index.json`;
          urls.push(idxUrl);
          try {
            const idx = await fetch(idxUrl).then(r => r.ok ? r.json() : null);
            for (const b of idx?.banks || []) if (b?.file) urls.push(`../data/official/${subj}/${b.file}`);
          } catch {}
        }
        urls.push('../data/generated/gemini/manifest.json', '../data/generated/vektor1/manifest.json');
        try {
          const g = await fetch('../data/generated/gemini/manifest.json').then(r => r.ok ? r.json() : null);
          for (const entry of Object.values(g?.subjects || {})) {
            if (typeof entry === 'string') urls.push(`../data/generated/gemini/${entry}`);
            else {
              if (entry?.index) urls.push(`../data/generated/gemini/${entry.index}`);
              if (entry?.file) urls.push(`../data/generated/gemini/${entry.file}`);
            }
          }
          if (g?.lessons) urls.push(`../data/generated/gemini/${g.lessons}`);
          for (const m of Object.values(g?.mocks || {})) if (typeof m === 'string') urls.push(`../data/generated/gemini/${m}`);
        } catch {}
        try {
          const v = await fetch('../data/generated/vektor1/manifest.json').then(r => r.ok ? r.json() : null);
          for (const f of Object.values(v?.subjects || {})) if (typeof f === 'string') urls.push(`../data/generated/vektor1/${f}`);
          for (const m of Object.values(v?.mocks || {})) if (typeof m === 'string') urls.push(`../data/generated/vektor1/${m}`);
          for (const l of Object.values(v?.lessons || {})) if (typeof l === 'string') urls.push(`../data/generated/vektor1/${l}`);
        } catch {}
        try {
          const courseIdx = await fetch('../data/course/index.json').then(r => r.ok ? r.json() : null);
          for (const [subj, ids] of Object.entries(courseIdx || {})) {
            if (Array.isArray(ids)) for (const id of ids) urls.push(`../data/course/${subj}/${id}.json`);
          }
        } catch {}
        for (let i = 0; i < urls.length; i += 25) {
          sw.postMessage({type: 'PRECACHE_ASSETS', assets: urls.slice(i, i + 25)});
          await new Promise(resolve => setTimeout(resolve, 150));
        }
      };
      const scheduleWarm = () => afterLoad(() => afterFirstInteractionOrIdle(() => {
        if (globalThis.requestIdleCallback) requestIdleCallback(() => void warmExtraOffline(), {timeout: 4000});
        else setTimeout(() => void warmExtraOffline(), 200);
      }, 20000));
      if (navigator.serviceWorker.controller) scheduleWarm();
      else navigator.serviceWorker.addEventListener('controllerchange', scheduleWarm, {once: true});
    }).catch(error => console.warn('Service worker не зареєстровано', error)));
  }

  return {bindEvents, init};
}
