// Starts the two first-screen data requests while the module graph is still loading.
// content_loader.js picks these promises up instead of fetching the same files again.
(function () {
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
