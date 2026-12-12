/* © 2026 Козачук Максим. AXON — усі права захищені. Офіційний сайт: https://axonnmt.com
 * Захист від клонів: на чужому домені показуємо банер «неофіційна копія» з посиланням на оригінал.
 * Хмарні функції на чужих доменах вимикає pilot_config.js (той самий список доменів). */
(function () {
  'use strict';
  var OFFICIAL_HOSTS = /^(axonnmt\.com|www\.axonnmt\.com|([a-z0-9-]+\.)?axonnmt\.pages\.dev|([a-z0-9-]+\.)?axon-nmt\.pages\.dev|sazexs888\.github\.io|localhost|127\.0\.0\.1|\[::1\])$/i;
  var host = (location && location.hostname) || '';
  var official = host === '' || OFFICIAL_HOSTS.test(host);
  window.AXON_OFFICIAL_ORIGIN = official;
  if (official) return;
  function show() {
    if (document.getElementById('axon-unofficial-banner')) return;
    var bar = document.createElement('div');
    bar.id = 'axon-unofficial-banner';
    bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:2147483647;background:#ff8da0;color:#1b1020;' +
      'font:600 15px/1.45 system-ui,sans-serif;padding:10px 16px;text-align:center;box-shadow:0 2px 12px rgba(0,0,0,.35)';
    bar.appendChild(document.createTextNode('Це неофіційна копія AXON. Оригінал і твій прогрес у безпеці — лише на '));
    var a = document.createElement('a');
    a.href = 'https://axonnmt.com/';
    a.rel = 'noopener';
    a.textContent = 'axonnmt.com';
    a.style.cssText = 'color:#1b1020;text-decoration:underline';
    bar.appendChild(a);
    bar.appendChild(document.createTextNode('. Не вводь тут пошту, пароль чи фразу для входу.'));
    document.body.insertBefore(bar, document.body.firstChild);
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show, {once: true});
}());
