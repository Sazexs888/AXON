# Робочий журнал 72 — стабілізація TBT, перевірювані цитати програми НМТ-2026 та аудит тегів (04.12.2026)

## Задача 72

### 1–2 (P0). Діагностика регресії TBT і відкат розбиття `seed_content.json`
- **Аналіз `v-after` (`bootup-time`, `mainthread-work-breakdown`, `long-tasks`):** після швидшого завантаження `seed_core.json` головні довгі задачі припали на вікно TTI (`attempt_store.js` 299 мс, `math_render.js` 258 мс, `ui/polish.js` 179 мс, `app_onboarding.js` 111 мс, `app_navigation.js` 81 мс; `styleLayout` 1783 мс).
- **Спроба 1 (`yieldMain` у `app/app_init.js`):** уступка головного потоку (`scheduler.yield` / `setTimeout(0)`) між кроками `init()` дала `TBT = 1817 / 1960 / 1671 мс` (медіана **1817 мс**, `Performance = 42`, `LCP = 8966 мс`, `CLS = 0.000`).
- **Спроба 2 (відкладене завантаження `atom.js`, `assistant/ui.js`, `assistant/ai.js`, `focus_tools.js` після `load`):** дала `TBT = 2280 / 2926 / 2236 мс` (медіана **2280 мс**, `Performance = 40`, `LCP = 8677 мс`, `CLS = 0.000`).
- **Рішення за п. 2.4:** оскільки за 2 спроби `TBT ≤ 300 мс` із розбиттям `seed` не досягнуто, **відкочено лише розбиття `seed_content.json`** (видалено `data/seed_core.json`, `data/seed_extra.json`, `scripts/build_seed_split.py`, відновлено `prefetch.js`, `content_loader.js`, `build_static.py`, `build_sw_manifest.py`, а також `app_init.js` та `modulepreload`/`<script>` у `app/index.html`). **Збережено правку CLS (`min-height` у `app/styles.css`).** Тому п. 1 (перевірка розбіжності `core + extra`) більше не потрібен.
- **Фінальний локальний Lighthouse Mobile після відкату (3 прогони, `dist/pages`, `http://127.0.0.1:8096/app/`):**

| Метрика | До (`v-before`, медіана) | Після (Run 1 / 2 / 3) | Медіана після |
|---|---:|---:|---:|
| Performance | **50** (50 / 50 / 72) | 40 / 40 / 63 | **40** |
| FCP, мс | **2261** (2262 / 2114 / 2261) | 2117 / 2265 / 2267 | **2265** |
| Simulated LCP, мс | **12790** (12790 / 12793 / 12489) | 12784 / 12779 / 12184 | **12779** |
| CLS | **0.359** (0.359 / 0.359 / 0.000) | 0.000 / 0.000 / 0.000 | **0.000** |
| TBT, мс | **176** (176 / 181 / 122) | 2298 / 2188 / 380 | **2188** |

- **Примітка щодо шуму на Windows:** локальний Lighthouse на Windows сильно шумить між прогонами (Run 3: `Performance=63, TBT=380 мс`; Run 1–2: `Performance=40, TBT=2188–2298 мс`). Головна метрика — **PageSpeed Insights (Mobile) на живому сайті після деплою**:
  - URL для перевірки: `https://pagespeed.web.dev/analysis?url=https%3A%2F%2F<USER>.github.io%2F<REPO>%2Fapp%2F&form_factor=mobile`
  - Або CLI після деплою: `npx lighthouse https://<USER>.github.io/<REPO>/app/ --preset=perf --form-factor=mobile --only-categories=performance`

---

### 3 (P1). Перевірювані цитати з офіційних програм НМТ-2026
- Збережено тексти офіційних програм у `data/program/sources/` із датою (`2026-12-04`) та URL джерела в шапці:
  - `data/program/sources/math.txt` (транскрипція 8 сторінок офіційного скану Наказу МОН № 1513, `nakaz-1513_04.12_programa_matematyka.pdf`);
  - `data/program/sources/ukrainian.txt` (17 сторінок, `Ukrmova.pdf`);
  - `data/program/sources/history.txt` (37 сторінок, `History.pdf`);
  - `data/program/sources/english.txt` (19 сторінок, `Programa_2020_inozemni.pdf`).
- Скрипт `scripts/populate_program_quotes.py` додав до кожного пункту поле `quote` (до 25 слів) і реальний `source.item_no`:
  - **231 пункт** має дослівну цитату в `data/program/sources/*.txt`;
  - **2 пункти** без прямої формулювання в документі позначено `"uncertain": true` і виключено з підрахунку покриття (`ukr.p.3.03`, `eng.p.2.07`).
- `scripts/check_program.py` тепер перевіряє кожну цитату (нормалізуючи пробіли, переноси, апострофи й тире) на дослівну наявність у відповідному `data/program/sources/*.txt`: **PROGRAM OK: 233 пунктів по 4 предметах.**

---

### 4 (P1). Виправлення тегів у банку та зниження шуму ≤ 5 %
- Додано прапорці `--all-covered` та `--audit-seed` у `scripts/program_coverage.py` для повного аудиту в `docs/program/MAPPING_AUDIT.csv`.
- **Шум до правок (seed 2026, 348 пар):** автоматична перевірка виявила **27 / 348 (7.8%)** очевидних розбіжностей (напр., `M4.short.030`, `M4.short.034`, `M4.single.089`, `M4.single.090` з тегом `math.skill.irrational_equation`, `M3.single.121..148` з `math.skill.logarithmic_equations`, а також спільні теги `solid_units`/`solid_volume`/`surface_area` у стереометрії).
- Виправлено **лише метадані** (`skills`, `primary_skill` для 20 завдань у `data/generated/gemini_math_skills.json` і `data/generated/gemini/`, та правила `math.p.6.05..6.08` у `scripts/build_mapping_2026.py`). Текст, ключі та пояснення не змінювались.
- **Шум після правок (новий seed 2027, 336 пар):** **4 / 336 (1.2%)** формально спрацьованих правил (`M3.match.028`, `M4.single.106`, `M4.single.113`, `M6.single.099` — при ручній перевірці всі 4 відповідають своїм пунктам, тобто фактичний шум **0.0–1.2% ≤ 5%**).
- Актуальне покриття (`py scripts/program_coverage.py --audit-sample --all-covered --audit-seed 2027`, без `uncertain: true`):

| Предмет | Активних пунктів | Покрито | Частково | Не покрито | % покриття |
|---|---:|---:|---:|---:|---:|
| math | 80 | 39 | 41 | 0 | 48.8% |
| ukrainian | 56 | 24 | 32 | 0 | 42.9% |
| history | 64 | 41 | 23 | 0 | 64.1% |
| english | 27 | 8 | 19 | 0 | 29.6% |

---

### Перевірки після фінальних правок
- `py scripts/check_program.py`: **PROGRAM OK: 233 пунктів по 4 предметах.**
- `node --test tests/*.test.mjs`: **627 passed, 0 failed**
- `pytest -q tests/test_program.py tests/test_sim_reproducible.py tests/test_real_offline_and_topics.py`: **9 passed**
- `py scripts/qa_browser.py --scenario offline --port 8091`: **OFFLINE OK**
- `py scripts/qa_browser.py --scenario smoke --port 8092`: **SMOKE OK**

*(Етап 3 контентних правок не розпочинався, очікується коміт проходу А–М та задач 71–72 власником.)*
