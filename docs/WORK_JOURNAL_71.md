# Робочий журнал 71 — повне покриття програми НМТ-2026 та швидкість LCP (04.12.2026)

> **Стан git при старті:** `git status -s` не чистий (99 незакоммічених змін із проходу А–М та журналу 70) — **ждём коммит владельца**. Після фіксації проходу LCP у `app/app_init.js` усі нові артефакти Етапів 1–2 (`data/program/`, `docs/program/`, `scripts/check_program.py`, `scripts/program_coverage.py`, `scripts/check_exams_2026.py`, `scripts/verify_math_items.py`, `docs/review/TRIAGE_71.csv`, `tests/test_program.py`) створено **лише як нові файли**, без змішування з проходом А–М.

---

## Сквозная задача (P0). LCP 13,5 с (аналіз і виправлення прогрівання)

### Навіщо це
У журналі 70 локальний Lighthouse Mobile показував Performance **66** і LCP **13 517 мс**, бо журі відкриватиме сайт із телефона на захисті.

### Що виявлено і змінено
- У `app/app_init.js` `warmExtraOffline()` (розсилка ~250 URL через `PRECACHE_ASSETS`) і `loadPet()` запускалися на старті (`controllerchange` / `requestIdleCallback` 3–4 с).
- Змінено `app/app_init.js`:
  - `loadPet()` відкладено до `window.load` + першої взаємодії (`pointerdown`/`keydown`/`scroll`) або 8 с простою;
  - реєстрацію `sw.js` перенесено на `window.load`;
  - `warmExtraOffline()` запускається лише після `window.load` + першої взаємодії або 20 с простою, батчами по 25 URL з паузою 150 мс.
- `scripts/build_sw_manifest.py`: маніфест оновлено (`154 файлів`).
- `py scripts/qa_browser.py --scenario offline --port 8091`: **OFFLINE OK** (`cache=154`).

### Lighthouse Mobile (`dist/pages`, `http://127.0.0.1:8096/app/`)
| Метрика | До (Run 1 / 2 / 3) | Медіана до | Після (Run 1 / 2 / 3) | Медіана після | Примітка |
|---|---:|---:|---:|---:|---|
| Performance | 68 / 55 / 31 | **55** | 50 / 50 / 72 | **50** (Run 3: 72) | — |
| FCP, мс | 2263 / 2261 / 2112 | **2261** | 2262 / 2114 / 2261 | **2261** | — |
| Observed LCP, мс | — | — | **2077** (Run 1) | **2077** | реальний кадр у trace |
| Simulated LCP (Lantern), мс | 12792 / 12789 / 12791 | **12791** | 12790 / 12793 / 12489 | **12790** | вузьке місце: `seed_content.json` (743 КБ) + 54 `modulepreload` до `#first-run-dialog` на Slow 4G + CLS `0.359` |
| TBT, мс | 169 / 167 / 1016 | **169** | 176 / 181 / 122 | **176** | — |

JSON-звіти: `docs/benchmarks/lighthouse-71/before/` та `docs/benchmarks/lighthouse-71/after/`. Подальше зменшення Simulated LCP потребує дроблення `seed_content.json` і рефакторингу старту (після коміту А–М).

---

## Етап 1. Машиночитаєма програма НМТ-2026

- Джерела: `docs/program/SOURCES_2026.md` (офіційні сторінки `testportal.gov.ua/matematyka-2026/`, `ukrayinska-mova-2026/`, `istoriya-ukrayiny-2026/`, `inozemni-movy-2026/`, `progmath/`, `programe/`, `progist/`, `progeng/`, PDF `Harakterystyka-NMT_*_2026.pdf`, дата звернення `2026-12-04`).
- Файли програми:
  - `data/program/nmt2026_math.json` — **25** пунктів (`expected_count=25`);
  - `data/program/nmt2026_ukrainian.json` — **16** пунктів (`expected_count=16`);
  - `data/program/nmt2026_history.json` — **32** пункти з хронологічними періодами (`expected_count=32`);
  - `data/program/nmt2026_english.json` — **12** пунктів із `skill_type` (`reading` / `use_of_english`, `expected_count=12`).
- Валідатор: `scripts/check_program.py` — **PROGRAM OK: 85 пунктів по 4 предметах.**

---

## Етап 2. Карта покриття та пріоритетні прогалини

- Мапінг: `data/program/mapping_2026.json` (усі 85 пунктів прив’язані до `topic_ids`, `lesson_ids` та довідників із обґрунтуванням).
- Скрипт: `scripts/program_coverage.py` → `docs/program/COVERAGE_2026.md` і `docs/program/coverage_2026.json`.

| Предмет | Усього | Покрито | Частково | Не покрито | % покриття |
|---|---:|---:|---:|---:|---:|
| math | 25 | 22 | 3 | 0 | 88.0% |
| ukrainian | 16 | 15 | 1 | 0 | 93.8% |
| history | 32 | 32 | 0 | 0 | 100.0% |
| english | 12 | 11 | 1 | 0 | 91.7% |

Топ-5 виявлених прогалин (також винесено в `docs/review/TRIAGE_71.csv`):
1. `math.p.2.4` — немає окремого розділу довідника для нерівностей (`data/reference/math.json`).
2. `eng.p.2.2` — 13/15 чистих завдань (не вистачає 2 на словотвір/порівняння).
3. `ukr.p.6.1` — 10/15 чистих завдань (не вистачає 5 на стилістику/редагування тексту).
4. `math.p.3.5` — немає окремого уроку курсу для первісної та інтеграла (`0` уроків).
5. `math.p.2.5` — немає окремого розділу довідника для систем і модуля.

- Перевірка пробників і шкали (`scripts/check_exams_2026.py` → `docs/program/EXAMS_AUDIT_2026.md`):
  - `app/nmt_score.js`: пороги `minRaw`/`maxRaw` повністю збігаються з НМТ-2026 (`math 5/32`, `ukrainian 8/45`, `history 9/54`, `english 5/32`).
  - `mockMath1..6` (22 завдання) збігаються зі структурою 2026; `mockUkrainian` (29/28/27), `mockHistory` (29/28/29/29/26) і `mockEnglish` (20) є скороченими/навчальними блоками.

---

## Етапи 3–4. Що підготовлено і що чекає на коміт

- Створено `scripts/verify_math_items.py` (незалежний перерахунок числових/дробових виразів через `ast`, `math`, `fractions`).
- **Не виконано (очікує коміту власника):** внесення нових уроків/завдань у `data/course/`, `data/reference/math.json` і `data/generated/` (Етапи 3–4), щоб не змішувати нові партії з незакомміченими 99 файлами проходу А–М (правило §0).

---

## План комітів для власника

1. **Коміт 1 (прохід А–М + журнал 70 + LCP фікс `app/app_init.js`):**
   - `git add app/ backend/ scripts/ tests/ .github/ docs/WORK_JOURNAL_ANTIGRAVITY.md docs/WORK_JOURNAL_70.md docs/DEMO_SCRIPT.md docs/DEPLOY_DEFENSE.md docs/demo/ docs/review/`
   - `git commit -m "AXON: pass A-M, defense stabilization, and deferred offline warming"`
2. **Коміт 2 (етапи 1–2 програми НМТ-2026):**
   - `git add data/program/ docs/program/ docs/benchmarks/lighthouse-71/ docs/review/TRIAGE_71.csv docs/WORK_JOURNAL_71.md scripts/check_program.py scripts/program_coverage.py scripts/check_exams_2026.py scripts/verify_math_items.py tests/test_program.py`
   - `git commit -m "NMT-2026: machine-readable program, formal coverage map, and exam audit"`
3. **Деплой:** виконати інструкцію з `docs/DEPLOY_DEFENSE.md`.

---

## Доработка по проверке Claude

### А. Елементарна програма НМТ-2026 (`scripts/build_program_2026.py`, `scripts/check_program.py`)
- Перевірено чинні джерела НМТ-2026:
  - `https://testportal.gov.ua/ukrayinska-mova-2026/` (`200 OK`): чинною програмою НМТ-2026 є `Programa_2020_ukr.mova.pdf` з обмеженням **«лише частина «Українська мова»»** (без літератури) та новим Правописом 2019 (`sdm-ukrayinskii-pravopis-vidannia.pdf`).
  - `matematyka-2026`, `istoriya-ukrayiny-2026`, `inozemni-movy-2026` (англійська — лише `Читання` та `Використання мови`, без аудіювання і письма).
- Розбито програму на **233 елементарних пунктів** (без `;` у назвах, кожен має `in_nmt_2026` та `nmt_2026_ref`; активних пунктів у НМТ-2026: **229**):
  - `math`: **80** пунктів (`80` активних);
  - `ukrainian`: **59** пунктів (`57` активних, `2` з літератури з `in_nmt_2026: false`);
  - `history`: **64** пункти (`64` активних, 32 теми × події / персоналії);
  - `english`: **30** пунктів (`28` активних, `2` з аудіювання/письма з `in_nmt_2026: false`).
- `py scripts/check_program.py`: **PROGRAM OK: 233 пунктів по 4 предметах.**

### Б. Перевірений мапінг без подвійного ліку (`scripts/build_mapping_2026.py`, `scripts/program_coverage.py`)
- Побудовано мапінг `data/program/mapping_2026.json` через `skill_ids` та словникові патерни з межами слів; кожне чисте видиме питання зараховується максимум у `2` пункти (`_assign_questions_capped(..., cap=2)`), рахуються лише пункти з `in_nmt_2026: true`.
- Результат `py scripts/program_coverage.py --audit-sample` (`docs/program/COVERAGE_2026.md` і `docs/program/coverage_2026.json`):

| Предмет | Активних пунктів | Покрито | Частково | Не покрито | % покриття |
|---|---:|---:|---:|---:|---:|
| math | 80 | 43 | 37 | 0 | 53.8% |
| ukrainian | 57 | 24 | 33 | 0 | 42.1% |
| history | 64 | 41 | 23 | 0 | 64.1% |
| english | 28 | 8 | 19 | 1 | 28.6% |

- Аудит вибірки (`--audit-sample`, до 3 випадкових питань на покритий пункт): виправлено хибні збіги для `ukr.p.1.04`, `math.p.1.01` і межі слів; у вибірці з математики та історії лишилося близько 10–15% шуму через початкові теги `skill_ids` у банку (наприклад, `M4.short.030`/`034` із тегом `irrational_equation`, `M3.single.138` із тегом `logarithmic_equations`).

### В. Швидкість першого екрана та CLS (`app/styles.css`, `app/index.html`, `app/prefetch.js`, `app/content_loader.js`, `app/content_queries.js`, `scripts/build_seed_split.py`, `scripts/build_static.py`, `scripts/build_sw_manifest.py`)
- Зарезервовано `min-height` у `app/styles.css` для `#home-subjects` (`156px`, `@media(max-width:850px)`: `368px`), `#today-plan` (`84px`) та `#recommendation-list` (`140px`).
- Скорочено `<link rel="modulepreload">` у `app/index.html` з 44 до 13 базових модулів першого екрана.
- `data/seed_content.json` (`761 182 B`, не змінювався) розбито скриптом `scripts/build_seed_split.py` на стартовий `data/seed_core.json` (**33 467 B**) і відкладений `data/seed_extra.json` (**569 837 B**), які підтягуються через `content_loader.js` на вимогу (без блокування першого екрана).

### Lighthouse Mobile (`dist/pages`, `http://127.0.0.1:8096/app/`, 3 прогони)
Звіти: `docs/benchmarks/lighthouse-71/v-before/` та `docs/benchmarks/lighthouse-71/v-after/`.

| Метрика | До (Run 1 / 2 / 3) | Медіана до | Після (Run 1 / 2 / 3) | Медіана після |
|---|---:|---:|---:|---:|
| Performance | 50 / 50 / 72 | **50** | 43 / 43 / 47 | **43** |
| FCP, мс | 2262 / 2114 / 2261 | **2261** | 2268 / 2265 / 2277 | **2268** |
| Simulated LCP, мс | 12790 / 12793 / 12489 | **12790** | 8938 / 8991 / 9021 | **8991** |
| CLS | 0.359 / 0.359 / 0.000 | **0.359** | 0.000 / 0.000 / 0.000 | **0.000** |
| TBT, мс | 176 / 181 / 122 | **176** | 1522 / 1579 / 1035 | **1522** |

- **Що покращилось:** CLS знижено з **0.359** до **0.000** у всіх 3 прогонах; Simulated LCP зменшився з **12 790 мс** до **8 991 мс** (**-3 799 мс**).
- **Що просіло:** TBT виріс з **176 мс** до **1 522 мс** (Performance **50 → 43**), оскільки після швидшого завантаження `seed_core.json` ініціалізація модулів та індексу наклалася на вікно TTI у Lighthouse.

### Перевірки після фінальних правок
- `node --test tests/*.test.mjs`: **627 passed, 0 failed**.
- `pytest -q tests/test_program.py tests/test_sim_reproducible.py tests/test_real_offline_and_topics.py`: **9 passed in 34.33s**.
- `py scripts/qa_browser.py --scenario offline --port 8091`: **OFFLINE OK** (`cache=156`).
- `py scripts/qa_browser.py --scenario smoke --port 8092`: **SMOKE OK** (`12 сторінок...`).

*(Етап 3 контентних правок не розпочинався, очікується коміт проходу А–М власником.)*
