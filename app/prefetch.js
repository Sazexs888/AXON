// Starts the two first-screen data requests and active UI style CSS before first paint (zero FOUC).
// content_loader.js picks these promises up instead of fetching the same files again.
(function () {
  try {
    var styleMap = {classic: 'classic_fx.css', editorial: 'editorial.css', cushion: 'cushion.css', swiss: 'swiss.css', glass: 'glass.css'};
    // First visit (no saved state): Frosted Glass on the Pop Art palette, matching defaultState() in app_state.js.
    var uiStyle = 'glass';
    try {
      var saved = JSON.parse(localStorage.getItem('vektor-prototype-state-v2') || 'null');
      if (saved && saved.profile) uiStyle = styleMap[saved.profile.uiStyle] ? saved.profile.uiStyle : 'classic';
      // First visit: paint the static welcome card right away (CSS in ui/polish.css) instead of waiting
      // for ~100 modules; app_init turns it into the real modal dialog and drops this class.
      var pilot = /[?&#]pilot=1\b/.test(location.search + location.hash) || (saved && saved.pilot && saved.pilot.enabled);
      if (!pilot && !(saved && saved.onboardingDone)) document.documentElement.classList.add('ax-first-run');
    } catch (e) {}
    if (document.head && !document.getElementById('axon-ui-style-css')) {
      var link = document.createElement('link');
      link.id = 'axon-ui-style-css';
      link.rel = 'stylesheet';
      link.href = 'ui/' + styleMap[uiStyle];
      document.head.appendChild(link);
    }
  } catch (e) {}
  try {
    var urls = ['../data/seed_content.json', '../data/official/math/index.json'];
    var store = {};
    urls.forEach(function (url) {
      store[url] = fetch(url, {cache: 'no-cache'}).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      });
      store[url].catch(function () {}); // a failure is reported by the loader's own retry
    });
    window.__vektorPrefetch = store;
  } catch (error) { /* old browser: the loader fetches normally */ }
})();

// Boot watchdog (task 65, live check 25.11.2026): on a flaky first visit a module of the app graph
// can fail to download (ERR_CONNECTION_RESET). The page then stays a silent static shell. A failed
// <script type="module"> fires `error` on its element, so show a plain notice with a reload button.
// Built with createElement/textContent only; classic script, allowed by the page CSP.
(function () {
  try {
    var shown = false;
    function showBootError() {
      if (shown || !document.body || document.body.dataset.appReady === 'true') return;
      shown = true;
      var box = document.createElement('div');
      box.className = 'boot-error';
      box.setAttribute('role', 'alert');
      var text = document.createElement('p');
      text.textContent = 'Частина застосунку не завантажилась — схоже, інтернет перервався. Перезавантаж сторінку: після першого повного завантаження AXON працює й офлайн.';
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'primary-button';
      button.textContent = 'Перезавантажити';
      button.addEventListener('click', function () { location.reload(); });
      box.appendChild(text); box.appendChild(button);
      document.body.appendChild(box);
      button.focus();
    }
    window.addEventListener('error', function (event) {
      var target = event && event.target;
      if (target && target.tagName === 'SCRIPT') {
        if (document.body) showBootError(); else document.addEventListener('DOMContentLoaded', showBootError);
      }
    }, true);
    window.__vektorBootError = showBootError;
  } catch (error) { /* never block the app because of the watchdog */ }
})();
