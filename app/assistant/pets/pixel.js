/**
 * Модуль M1 — Гібридний рендер улюбленців (pets/pixel.js):
 * 1) renderVectorPetSVG(petId, {state, accessory, scale}) — високодеталізована багатошарова 60fps SVG-графіка
 * 2) renderPixelSVG(frame, palette, scale) — класичний 24×24 піксельний рендер з RLE-злиттям у <rect>
 * 3) renderAvatarSVG(avatarFrame, palette, scale) — іконка-аватар 16×16 для профілю
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const HD_STYLE_ID = 'vector-pets-hd-svg-styles';

export function ensureHdPetStyles() {
  if (typeof document === 'undefined' || document.getElementById(HD_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = HD_STYLE_ID;
  style.textContent = `
    .vpet-hd-svg {
      display: block;
      overflow: visible;
      will-change: transform;
    }
    /* Levitation & State Physics */
    .vpet-float-body {
      transform-origin: 50px 50px;
      animation: vpet-hd-float 3.2s cubic-bezier(.4,0,.2,1) infinite;
      will-change: transform;
    }
    @keyframes vpet-hd-float {
      0%, 100% { transform: translate3d(0, 0px, 0) scale(1); }
      50% { transform: translate3d(0, -4.5px, 0) scale(1.018, 0.988); }
    }
    .vpet-state-happy .vpet-float-body,
    .vpet-state-cheer .vpet-float-body {
      animation: vpet-hd-surge 0.78s cubic-bezier(.2,.8,.2,1) infinite;
    }
    @keyframes vpet-hd-surge {
      0%, 100% { transform: translate3d(0, 0px, 0) scale(1.03, 0.97); }
      45% { transform: translate3d(0, -8px, 0) scale(0.97, 1.05); }
    }
    .vpet-state-think .vpet-float-body {
      animation: vpet-hd-scanpose 2.4s ease-in-out infinite;
    }
    @keyframes vpet-hd-scanpose {
      0%, 100% { transform: rotate(-3.5deg) translate3d(0, -1px, 0); }
      50% { transform: rotate(3.5deg) translate3d(0, -4px, 0); }
    }
    .vpet-state-sleep .vpet-float-body {
      animation: vpet-hd-standby 4s ease-in-out infinite;
    }
    @keyframes vpet-hd-standby {
      0%, 100% { transform: translate3d(0, 2.5px, 0) scale(0.98); opacity: 0.86; }
      50% { transform: translate3d(0, -0.5px, 0) scale(1.01); opacity: 0.98; }
    }
    /* Continuous 60fps Rotational & Orbital Layers */
    .vpet-spin-slow-cw {
      transform-origin: 50px 50px;
      animation: vpet-hd-spin-cw 12s linear infinite;
      will-change: transform;
    }
    .vpet-spin-slow-ccw {
      transform-origin: 50px 50px;
      animation: vpet-hd-spin-ccw 16s linear infinite;
      will-change: transform;
    }
    .vpet-spin-med-cw {
      transform-origin: 50px 50px;
      animation: vpet-hd-spin-cw 6.5s linear infinite;
      will-change: transform;
    }
    .vpet-spin-med-ccw {
      transform-origin: 50px 50px;
      animation: vpet-hd-spin-ccw 8s linear infinite;
      will-change: transform;
    }
    .vpet-spin-fast-cw {
      transform-origin: 50px 50px;
      animation: vpet-hd-spin-cw 3.2s linear infinite;
      will-change: transform;
    }
    @keyframes vpet-hd-spin-cw {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes vpet-hd-spin-ccw {
      from { transform: rotate(360deg); }
      to { transform: rotate(0deg); }
    }
    /* Quantum & Relativistic Pulses */
    .vpet-pulse-aura {
      transform-origin: 50px 50px;
      animation: vpet-hd-pulse 2.6s ease-in-out infinite;
      will-change: transform, opacity;
    }
    .vpet-pulse-aura-fast {
      transform-origin: 50px 50px;
      animation: vpet-hd-pulse 1.4s ease-in-out infinite;
      will-change: transform, opacity;
    }
    @keyframes vpet-hd-pulse {
      0%, 100% { transform: scale(0.93); opacity: 0.22; }
      50% { transform: scale(1.09); opacity: 0.54; }
    }
    /* Nucleon Quantum Jitter inside Atomik */
    .vpet-nucleon-1 {
      transform-origin: 50px 50px;
      animation: vpet-hd-nj1 1.9s ease-in-out infinite;
      will-change: transform;
    }
    .vpet-nucleon-2 {
      transform-origin: 50px 50px;
      animation: vpet-hd-nj2 2.3s ease-in-out infinite;
      will-change: transform;
    }
    @keyframes vpet-hd-nj1 {
      0%, 100% { transform: translate3d(-1px, -1px, 0) scale(1); }
      50% { transform: translate3d(1.5px, 1px, 0) scale(1.06); }
    }
    @keyframes vpet-hd-nj2 {
      0%, 100% { transform: translate3d(1px, -1px, 0) scale(1.04); }
      50% { transform: translate3d(-1.5px, 1.2px, 0) scale(0.96); }
    }
    /* Cyber-Optic Shutter & Scan */
    .vpet-optic-scan {
      transform-origin: 50px 50px;
      animation: vpet-hd-optic 4.8s ease-in-out infinite;
      will-change: transform, opacity;
    }
    @keyframes vpet-hd-optic {
      0%, 40%, 100% { transform: translate3d(0, 0, 0) scaleY(1); }
      18%, 26% { transform: translate3d(1.8px, -0.5px, 0) scaleY(1); }
      62%, 70% { transform: translate3d(-1.8px, -0.5px, 0) scaleY(1); }
      93%, 95% { transform: translate3d(0, 0, 0) scaleY(0.08); }
    }
    /* Molecular Harmonic Vibration & Electron Transfer */
    .vpet-mol-arm-l {
      transform-origin: 50px 64px;
      animation: vpet-hd-mol-l 2.1s ease-in-out infinite;
      will-change: transform;
    }
    .vpet-mol-arm-r {
      transform-origin: 50px 64px;
      animation: vpet-hd-mol-r 2.1s ease-in-out infinite;
      will-change: transform;
    }
    @keyframes vpet-hd-mol-l {
      0%, 100% { transform: rotate(-5.5deg) scale(1); }
      50% { transform: rotate(6.5deg) translate3d(-1.5px, -2.5px, 0) scale(1.04); }
    }
    @keyframes vpet-hd-mol-r {
      0%, 100% { transform: rotate(5.5deg) scale(1); }
      50% { transform: rotate(-6.5deg) translate3d(1.5px, -2.5px, 0) scale(1.04); }
    }
    .vpet-bond-electron-l {
      animation: vpet-hd-el-l 1.2s ease-in-out infinite;
      will-change: transform, opacity;
    }
    .vpet-bond-electron-r {
      animation: vpet-hd-el-r 1.2s ease-in-out 0.6s infinite;
      will-change: transform, opacity;
    }
    @keyframes vpet-hd-el-l {
      0%, 100% { transform: translate3d(0, 0, 0) scale(0.8); opacity: 0.4; }
      50% { transform: translate3d(-22px, -28px, 0) scale(1.25); opacity: 1; }
    }
    @keyframes vpet-hd-el-r {
      0%, 100% { transform: translate3d(0, 0, 0) scale(0.8); opacity: 0.4; }
      50% { transform: translate3d(22px, -28px, 0) scale(1.25); opacity: 1; }
    }
    /* Tea Fluid & Volumetric Vapor */
    .vpet-steam-wisp {
      animation: vpet-hd-steam 2.3s ease-in-out infinite;
      will-change: transform, opacity;
    }
    .vpet-steam-wisp-2 {
      animation: vpet-hd-steam 2.3s ease-in-out 0.75s infinite;
      will-change: transform, opacity;
    }
    .vpet-steam-wisp-3 {
      animation: vpet-hd-steam 2.3s ease-in-out 1.5s infinite;
      will-change: transform, opacity;
    }
    @keyframes vpet-hd-steam {
      0% { transform: translate3d(0, 5px, 0) scale(0.82); opacity: 0; }
      40% { opacity: 0.75; }
      100% { transform: translate3d(0, -16px, 0) scale(1.18); opacity: 0; }
    }
    .vpet-liquid-slosh {
      transform-origin: 50px 52px;
      animation: vpet-hd-slosh 2.8s ease-in-out infinite;
      will-change: transform;
    }
    @keyframes vpet-hd-slosh {
      0%, 100% { transform: rotate(-2.5deg) scaleY(1); }
      50% { transform: rotate(2.5deg) scaleY(1.04); }
    }
    .vpet-bubble-up-1 {
      animation: vpet-hd-bub 1.8s ease-in infinite;
      will-change: transform, opacity;
    }
    .vpet-bubble-up-2 {
      animation: vpet-hd-bub 2.1s ease-in 0.6s infinite;
      will-change: transform, opacity;
    }
    .vpet-bubble-up-3 {
      animation: vpet-hd-bub 1.6s ease-in 1.1s infinite;
      will-change: transform, opacity;
    }
    @keyframes vpet-hd-bub {
      0% { transform: translate3d(0, 0, 0) scale(0.6); opacity: 0; }
      30% { opacity: 0.85; }
      100% { transform: translate3d(0, -20px, 0) scale(1.15); opacity: 0; }
    }
    /* Planet Cloud Parallax & Aurora */
    .vpet-cloud-band-1 {
      animation: vpet-hd-clouds-1 4.5s ease-in-out infinite;
      will-change: transform;
    }
    .vpet-cloud-band-2 {
      animation: vpet-hd-clouds-2 6s ease-in-out infinite;
      will-change: transform;
    }
    @keyframes vpet-hd-clouds-1 {
      0%, 100% { transform: translate3d(-5px, 0, 0); }
      50% { transform: translate3d(5px, 0, 0); }
    }
    @keyframes vpet-hd-clouds-2 {
      0%, 100% { transform: translate3d(5px, 0, 0); }
      50% { transform: translate3d(-5px, 0, 0); }
    }
    /* Comet Plasma Tail Waves */
    .vpet-comet-plume {
      transform-origin: 62px 38px;
      animation: vpet-hd-plume 1.1s ease-in-out infinite;
      will-change: transform, opacity;
    }
    .vpet-comet-plume-2 {
      transform-origin: 62px 38px;
      animation: vpet-hd-plume 1.4s ease-in-out 0.4s infinite;
      will-change: transform, opacity;
    }
    @keyframes vpet-hd-plume {
      0%, 100% { transform: scale(0.97, 0.94) rotate(-1.5deg); opacity: 0.82; }
      50% { transform: scale(1.06, 1.05) rotate(1.5deg) translate3d(-2px, 2px, 0); opacity: 1; }
    }
    /* Sigma Thruster & Hologram Ring */
    .vpet-thruster-pulse {
      transform-origin: 50px 84px;
      animation: vpet-hd-thrust 0.9s ease-in-out infinite;
      will-change: transform, opacity;
    }
    @keyframes vpet-hd-thrust {
      0%, 100% { transform: scaleX(0.88) scaleY(0.9); opacity: 0.55; }
      50% { transform: scaleX(1.12) scaleY(1.15); opacity: 0.95; }
    }
    @media (prefers-reduced-motion: reduce) {
      .vpet-hd-svg * {
        animation: none !important;
        transition: none !important;
      }
    }
    body.reduce-motion .vpet-hd-svg * {
      animation: none !important;
      transition: none !important;
    }
  `;
  document.head.appendChild(style);
}

/**
 * Будує стильні не-мультяшні кібер/фотонні оптичні лінзи (або чистий науковий режим без очей).
 */
function buildOpticVisorMarkup(cx, cy, state, {
  glowColor = 'var(--accent-2, #2dd4bf)',
  coreColor = '#ffffff',
  purePhysics = false
} = {}) {
  if (purePhysics) return '';
  const lx = cx - 7.5;
  const rx = cx + 7.5;

  if (state === 'sleep') {
    return `
      <g class="vpet-optics" opacity="0.78">
        <line x1="${lx - 3.8}" y1="${cy}" x2="${lx + 3.8}" y2="${cy}" stroke="${glowColor}" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="${rx - 3.8}" y1="${cy}" x2="${rx + 3.8}" y2="${cy}" stroke="${glowColor}" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="${cx}" cy="${cy + 5.5}" r="1.4" fill="${glowColor}" class="vpet-pulse-aura-fast"/>
      </g>
    `;
  }

  if (state === 'happy' || state === 'cheer') {
    return `
      <g class="vpet-optics">
        <path d="M ${lx - 4} ${cy + 1.5} L ${lx} ${cy - 3} L ${lx + 4} ${cy + 1.5}" fill="none" stroke="${coreColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M ${rx - 4} ${cy + 1.5} L ${rx} ${cy - 3} L ${rx + 4} ${cy + 1.5}" fill="none" stroke="${coreColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M ${cx - 4.5} ${cy + 4.5} Q ${cx} ${cy + 7.5} ${cx + 4.5} ${cy + 4.5}" fill="none" stroke="${glowColor}" stroke-width="2" stroke-linecap="round"/>
      </g>
    `;
  }

  if (state === 'think') {
    return `
      <g class="vpet-optics">
        <!-- Analytical asymmetric cyber-lenses + scanning HUD ring -->
        <rect x="${lx - 3.8}" y="${cy - 1.8}" width="7.6" height="3.6" rx="1.8" fill="${coreColor}" stroke="${glowColor}" stroke-width="1.2"/>
        <circle cx="${rx}" cy="${cy}" r="3.8" fill="none" stroke="${coreColor}" stroke-width="2"/>
        <circle cx="${rx}" cy="${cy}" r="1.5" fill="${glowColor}"/>
        <line x1="${cx - 3.5}" y1="${cy + 5.5}" x2="${cx + 3.5}" y2="${cy + 5.5}" stroke="${glowColor}" stroke-width="1.8" stroke-dasharray="2 2"/>
      </g>
    `;
  }

  if (state === 'wave') {
    return `
      <g class="vpet-optics">
        <rect x="${lx - 3}" y="${cy - 3.8}" width="6" height="7.6" rx="3" fill="${coreColor}" stroke="${glowColor}" stroke-width="1.4"/>
        <path d="M ${rx - 4} ${cy + 1} L ${rx} ${cy - 2.8} L ${rx + 4} ${cy + 1}" fill="none" stroke="${coreColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M ${cx - 3.5} ${cy + 5} Q ${cx} ${cy + 7.2} ${cx + 3.5} ${cy + 5}" fill="none" stroke="${glowColor}" stroke-width="1.8" stroke-linecap="round"/>
      </g>
    `;
  }

  // 'idle' or 'blink' — Sleek luminous photonic capsule lenses (no childish cartoon cheeks/mouths)
  return `
    <g class="vpet-optics vpet-optic-scan">
      <rect x="${lx - 2.8}" y="${cy - 4}" width="5.6" height="8" rx="2.8" fill="${coreColor}" stroke="${glowColor}" stroke-width="1.4"/>
      <rect x="${rx - 2.8}" y="${cy - 4}" width="5.6" height="8" rx="2.8" fill="${coreColor}" stroke="${glowColor}" stroke-width="1.4"/>
      <circle cx="${lx}" cy="${cy - 1.4}" r="1.2" fill="${glowColor}"/>
      <circle cx="${rx}" cy="${cy - 1.4}" r="1.2" fill="${glowColor}"/>
    </g>
  `;
}

function buildAccessoryMarkup(accessory, petId) {
  if (!accessory || accessory === 'none') return '';
  const dyMap = {
    atomik: -2,
    sigma: -4,
    teabit: 0,
    planetka: -2,
    kometa: -6,
    chorna_dira: -2,
    molekula: 10,
    sonechko: -4,
  };
  const dxMap = { kometa: 10 };
  const dx = dxMap[petId] || 0;
  const dy = dyMap[petId] || 0;

  if (accessory === 'grad_cap') {
    return `
      <g transform="translate(${dx}, ${dy})">
        <path d="M 34 24 L 66 24 L 63 30 Q 50 34 37 30 Z" fill="#0f172a" stroke="var(--accent, #6366f1)" stroke-width="1.2"/>
        <polygon points="50,13 76,21 50,28 24,21" fill="#0f172a" stroke="var(--warning, #fbbf24)" stroke-width="1.5"/>
        <circle cx="50" cy="20.5" r="2.2" fill="var(--warning, #fbbf24)"/>
        <path d="M 50 20.5 Q 65 23 70 34" fill="none" stroke="var(--warning, #fbbf24)" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="70" cy="35" r="2.2" fill="var(--warning, #fbbf24)"/>
      </g>
    `;
  }
  if (accessory === 'crown_100') {
    return `
      <g transform="translate(${dx}, ${dy})">
        <path d="M 34 27 L 36 14 L 44 21 L 50 11 L 56 21 L 64 14 L 66 27 Q 50 30 34 27 Z"
              fill="var(--warning, #fbbf24)" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="50" cy="21.5" r="2.2" fill="var(--accent-2, #2dd4bf)"/>
        <circle cx="41" cy="22.5" r="1.6" fill="#ffffff"/>
        <circle cx="59" cy="22.5" r="1.6" fill="#ffffff"/>
      </g>
    `;
  }
  if (accessory === 'cyber_glasses') {
    return `
      <g transform="translate(${dx}, ${dy})">
        <path d="M 28 43 L 47 45 L 45 53 L 30 51 Z" fill="var(--accent-2, #2dd4bf)" fill-opacity="0.75" stroke="#ffffff" stroke-width="1.5"/>
        <path d="M 72 43 L 53 45 L 55 53 L 70 51 Z" fill="var(--accent-2, #2dd4bf)" fill-opacity="0.75" stroke="#ffffff" stroke-width="1.5"/>
        <line x1="47" y1="45" x2="53" y2="45" stroke="#ffffff" stroke-width="2"/>
      </g>
    `;
  }
  if (accessory === 'ua_scarf') {
    return `
      <g transform="translate(${dx}, ${dy})">
        <path d="M 30 66 Q 50 72 70 66 L 68 71 Q 50 77 32 71 Z" fill="#2563eb"/>
        <path d="M 31 71 Q 50 77 69 71 L 67 76 Q 50 82 33 76 Z" fill="#facc15"/>
      </g>
    `;
  }
  if (accessory === 'gold_medal') {
    return `
      <g transform="translate(${dx}, ${dy})">
        <path d="M 41 66 L 50 77 L 59 66" fill="none" stroke="var(--accent, #38bdf8)" stroke-width="2.8" stroke-linecap="round"/>
        <polygon points="50,73 57,80 50,87 43,80" fill="var(--warning, #fbbf24)" stroke="#ffffff" stroke-width="1.5"/>
      </g>
    `;
  }
  return '';
}

let uidCounter = 0;

/**
 * Будує науково-кібернетичний багатошаровий 60fps SVG для 8 обраних персонажів:
 * chorna_dira, molekula, sonechko, atomik, sigma, teabit, planetka, kometa.
 */
export function renderVectorPetSVG(petId = 'atomik', {
  state = 'idle',
  accessory = 'none',
  scale = 3,
  purePhysics = false
} = {}) {
  ensureHdPetStyles();
  const uid = `vp_${++uidCounter}`;
  const sizePx = 24 * scale;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('vpet-hd-svg', `vpet-state-${state}`);

  const defs = `
    <defs>
      <radialGradient id="${uid}_core" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="28%" stop-color="var(--pet-belly, #ddd6fe)"/>
        <stop offset="68%" stop-color="var(--pet-main, #7c3aed)"/>
        <stop offset="100%" stop-color="var(--pet-outline, #0f172a)"/>
      </radialGradient>
      <radialGradient id="${uid}_cyan" cx="32%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="35%" stop-color="var(--accent-2, #2dd4bf)"/>
        <stop offset="80%" stop-color="var(--pet-main, #0284c7)"/>
        <stop offset="100%" stop-color="var(--pet-outline, #082f49)"/>
      </radialGradient>
      <radialGradient id="${uid}_solar" cx="36%" cy="32%" r="70%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="30%" stop-color="var(--warning, #fde047)"/>
        <stop offset="72%" stop-color="var(--pet-accent, #f97316)"/>
        <stop offset="100%" stop-color="var(--danger, #9a3412)"/>
      </radialGradient>
      <linearGradient id="${uid}_accretion" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="var(--pet-main, #7c3aed)" stop-opacity="0.2"/>
        <stop offset="22%" stop-color="var(--pet-accent, #f97316)" stop-opacity="0.95"/>
        <stop offset="50%" stop-color="#ffffff" stop-opacity="1"/>
        <stop offset="78%" stop-color="var(--warning, #facc15)" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="var(--pet-main, #7c3aed)" stop-opacity="0.2"/>
      </linearGradient>
      <linearGradient id="${uid}_ring" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="var(--accent-2, #38bdf8)" stop-opacity="0.25"/>
        <stop offset="28%" stop-color="var(--pet-belly, #e0e7ff)" stop-opacity="0.92"/>
        <stop offset="50%" stop-color="var(--warning, #fbbf24)" stop-opacity="0.95"/>
        <stop offset="72%" stop-color="var(--accent-2, #2dd4bf)" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="var(--pet-main, #6366f1)" stop-opacity="0.25"/>
      </linearGradient>
      <radialGradient id="${uid}_field" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="var(--pet-main, #7c3aed)" stop-opacity="0.42"/>
        <stop offset="65%" stop-color="var(--accent-2, #2dd4bf)" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="var(--pet-main, #7c3aed)" stop-opacity="0"/>
      </radialGradient>
    </defs>
  `;

  let bodyMarkup = '';

  if (petId === 'atomik') {
    bodyMarkup = `
      <g class="vpet-float-body">
        <!-- Quantum Field Probability Cloud -->
        <circle cx="50" cy="50" r="42" fill="url(#${uid}_field)" class="vpet-pulse-aura"/>
        <!-- 3 Tilted 3D Elliptical Quantum Orbits (Back Segments) -->
        <g opacity="0.58">
          <ellipse cx="50" cy="50" rx="45" ry="15" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="1.5" stroke-dasharray="6 4" transform="rotate(-60 50 50)"/>
          <ellipse cx="50" cy="50" rx="45" ry="15" fill="none" stroke="var(--warning, #fbbf24)" stroke-width="1.5" stroke-dasharray="6 4" transform="rotate(60 50 50)"/>
          <ellipse cx="50" cy="50" rx="46" ry="13" fill="none" stroke="var(--pet-belly, #ddd6fe)" stroke-width="1.5" stroke-dasharray="8 4"/>
        </g>
        <!-- Multi-Nucleon Quantum Core (Protons & Neutrons in harmonic motion) -->
        <g class="vpet-nucleon-1">
          <circle cx="44" cy="45" r="10.5" fill="url(#${uid}_cyan)" stroke="var(--pet-outline, #0f172a)" stroke-width="1.4"/>
          <circle cx="56" cy="45" r="10.5" fill="url(#${uid}_core)" stroke="var(--pet-outline, #0f172a)" stroke-width="1.4"/>
          <circle cx="45" cy="56" r="10.5" fill="url(#${uid}_core)" stroke="var(--pet-outline, #0f172a)" stroke-width="1.4"/>
        </g>
        <g class="vpet-nucleon-2">
          <circle cx="55" cy="55" r="10.5" fill="url(#${uid}_cyan)" stroke="var(--pet-outline, #0f172a)" stroke-width="1.4"/>
          <circle cx="50" cy="50" r="14.5" fill="url(#${uid}_core)" stroke="#ffffff" stroke-width="1.2" stroke-opacity="0.65"/>
        </g>
        <!-- Inner Energy Containment Shell -->
        <circle cx="50" cy="50" r="20" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="1.2" stroke-dasharray="10 6" class="vpet-spin-med-cw" opacity="0.75"/>
        ${buildOpticVisorMarkup(50, 50, state, { glowColor: 'var(--accent-2, #2dd4bf)', coreColor: '#ffffff', purePhysics })}
        <!-- Front Orbital Crossovers + 3 Glowing Relativistic Electrons -->
        <g transform="rotate(-60 50 50)">
          <path d="M 5,50 A 45,15 0 0,0 95,50" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="2.2" stroke-linecap="round"/>
          <g class="vpet-pulse-aura-fast">
            <circle cx="91" cy="45" r="5.5" fill="var(--accent-2, #2dd4bf)" opacity="0.4"/>
            <circle cx="91" cy="45" r="3.2" fill="#ffffff"/>
          </g>
        </g>
        <g transform="rotate(60 50 50)">
          <path d="M 5,50 A 45,15 0 0,0 95,50" fill="none" stroke="var(--warning, #fbbf24)" stroke-width="2.2" stroke-linecap="round"/>
          <g class="vpet-pulse-aura-fast">
            <circle cx="9" cy="55" r="5.5" fill="var(--warning, #fbbf24)" opacity="0.4"/>
            <circle cx="9" cy="55" r="3.2" fill="#ffffff"/>
          </g>
        </g>
        <path d="M 4,50 A 46,13 0 0,0 96,50" fill="none" stroke="var(--pet-belly, #ddd6fe)" stroke-width="2" stroke-linecap="round"/>
        <circle cx="50" cy="63" r="3.2" fill="#ffffff" stroke="var(--accent-2, #2dd4bf)" stroke-width="2"/>
        ${buildAccessoryMarkup(accessory, petId)}
      </g>
    `;
  } else if (petId === 'chorna_dira') {
    bodyMarkup = `
      <g class="vpet-float-body">
        <!-- Relativistic Polar Jets -->
        <path d="M 47 48 L 38 6 L 44 6 Z M 53 52 L 62 94 L 56 94 Z" fill="url(#${uid}_ring)" opacity="0.28" class="vpet-pulse-aura"/>
        <!-- Gravitational Lensed Upper & Lower Photon Arches (Gargantua style) -->
        <ellipse cx="50" cy="48" rx="28" ry="26" fill="none" stroke="url(#${uid}_accretion)" stroke-width="5.5" opacity="0.88"/>
        <circle cx="50" cy="50" r="31" fill="none" stroke="var(--warning, #fde047)" stroke-width="1.4" stroke-dasharray="8 6" class="vpet-spin-med-cw" opacity="0.8"/>
        <circle cx="50" cy="50" r="35" fill="none" stroke="var(--pet-accent, #f97316)" stroke-width="1.2" stroke-dasharray="4 8" class="vpet-spin-slow-ccw" opacity="0.6"/>
        <!-- Back Warped Accretion Disk -->
        <g transform="rotate(-14 50 50)">
          <ellipse cx="50" cy="50" rx="47" ry="13.5" fill="none" stroke="url(#${uid}_accretion)" stroke-width="7.5" opacity="0.82"/>
          <ellipse cx="50" cy="50" rx="41" ry="10.5" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-dasharray="16 8" opacity="0.85"/>
        </g>
        <!-- Event Horizon Shadow & Photon Ring -->
        <circle cx="50" cy="50" r="21.5" fill="#05070d" stroke="#ffffff" stroke-width="1.8"/>
        <circle cx="50" cy="50" r="23" fill="none" stroke="var(--warning, #facc15)" stroke-width="2.2" opacity="0.92"/>
        <circle cx="50" cy="50" r="18" fill="none" stroke="var(--pet-main, #7c3aed)" stroke-width="1" stroke-dasharray="5 5" class="vpet-spin-fast-cw" opacity="0.65"/>
        ${buildOpticVisorMarkup(50, 48.5, state, { glowColor: 'var(--warning, #facc15)', coreColor: '#ffffff', purePhysics })}
        <!-- Front Relativistic Accretion Band Crossing in Front of Singularity -->
        <g transform="rotate(-14 50 50)">
          <path d="M 3,50 A 47,13.5 0 0,0 97,50" fill="none" stroke="url(#${uid}_accretion)" stroke-width="8" stroke-linecap="round"/>
          <path d="M 8,50.5 A 42,11.5 0 0,0 92,50.5" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-dasharray="12 10" stroke-linecap="round"/>
        </g>
        ${buildAccessoryMarkup(accessory, petId)}
      </g>
    `;
  } else if (petId === 'sonechko') {
    bodyMarkup = `
      <g class="vpet-float-body">
        <!-- Heliosphere Corona Field -->
        <circle cx="50" cy="50" r="44" fill="url(#${uid}_solar)" opacity="0.22" class="vpet-pulse-aura"/>
        <!-- Magnetic Solar Prominence Loops -->
        <g class="vpet-spin-slow-cw" opacity="0.78">
          <path d="M 28 28 C 14 12, 38 6, 42 22" fill="none" stroke="var(--pet-accent, #f97316)" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M 72 28 C 86 12, 62 6, 58 22" fill="none" stroke="var(--warning, #fde047)" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M 72 72 C 86 88, 62 94, 58 78" fill="none" stroke="var(--pet-accent, #f97316)" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M 28 72 C 14 88, 38 94, 42 78" fill="none" stroke="var(--warning, #fde047)" stroke-width="2.2" stroke-linecap="round"/>
        </g>
        <!-- Outer 12-Ray Solar Corona (CW) -->
        <g class="vpet-spin-med-cw">
          ${[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(deg => `
            <polygon points="50,7 53.2,21 46.8,21" fill="var(--pet-accent, #ea580c)" opacity="0.85" transform="rotate(${deg} 50 50)"/>
          `).join('')}
        </g>
        <!-- Inner 8-Ray Chromosphere Crown (CCW) -->
        <g class="vpet-spin-med-ccw">
          ${[15, 60, 105, 150, 195, 240, 285, 330].map(deg => `
            <polygon points="50,11 54.5,24 45.5,24" fill="var(--warning, #fde047)" opacity="0.95" transform="rotate(${deg} 50 50)"/>
          `).join('')}
        </g>
        <!-- Convective Photosphere Sphere -->
        <circle cx="50" cy="50" r="24" fill="url(#${uid}_solar)" stroke="#ffffff" stroke-width="1.6"/>
        <circle cx="50" cy="50" r="21" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-dasharray="6 5" class="vpet-spin-slow-cw" opacity="0.55"/>
        <ellipse cx="41" cy="39" rx="7.5" ry="4" fill="#ffffff" opacity="0.55" transform="rotate(-25 41 39)"/>
        ${buildOpticVisorMarkup(50, 50, state, { glowColor: 'var(--danger, #ea580c)', coreColor: '#ffffff', purePhysics })}
        ${buildAccessoryMarkup(accessory, petId)}
      </g>
    `;
  } else if (petId === 'molekula') {
    bodyMarkup = `
      <g class="vpet-float-body">
        <!-- Hybridized Molecular Orbital Electron Cloud -->
        <path d="M 16 26 C 16 6, 84 6, 84 26 C 84 52, 74 86, 50 86 C 26 86, 16 52, 16 26 Z"
              fill="url(#${uid}_field)" stroke="var(--accent-2, #2dd4bf)" stroke-width="1" stroke-dasharray="4 4" class="vpet-pulse-aura"/>
        <!-- Left Covalent Lattice & Ligand Atom -->
        <g class="vpet-mol-arm-l">
          <line x1="50" y1="62" x2="24" y2="28" stroke="var(--pet-belly, #ccfbf1)" stroke-width="4.5" stroke-linecap="round" opacity="0.75"/>
          <line x1="50" y1="62" x2="24" y2="28" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="3 4" stroke-linecap="round"/>
          <!-- Traveling Electron Packet -->
          <circle cx="46" cy="57" r="3.2" fill="#ffffff" stroke="var(--accent-2, #2dd4bf)" stroke-width="1.5" class="vpet-bond-electron-l"/>
          <!-- Left Atom + Valence Ring -->
          <circle cx="23" cy="27" r="15.5" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="1.2" stroke-dasharray="5 4" class="vpet-spin-fast-cw" opacity="0.7"/>
          <circle cx="23" cy="27" r="11.5" fill="url(#${uid}_cyan)" stroke="#ffffff" stroke-width="1.4"/>
          <ellipse cx="19.5" cy="22.5" rx="3.5" ry="2" fill="#ffffff" opacity="0.65" transform="rotate(-25 19.5 22.5)"/>
        </g>
        <!-- Right Covalent Lattice & Ligand Atom -->
        <g class="vpet-mol-arm-r">
          <line x1="50" y1="62" x2="76" y2="28" stroke="var(--pet-belly, #ccfbf1)" stroke-width="4.5" stroke-linecap="round" opacity="0.75"/>
          <line x1="50" y1="62" x2="76" y2="28" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="3 4" stroke-linecap="round"/>
          <!-- Traveling Electron Packet -->
          <circle cx="54" cy="57" r="3.2" fill="#ffffff" stroke="var(--warning, #fbbf24)" stroke-width="1.5" class="vpet-bond-electron-r"/>
          <!-- Right Atom + Valence Ring -->
          <circle cx="77" cy="27" r="15.5" fill="none" stroke="var(--warning, #fbbf24)" stroke-width="1.2" stroke-dasharray="5 4" class="vpet-spin-fast-cw" opacity="0.7"/>
          <circle cx="77" cy="27" r="11.5" fill="url(#${uid}_solar)" stroke="#ffffff" stroke-width="1.4"/>
          <ellipse cx="73.5" cy="22.5" rx="3.5" ry="2" fill="#ffffff" opacity="0.65" transform="rotate(-25 73.5 22.5)"/>
        </g>
        <!-- Central Heavy Nucleus Atom -->
        <circle cx="50" cy="63" r="24.5" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="1.3" stroke-dasharray="8 5" class="vpet-spin-med-ccw" opacity="0.65"/>
        <circle cx="50" cy="63" r="20.5" fill="url(#${uid}_core)" stroke="#ffffff" stroke-width="1.6"/>
        <ellipse cx="42" cy="52" rx="6.8" ry="3.5" fill="#ffffff" opacity="0.5" transform="rotate(-22 42 52)"/>
        ${buildOpticVisorMarkup(50, 63, state, { glowColor: 'var(--accent-2, #2dd4bf)', coreColor: '#ffffff', purePhysics })}
        ${buildAccessoryMarkup(accessory, petId)}
      </g>
    `;
  } else if (petId === 'planetka') {
    bodyMarkup = `
      <g class="vpet-float-body">
        <defs>
          <clipPath id="${uid}_pclip">
            <circle cx="50" cy="50" r="23.5"/>
          </clipPath>
        </defs>
        <!-- Back Half of Multi-Gap Cassini Ring System -->
        <g transform="rotate(-22 50 50)">
          <path d="M 3,50 A 47,15 0 0,1 97,50" fill="none" stroke="url(#${uid}_ring)" stroke-width="8.5" opacity="0.75"/>
          <path d="M 8,50 A 42,12.5 0 0,1 92,50" fill="none" stroke="#090d16" stroke-width="1.6" opacity="0.75"/>
        </g>
        <!-- Exoplanet Globe with Parallax Atmospheric Bands -->
        <g clip-path="url(#${uid}_pclip)">
          <circle cx="50" cy="50" r="23.5" fill="url(#${uid}_core)"/>
          <g class="vpet-cloud-band-1" opacity="0.52">
            <path d="M 12 36 Q 35 33 55 37 T 92 35" fill="none" stroke="var(--accent-2, #38bdf8)" stroke-width="4.5" stroke-linecap="round"/>
            <path d="M 10 61 Q 40 57 62 62 T 94 59" fill="none" stroke="var(--pet-belly, #e0e7ff)" stroke-width="4" stroke-linecap="round"/>
            <ellipse cx="61" cy="39" rx="4.5" ry="2.6" fill="var(--warning, #fbbf24)"/>
          </g>
          <g class="vpet-cloud-band-2" opacity="0.36">
            <path d="M 14 48 Q 42 45 66 49 T 92 47" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>
          </g>
          <!-- Polar Aurora Crown -->
          <ellipse cx="50" cy="29" rx="14" ry="3.5" fill="none" stroke="var(--accent-2, #34d399)" stroke-width="2.2" class="vpet-pulse-aura-fast"/>
          <ellipse cx="41" cy="38" rx="7.5" ry="4" fill="#ffffff" opacity="0.38" transform="rotate(-25 41 38)"/>
        </g>
        <circle cx="50" cy="50" r="23.5" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-opacity="0.75"/>
        ${buildOpticVisorMarkup(50, 48, state, { glowColor: 'var(--accent-2, #38bdf8)', coreColor: '#ffffff', purePhysics })}
        <!-- Front Half of Cassini Ring System with Glinting Ice Particles -->
        <g transform="rotate(-22 50 50)">
          <path d="M 3,50 A 47,15 0 0,0 97,50" fill="none" stroke="url(#${uid}_ring)" stroke-width="9" stroke-linecap="round"/>
          <path d="M 8,50 A 42,12.5 0 0,0 92,50" fill="none" stroke="#090d16" stroke-width="1.6" opacity="0.7"/>
          <path d="M 6,50.5 A 44,13.5 0 0,0 94,50.5" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="8 12" stroke-linecap="round"/>
        </g>
        ${buildAccessoryMarkup(accessory, petId)}
      </g>
    `;
  } else if (petId === 'kometa') {
    bodyMarkup = `
      <g class="vpet-float-body">
        <!-- Straight High-Energy Ion Tail + Curved Golden Dust Tail -->
        <g class="vpet-comet-plume">
          <polygon points="56,34 4,84 18,92 66,44" fill="url(#${uid}_cyan)" opacity="0.48"/>
          <path d="M 52 34 C 28 45 12 64 3 91 C 26 78 46 66 64 48 Z" fill="url(#${uid}_ring)" opacity="0.82"/>
        </g>
        <g class="vpet-comet-plume-2">
          <path d="M 56 38 C 36 48 22 63 14 82 C 32 71 48 59 61 45 Z" fill="var(--warning, #fde047)" opacity="0.88"/>
          <line x1="58" y1="40" x2="10" y2="86" stroke="#ffffff" stroke-width="2.2" stroke-dasharray="10 6" stroke-linecap="round"/>
          <circle cx="20" cy="74" r="2.6" fill="#ffffff"/>
          <circle cx="32" cy="61" r="2" fill="var(--warning, #fde047)"/>
          <circle cx="12" cy="84" r="2.2" fill="var(--accent-2, #38bdf8)"/>
        </g>
        <!-- Leading Bow-Shock Coma Envelope -->
        <path d="M 42 20 A 26 26 0 0 1 82 60" fill="none" stroke="var(--accent-2, #38bdf8)" stroke-width="2.5" stroke-dasharray="6 4" class="vpet-pulse-aura-fast"/>
        <!-- Crystalline Faceted Icy Nucleus -->
        <circle cx="61" cy="40" r="20.5" fill="url(#${uid}_cyan)" stroke="#ffffff" stroke-width="1.8"/>
        <polygon points="52,25 71,27 76,42 64,54 47,47" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.45" class="vpet-spin-slow-cw"/>
        <ellipse cx="54" cy="30" rx="6.5" ry="3.2" fill="#ffffff" opacity="0.65" transform="rotate(-25 54 30)"/>
        ${buildOpticVisorMarkup(61, 40.5, state, { glowColor: 'var(--warning, #fde047)', coreColor: '#ffffff', purePhysics })}
        ${buildAccessoryMarkup(accessory, petId)}
      </g>
    `;
  } else if (petId === 'sigma') {
    bodyMarkup = `
      <g class="vpet-float-body">
        <!-- Orbiting Mathematical Telemetry Ring -->
        <ellipse cx="50" cy="50" rx="46" ry="13" fill="none" stroke="var(--accent-2, #38bdf8)" stroke-width="1.3" stroke-dasharray="5 5" transform="rotate(-18 50 50)" opacity="0.65"/>
        <!-- Levitating Electromagnetic '+' and '÷' Nodes -->
        <g class="vpet-mol-arm-l">
          <circle cx="28" cy="14" r="6.5" fill="#090d16" stroke="var(--warning, #fbbf24)" stroke-width="1.6"/>
          <path d="M 25 14 H 31 M 28 11 V 17" stroke="var(--warning, #fbbf24)" stroke-width="2.2" stroke-linecap="round"/>
        </g>
        <g class="vpet-mol-arm-r">
          <circle cx="72" cy="14" r="6.5" fill="#090d16" stroke="var(--accent-2, #38bdf8)" stroke-width="1.6"/>
          <line x1="69" y1="14" x2="75" y2="14" stroke="var(--accent-2, #38bdf8)" stroke-width="2" stroke-linecap="round"/>
          <circle cx="72" cy="11.2" r="1.1" fill="#ffffff"/>
          <circle cx="72" cy="16.8" r="1.1" fill="#ffffff"/>
        </g>
        <!-- Anti-Gravity Thruster Ring -->
        <g class="vpet-thruster-pulse">
          <ellipse cx="50" cy="84" rx="18" ry="4" fill="var(--accent-2, #38bdf8)" opacity="0.45"/>
          <ellipse cx="50" cy="84" rx="10" ry="2" fill="#ffffff"/>
        </g>
        <!-- Sleek Octagonal Cyber-Core Chassis -->
        <polygon points="32,22 68,22 78,32 78,68 68,78 32,78 22,68 22,32"
                 fill="url(#${uid}_core)" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- Dark Glass Quantum Visor & Live Sine-Wave Telemetry -->
        <rect x="27" y="29" width="46" height="29" rx="6" fill="#050811" stroke="var(--accent-2, #38bdf8)" stroke-width="1.6"/>
        <path d="M 30 52 Q 36 47 42 52 T 54 52 T 66 52" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="1.3" opacity="0.55" class="vpet-cloud-band-1"/>
        ${buildOpticVisorMarkup(50, 41.5, state, { glowColor: 'var(--accent-2, #38bdf8)', coreColor: '#ffffff', purePhysics })}
        <!-- Quantum Matrix Logic Bars -->
        <g opacity="0.9">
          <rect x="30" y="63" width="8" height="4.5" rx="1.5" fill="var(--accent-2, #38bdf8)"/>
          <rect x="41" y="63" width="8" height="4.5" rx="1.5" fill="var(--pet-belly, #bfdbfe)"/>
          <rect x="52" y="63" width="8" height="4.5" rx="1.5" fill="var(--warning, #fbbf24)"/>
          <rect x="63" y="63" width="7" height="4.5" rx="1.5" fill="var(--success, #10b981)"/>
          <rect x="30" y="70" width="19" height="3.5" rx="1.5" fill="#ffffff" opacity="0.7"/>
          <rect x="52" y="70" width="18" height="3.5" rx="1.5" fill="var(--accent-2, #38bdf8)"/>
        </g>
        ${buildAccessoryMarkup(accessory, petId)}
      </g>
    `;
  } else if (petId === 'teabit') {
    bodyMarkup = `
      <g class="vpet-float-body">
        <!-- Thermal Levitation Ring -->
        <ellipse cx="48" cy="84" rx="26" ry="4.5" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="2" class="vpet-thruster-pulse"/>
        <!-- Volumetric Intertwined Vapor Plumes -->
        ${state !== 'sleep' ? `
          <path d="M 38 29 C 32 19, 44 12, 38 2" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="2.6" stroke-linecap="round" class="vpet-steam-wisp"/>
          <path d="M 48 27 C 55 17, 42 10, 49 0" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" class="vpet-steam-wisp-2"/>
          <path d="M 58 29 C 64 19, 53 12, 59 3" fill="none" stroke="var(--warning, #fde047)" stroke-width="2.2" stroke-linecap="round" class="vpet-steam-wisp-3"/>
        ` : ''}
        <!-- Ergonomic Anodized Handle -->
        <path d="M 71 41 C 87 41 87 65 69 65" fill="none" stroke="var(--pet-belly, #ccfbf1)" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M 71 41 C 84 41 84 65 69 65" fill="none" stroke="var(--accent-2, #2dd4bf)" stroke-width="2" stroke-linecap="round"/>
        <!-- Double-Walled Borosilicate Glass Vessel -->
        <path d="M 22 33 L 74 33 L 70 62 C 68 74 59 78 48 78 C 37 78 28 74 26 62 Z"
              fill="url(#${uid}_cyan)" fill-opacity="0.88" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
        <!-- Glowing Amber-Emerald Tea Infusion with Sloshing Wave & Micro-Bubbles -->
        <g class="vpet-liquid-slosh">
          <path d="M 25 46 Q 37 43 48 46 T 71 46 L 68 62 C 66 72 58 75 48 75 C 38 75 30 72 28 62 Z"
                fill="url(#${uid}_solar)" opacity="0.82"/>
          <ellipse cx="48" cy="46" rx="22.5" ry="4" fill="var(--warning, #fde047)" opacity="0.75"/>
        </g>
        <!-- Rising Infusion Micro-Bubbles -->
        <circle cx="38" cy="68" r="1.8" fill="#ffffff" class="vpet-bubble-up-1"/>
        <circle cx="48" cy="70" r="2.2" fill="var(--warning, #fde047)" class="vpet-bubble-up-2"/>
        <circle cx="57" cy="67" r="1.6" fill="#ffffff" class="vpet-bubble-up-3"/>
        <!-- Top Rim -->
        <ellipse cx="48" cy="33" rx="26" ry="5.5" fill="none" stroke="#ffffff" stroke-width="2.2"/>
        ${buildOpticVisorMarkup(48, 57, state, { glowColor: 'var(--warning, #fde047)', coreColor: '#ffffff', purePhysics })}
        ${buildAccessoryMarkup(accessory, petId)}
      </g>
    `;
  }

  svg.innerHTML = defs + bodyMarkup;
  return svg;
}

export function mergeFrames(baseFrame, overlayFrame, dx = 0, dy = 0) {
  if (!overlayFrame || !Array.isArray(overlayFrame)) return baseFrame;
  const h = baseFrame.length;
  const w = baseFrame[0].length;
  const result = baseFrame.map(row => row.split(''));

  for (let y = 0; y < overlayFrame.length; y++) {
    const row = overlayFrame[y];
    const ty = y + dy;
    if (ty < 0 || ty >= h) continue;
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const tx = x + dx;
      if (tx >= 0 && tx < w) {
        result[ty][tx] = ch;
      }
    }
  }
  return result.map(r => r.join(''));
}

export function renderPixelSVG(frame, palette = {}, scale = 2) {
  const height = Array.isArray(frame) ? frame.length : 24;
  const width = height > 0 && frame[0] ? frame[0].length : 24;
  const pxWidth = width * scale;
  const pxHeight = height * scale;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', String(pxWidth));
  svg.setAttribute('height', String(pxHeight));
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.style.imageRendering = 'pixelated';
  svg.style.display = 'block';
  svg.style.overflow = 'visible';

  for (let y = 0; y < height; y++) {
    const row = frame[y] || '';
    let x = 0;
    while (x < width) {
      const ch = row[x];
      const color = ch && ch !== '.' && ch !== ' ' ? palette[ch] : null;
      if (!color) {
        x++;
        continue;
      }
      let runWidth = 1;
      while (x + runWidth < width && row[x + runWidth] === ch) {
        runWidth++;
      }
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(x));
      rect.setAttribute('y', String(y));
      rect.setAttribute('width', String(runWidth));
      rect.setAttribute('height', '1');
      rect.setAttribute('fill', color);
      svg.appendChild(rect);
      x += runWidth;
    }
  }

  return svg;
}

export function renderAvatarSVG(avatarFrame, palette = {}, scale = 2) {
  return renderPixelSVG(avatarFrame, palette, scale);
}

export default renderPixelSVG;
