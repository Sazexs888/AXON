// Motion FX layer (owned by Claude). Purely decorative: watches the DOM that
// app.js already renders and adds count-up numbers (with the result ring filling
// in step), progress bars that grow on screen entry, a streak chip and small
// celebration bursts. It never changes state, scores or answers, uses only
// transform/opacity animations and switches itself off for reduced motion.
const FX_FLAG = '__axonMotionFx';

const reduced = () =>
  document.documentElement.dataset.reduceMotion === 'true' ||
  document.body.classList.contains('reduce-motion') ||
  matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Count-up numbers ---------- */
const COUNT_SELECTOR = '.result-ring > b, .summary-card > b';
const lastShown = new Map(); // label -> last value, so re-renders don't replay
const NUMBER = /^(\d{1,5})(%?)$/;

function labelOf(el) {
  const card = el.closest('.summary-card, .result-ring-row');
  return card ? (card.querySelector('span')?.textContent || card.textContent).trim().slice(0, 60) : '';
}

function countUp(el) {
  const match = NUMBER.exec(el.textContent.trim());
  if (!match) return;
  const target = Number(match[1]);
  const suffix = match[2];
  // Hidden screens re-render in the background; count only what the learner can see,
  // and catch up when the screen is entered (see the hashchange rescan below).
  if (!el.offsetParent) return;
  const key = labelOf(el);
  const from = lastShown.has(key) ? lastShown.get(key) : 0;
  lastShown.set(key, target);
  if (reduced() || from === target || target === 0) return;
  const duration = Math.min(900, 380 + Math.abs(target - from) * 8);
  const start = performance.now();
  const ring = suffix === '%' ? el.closest('.result-ring') : null; // fill the ring together with the number
  el.classList.add('fx-counting');
  const tick = now => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const value = from + (target - from) * eased;
    el.textContent = `${Math.round(value)}${suffix}`;
    ring?.style.setProperty('--result-pct', `${value.toFixed(1)}%`);
    if (t < 1 && el.isConnected) requestAnimationFrame(tick);
    else {
      el.textContent = `${target}${suffix}`;
      ring?.style.setProperty('--result-pct', `${target}%`);
      el.classList.remove('fx-counting');
    }
  };
  el.textContent = `${from}${suffix}`;
  ring?.style.setProperty('--result-pct', `${from}%`);
  requestAnimationFrame(tick);
}

/* ---------- Progress bars grow in ---------- */
const BAR_SELECTOR = '.progress-track > i, .goal-track > i';
let grownOnScreen = new WeakSet();
let barsThisScreen = 0;
let screenEnteredAt = performance.now(); // bars grow only while a screen is being entered, not on every re-render

function growBar(bar) {
  if (reduced() || grownOnScreen.has(bar) || barsThisScreen > 40 || !bar.animate) return;
  if (performance.now() - screenEnteredAt > 1500) return;
  grownOnScreen.add(bar);
  barsThisScreen += 1;
  const final = getComputedStyle(bar).transform;
  if (!final || final === 'none') return;
  bar.animate([{transform: 'scaleX(0)'}, {transform: final}],
    {duration: 650, delay: Math.min(barsThisScreen, 8) * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards'});
}

/* ---------- Bursts ---------- */
const COLORS = ['#8b74f2', '#b5a6ff', '#4fd1a5', '#ffd166', '#ff8fab'];

function burst(anchor, {count = 14, spread = 70, size = 7} = {}) {
  if (reduced() || !anchor?.isConnected) return;
  const rect = anchor.getBoundingClientRect();
  if (!rect.width) return;
  const layer = document.createElement('div');
  layer.className = 'fx-burst';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = `${rect.left + rect.width / 2}px`;
  layer.style.top = `${rect.top + rect.height / 2}px`;
  for (let i = 0; i < count; i += 1) {
    const p = document.createElement('i');
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = spread * (0.6 + Math.random() * 0.6);
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    p.style.setProperty('--rot', `${Math.round(Math.random() * 360)}deg`);
    p.style.width = p.style.height = `${size * (0.6 + Math.random() * 0.8)}px`;
    p.style.background = COLORS[i % COLORS.length];
    p.style.animationDelay = `${Math.random() * 60}ms`;
    layer.append(p);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1100);
}

function celebrateResult(ring) {
  const pct = parseFloat(ring.style.getPropertyValue('--result-pct'));
  if (pct >= 80) setTimeout(() => burst(ring, {count: 22, spread: 110, size: 8}), 260);
}

/* ---------- Correct-answer streak ---------- */
let streak = 0;
let chipTimer = 0;
const MILESTONES = new Set([3, 5, 10, 15, 20, 30]);

function showChip(text) {
  let chip = document.querySelector('.fx-streak');
  if (!chip) {
    chip = document.createElement('div');
    chip.className = 'fx-streak';
    chip.setAttribute('aria-hidden', 'true'); // decorative; feedback text already announces the result
    document.body.append(chip);
  }
  chip.textContent = text;
  chip.classList.remove('is-on');
  void chip.offsetWidth; // restart animation
  chip.classList.add('is-on');
  clearTimeout(chipTimer);
  chipTimer = setTimeout(() => chip.classList.remove('is-on'), 1800);
}

function showStreak(panel, n) {
  showChip(`🔥 ${n} поспіль`);
  burst(panel.querySelector('.answer-option.correct, .answer-option[aria-pressed="true"], .answer-option') || panel, {count: 10, spread: 50, size: 6});
}

function onPanelClass(panel, oldClass) {
  const had = c => (oldClass || '').split(/\s+/).includes(c);
  if (panel.classList.contains('answer-correct-motion') && !had('answer-correct-motion')) {
    streak += 1;
    if (MILESTONES.has(streak)) showStreak(panel, streak);
  } else if (panel.classList.contains('answer-wrong-motion') && !had('answer-wrong-motion')) {
    streak = 0;
  }
}

/* ---------- Daily goal reached ---------- */
// Celebrate only a transition witnessed in this page session (not every app start).
let lastGoal = null;

function checkGoal(track) {
  const now = Number(track.getAttribute('aria-valuenow'));
  const max = Number(track.getAttribute('aria-valuemax'));
  if (!Number.isFinite(now) || !Number.isFinite(max) || max <= 0) return;
  if (lastGoal !== null && lastGoal < max && now >= max) {
    showChip('🎯 Ціль на сьогодні виконано');
    burst(track, {count: 16, spread: 80, size: 7});
  }
  lastGoal = now;
}

/* ---------- Observer ---------- */
function scan(root) {
  if (!(root instanceof Element)) return;
  const nodes = root.matches?.(COUNT_SELECTOR) ? [root] : [...root.querySelectorAll(COUNT_SELECTOR)];
  nodes.forEach(countUp);
  const bars = root.matches?.(BAR_SELECTOR) ? [root] : [...root.querySelectorAll(BAR_SELECTOR)];
  if (bars.length && bars.length <= 40) bars.forEach(growBar);
  const goal = root.matches?.('.goal-track') ? root : root.querySelector?.('.goal-track');
  if (goal) checkGoal(goal);
  const rings = root.matches?.('.result-ring') ? [root] : [...root.querySelectorAll('.result-ring')];
  rings.forEach(celebrateResult);
}

/* ---------- Tap ripple ----------
   A soft accent-coloured wave from the tap point on every interactive control, in every
   theme and UI style. It is drawn in a fixed, pointer-transparent overlay clipped to the
   control's rounded box, so the control's own DOM, focus ring and layout stay untouched. */
const TAP_SELECTOR = 'button, a[href], [role="button"], [role="tab"], [role="radio"], [role="checkbox"], [role="switch"], .answer-option, .subject-card, .subject-hub-tile, .nav-item, label.file-label, summary';

function tapRipple(event) {
  if (event.button > 0 || reduced()) return;
  const el = event.target?.closest?.(TAP_SELECTOR);
  if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
  const box = el.getBoundingClientRect();
  if (box.width < 16 || box.height < 16) return;
  const size = Math.hypot(box.width, box.height) * 2;
  const layer = document.createElement('span');
  layer.className = 'fx-tap-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = `${box.left}px`;
  layer.style.top = `${box.top}px`;
  layer.style.width = `${box.width}px`;
  layer.style.height = `${box.height}px`;
  const look = getComputedStyle(el);
  layer.style.borderRadius = look.borderRadius;
  layer.style.color = look.color; // the wave takes the control's text colour, so it shows on any fill and theme
  const wave = document.createElement('span');
  wave.className = 'fx-tap-wave';
  wave.style.width = wave.style.height = `${size}px`;
  wave.style.left = `${event.clientX - box.left - size / 2}px`;
  wave.style.top = `${event.clientY - box.top - size / 2}px`;
  layer.appendChild(wave);
  document.body.appendChild(layer);
  const remove = () => layer.remove();
  wave.addEventListener('animationend', remove, {once: true});
  setTimeout(remove, 900); // safety net if the animation is skipped
}

export function startMotionFx() {
  if (window[FX_FLAG]) return;
  window[FX_FLAG] = true;
  document.addEventListener('pointerdown', tapRipple, {passive: true, capture: true});
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target.classList?.contains('question-panel')) onPanelClass(record.target, record.oldValue);
        continue;
      }
      record.addedNodes.forEach(scan);
    }
  });
  observer.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true});
  // Leaving a practice session resets the streak.
  addEventListener('hashchange', () => {
    streak = 0; barsThisScreen = 0; grownOnScreen = new WeakSet(); screenEnteredAt = performance.now();
    // Screen switches toggle visibility without re-adding nodes: rescan what became visible.
    setTimeout(() => document.querySelectorAll(COUNT_SELECTOR).forEach(countUp), 60);
  });
}

startMotionFx();
