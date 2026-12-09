# Робочий журнал 70 — стабілізація AXON до здачі та захисту МАН (03.12.2026)

Виконано за `AGENTS.md` та `docs/GEMINI_SENIOR_PROMPT_DEFENSE.md` (етапи 1–6). Нічого не закоммічено й не запушено.

---

## Етап 1 (P0). Ревізія незакоммічених змін А–М і регресії

### 1.1. Перевірка заморозки дослідження
Команда:
```powershell
git diff --stat -- scripts/simulate.py scripts/fit_bkt.py scripts/bkt_research.py scripts/evaluate_recommenders.py scripts/research_*.py docs/research app/recommenders.js app/core/bkt.js data/seed_content.json
```
- Змінено **лише** `app/recommenders.js` (`+22/-6`): додано `ALLOWED_UI_MODES`, синхронні `isTopicMasteredFromRows()` / `isTopicMastered()` та оновлено `masteryReviewStatusFromRows()`.
- Стратегія `root_frontier`, `ALLOWED_RESEARCH_MODES`, `DEFAULT_RECOMMENDER` у `app/core/bkt.js`, `data/seed_content.json` (`bkt-v0-assumed`), усі скрипти `scripts/*` та `docs/research/**` **не змінювалися**.

### 1.2. Відтворюваність (SHA-256)
Перевірено збіг SHA-256 з `docs/research/REPRODUCE.md`:
- `docs/research/protocol-v3.1/results.json`: `f002eb22d50ec95eb80d9a081b83a38fbf099ac128f70b79b663038b71956828` — **збігається**
- `docs/research/bkt-fit/results.json`: `b662d931da9c47e6afe9f85ad31370b7567f52d31a5a0e211971054cae8a83c5` — **збігається**
- `docs/research/graph-sensitivity/results.json`: `de57eb810a12edfcda88ab8209714c1c7b87a8641831bb6b17461f832c734eb0` — **збігається**
- `docs/research/real-assistments/results_r2_extended.json`: `e0308e9c770ba1a13e0d8e7805a398c5eac1e6b67ef2a969a7857e9a0645ec4c` — **збігається**
- `docs/research/real-offline/results.json`: `7139c47bd7ee3c0c91b4adb4f973e1374c5afb42d4e02c06554067c8ac68a403` — **збігається**
- `docs/research/root-frontier/results_topics.json`: `e64d3de706a2e0b1b8577d7cbe3235e088cef29c4f7751d39e548d0d29dda975` — **збігається**
- `py -m pytest -q tests/test_sim_reproducible.py tests/test_real_offline_and_topics.py`: **5 passed**.

### 1.3. Ревізія проходу А–М (таблиця файлів)

| Файли | Розділ А–М | Навіщо змінено | Вердикт |
|---|---|---|---|
| `scripts/build_pages.py`, `tests/test_build_pages.py`, `app/assistant/ai.js`, `tests/ai_helper.test.mjs`, `app/views/progress.js`, `app/core/backup.js`, `app/index.html`, `app/teacher.html`, `app/email_auth.js` | А (LOW-1..6) | Декодування JWT у збірці, захист ліміту AI (`sessionOnly`), безпечне приведення `Number(...)` в історії іспитів, звуження CSP, очищення простроченої сесії | **Залишити** |
| `app/core/backup.js`, `app/app_backup_flow.js`, `app/email_auth.js`, `tests/cloud_sync_merge.test.mjs` | Б (злиття) | Діалог злиття локального та хмарного прогресу (`askSyncChoice`, `mergeBackups`) | **Залишити** |
| `app/recommenders.js`, `backend/app/recommenders.py`, `app/views/knowledge_map.js`, `app/views/dashboard.js`, `app/app.js`, `tests/model.test.mjs`, `tests/core_refactor.test.mjs`, `tests/test_backend.py` | В (чесне «засвоєно») | Критерій засвоєння (`n >= 4`, `p >= 0.8`, 4/5 останніх, 2 поспіль) | **Залишити** |
| `app/quiz.js`, `app/feedback.js`, `app/placement.js`, `app/placement_ui.js`, `app/views/dashboard.js` | Г (`nextStep`) | Приховування підказок у діагностиці, єдина `nextStep()` | **Залишити** |
| `app/course.js`, `app/app.js`, `tests/course_sync.test.mjs` | Д (міні-тести) | Оновлення BKT після міні-тестів курсу (`mode: 'course'`) | **Залишити** |
| `app/styles.css`, `app/ui/polish.css`, `app/app_navigation.js`, `app/app_onboarding.js`, `app/app_events_*.js`, `app/app_exam.js`, `app/app_practice_flow.js`, `app/app_state.js`, `app/dom.js`, `app/views/error_log.js` | Е (UX 375 px) | Липка смуга читання, `#/exam-library`, мобільний онбординг, «Розв’язати ще раз» | **Виправлено** (`app/app_exam.js`: додано `ctx.navigate('practice')` у `begin()`, бо запуск тесту з `#/exam-library` лишав користувача на старій сторінці) |
| `.github/workflows/pages.yml` | Ж (CI) | Повна перевірка контенту й `check_all.py` перед деплоєм | **Залишити** |
| `scripts/build_sw_manifest.py`, `app/sw.js`, `app/prefetch.js`, `app/appearance.js`, `app/math_render.js`, `tests/sw.test.mjs` | З (офлайн/швидкість) | Скорочення прекешу з 469 до 137 файлів зламало `qa_browser.py --scenario offline` (відсутні шрифти `Inter`/`Literata` і `math_items.json`), а також офлайн-відкриття уроків курсу й мовних пробників | **Виправлено** (деталі нижче) |
| `scripts/check_content.py`, `scripts/audit_content.py`, `scripts/audit_course.py`, `scripts/content_rules.py`, `scripts/shuffle_course_keys.py`, `scripts/import_review.py`, `tests/fixtures/official_keys.json`, `tests/test_official_keys.py`, `tests/test_content_tools.py` | И (аудит) | Інструменти перевірки контенту й імпорту рішень учителя | **Залишити** |
| `scripts/build_teacher_review.py`, `docs/review/*` | К (пакет учителю) | Черги на вичитку по 4 предметах | **Залишити** |
| `app/assistant/pets/*.json`, `app/assistant/pets/pet.js` | Л (JSON-вихованці) | Переведення спрайтів у JSON для зменшення прекешу | **Залишити** |
| `docs/TASK_QUEUE.md`, `docs/CODEX_CONTEXT.md`, `docs/PRIVACY.md`, `docs/WORK_JOURNAL_ANTIGRAVITY.md` | М (доки) | Синхронізація документації | **Залишити** |

### 1.4. Знайдені та виправлені регресії офлайну й навігації
1. **`qa_browser.py --scenario offline` падав** через відсутність `Inter`/`Literata` (`.woff2`) та `data/generated/math_items.json` у прекеші.
   - **Виправлення (`scripts/build_sw_manifest.py`):** повернуто в прекеш `vendor/fonts/{inter,literata}/*.woff2`, `data/generated/math_items.json`, `data/reference/*.json`, `data/course/index.json` та `data/course/*/syllabus.json` (разом **154 файли**).
2. **Уроки курсу та мовні пробники не відкривалися офлайн після першого візиту:**
   - **`app/app_init.js`:** додано фонове прогрівання (`warmExtraOffline`) у `requestIdleCallback` після першого запуску: офіційні банки `english`/`ukrainian`/`history`, маніфести/банки `gemini`/`vektor1` та всі уроки `data/course/index.json` батчами через `PRECACHE_ASSETS`.
   - **`app/sw.js`:** `PRECACHE_ASSETS` пропускає вже закешовані файли і качає в 6 потоків; запити `/data/course/` обслуговуються cache-first із версійного кешу (щоб офлайн відкриття курсу не чекало TCP-таймаутів на 50 уроках).
   - **`app/course.js`:** `getLesson()` обгорнуто в `try/catch`, щоб один відсутній урок не скидав увесь `syllabus`.
   - **`app/app_exam.js`:** у `begin()` додано `ctx.navigate('practice')`, щоб запуск пробника з `#/exam-library` переводив на екран тестування.
3. **Браузерні перевірки (Firefox, 1440×900 та 375×812, світла/темна теми):**
   - Знімки збережено в `docs/screens/defense-check/`.
   - Офлайн-сценарій після зупинки сервера: **урок історії (`OFFLINE HISTORY LESSON OK: True`), англійський пробник (`OFFLINE ENGLISH MOCK CLICKED: True LOADED: True`, `official-nmt26-english-01`), довідник (`OFFLINE REFERENCE OK: True`) — 0 помилок консолі**.
   - `py scripts/qa_browser.py --scenario offline --port 8091`: **OFFLINE OK** (`cache=156`).

---

## Етап 2 (P0). Порівняння живого сайту та інструкція деплою

- Перевірено `https://sazexs888.github.io/AXON/app/` проти `dist/pages/app/`:
  - Живий `AXON` має задачі 65–69 (`root_frontier`, акаунт 12 слів, `content_version: 2026-11-10.70`), але **не має** правок проходу А–М (`ALLOWED_UI_MODES: False`, відсутні кнопки «Увійти / Реєстрація» у шапці, старий `sw.js` `h0ccf442a4ed6`).
  - `/docs/OWNER_NOTES.md` на живому `AXON` повертає 404.
- Створено **`docs/DEPLOY_DEFENSE.md`**: Варіант А (рекомендований — викладка `dist/pages` у `Sazexs888/AXON`), Варіант Б (редирект), ризик спільного Supabase для пілоту, покроковий чек-лист після деплою. Нічого не публікувалося.

---

## Етап 3 (P1). Готовність до демонстрації на захисті

1. **`docs/DEMO_SCRIPT.md`**: сценарій на 5–7 хвилин (вхідна перевірка → карта знань → `root_frontier` → урок і міні-тест → пробний НМТ → офлайн-перезавантаження) із запасними шляхами для кожного кроку.
2. **`scripts/make_demo_backup.py` → `docs/demo/demo_backup.json`**: детермінований профіль (`seed=2026`, 60 відповідей з математики, формат `vektor-progress` v2).
   - Тест `tests/demo_backup.test.mjs`: `validateBackup` **OK**, 4 освоєні теми (`math.numbers`, `math.linear_equations`, `math.geometry`, `math.functions`), 3 слабкі теми (`math.powers_roots`, `math.exponential_logarithmic`, `math.quadratic_equations`), `dashboardRecommendations('root_frontier', ...)` першим рекомендує **`math.powers_roots`**.
3. **Пілот на живому сайті (`?pilot=1`):** не виконувався без участі власника (перевірка рядків у Supabase **потребує власника**).

---

## Етап 4 (P1). Контент: механічні дефекти та вибірка

1. Перевірено **7 662 видимих завдань** скриптами `find_item_defects.py` (163 прапорці: 75 `match-overlap`, 72 `wo-template`, 13 `key-gloss`, 2 `count-reveal`, 1 `remark`), `check_content.py` (0 помилок), `audit_content.py` (0 помилок), `audit_course.py` (186 уроків, 0 помилок, 45 попереджень) та окремим сканером механічних дефектів (дублі варіантів, порожні поля, ключ поза діапазоном, невідповідність `len(wrong_options)`, непарні `$`): **0 механічних дефектів**.
2. Усі не-механічні підозри (289 рядків) винесено в **`docs/review/TRIAGE_70.csv`** для предметної вичитки вчителем.
3. Повторено випадкову вибірку по 10 завдань на предмет (**40 завдань**, `seed=7070`): механічних вад не виявлено; змістовна перевірка предметних фактів потребує вчителя.

---

## Етап 5 (P1). Швидкість першого запуску (Lighthouse Mobile)

Локальні заміри на `dist/pages` (`http://127.0.0.1:8096/app/`, Chrome headless mobile):
- **Run 1:** Performance = **66**, LCP = 13 967 ms, TBT = 231 ms (`docs/benchmarks/lighthouse-defense/run_1.json`)
- **Run 2:** Performance = **64**, LCP = 12 787 ms, TBT = 316 ms (`docs/benchmarks/lighthouse-defense/run_2.json`)
- **Run 3:** Performance = **66**, LCP = 13 517 ms, TBT = 256 ms (`docs/benchmarks/lighthouse-defense/run_3.json`)
- **Медіана:** Performance = **66**, LCP = **13 517 ms**, TBT = **256 ms**.
- Додаткові агресивні зміни рендерингу не вносилися, щоб не ризикувати офлайн-сценарієм перед заморозкою.

---

## Етап 6 (P2). Хвости безпеки (`SECURITY_AUDIT.md`)

- Перевірено LOW-пункти з `SECURITY_AUDIT.md`:
  - `LOW-1` (`app/assistant/ai.js`, `tests/ai_helper.test.mjs`), `LOW-2` (`app/views/progress.js`, `app/core/backup.js`), `LOW-3` (`app/index.html`, `app/teacher.html` CSP), `LOW-5` (`scripts/build_pages.py`, `tests/test_build_pages.py`), `LOW-6` (`app/email_auth.js`) — уже закриті та покриті тестами.
  - `LOW-4` (`backend/app/main.py`) — демо-бэкенд не розгорнуто і не використовується клієнтом.

---

## План логічних комітів (для власника)

1. **`fix(security): harden CSP, AI daily limit, numeric coercion and build JWT checks`**
   - `app/assistant/ai.js`, `app/views/progress.js`, `app/core/backup.js`, `app/index.html`, `app/teacher.html`, `app/email_auth.js`, `scripts/build_pages.py`, `tests/ai_helper.test.mjs`, `tests/test_build_pages.py`, `docs/PRIVACY.md`
2. **`feat(sync): add cloud account progress merge dialog and backup validator`**
   - `app/app_backup_flow.js`, `app/core/backup.js`, `app/email_auth.js`, `tests/cloud_sync_merge.test.mjs`
3. **`feat(bkt): honest topic mastery, unified nextStep and course mini-test sync`**
   - `app/recommenders.js`, `backend/app/recommenders.py`, `app/views/knowledge_map.js`, `app/views/dashboard.js`, `app/app.js`, `app/quiz.js`, `app/feedback.js`, `app/placement.js`, `app/placement_ui.js`, `app/course.js`, `tests/model.test.mjs`, `tests/core_refactor.test.mjs`, `tests/course_sync.test.mjs`, `tests/test_backend.py`
4. **`feat(ux): mobile 375px layout, exam library navigation and error log improvements`**
   - `app/styles.css`, `app/ui/polish.css`, `app/app_navigation.js`, `app/app_onboarding.js`, `app/app_events_delegated.js`, `app/app_events_settings.js`, `app/app_events_study.js`, `app/app_exam.js`, `app/app_practice_flow.js`, `app/app_practice_start.js`, `app/app_state.js`, `app/dom.js`, `app/views/error_log.js`, `tests/error_log_view.test.mjs`
5. **`perf(offline): JSON pets, lean precache with background warming and course offline fix`**
   - `app/assistant/pets/*.json`, `app/assistant/pets/pet.js` (+ видалення `app/assistant/pets/*.js`), `scripts/build_sw_manifest.py`, `app/sw.js`, `app/app_init.js`, `app/course.js`, `app/prefetch.js`, `app/appearance.js`, `app/math_render.js`, `tests/sw.test.mjs`
6. **`chore(ci,content): Pages CI checks, content audit rules and teacher review packet`**
   - `.github/workflows/pages.yml`, `scripts/audit_content.py`, `scripts/audit_course.py`, `scripts/check_content.py`, `scripts/content_rules.py`, `scripts/shuffle_course_keys.py`, `scripts/import_review.py`, `scripts/build_teacher_review.py`, `scripts/build_static.py`, `scripts/qa_browser.py`, `tests/fixtures/official_keys.json`, `tests/test_official_keys.py`, `tests/test_content_tools.py`, `docs/review/*`
7. **`docs(defense): deploy guide, demo script, deterministic demo backup and journal 70`**
   - `docs/DEPLOY_DEFENSE.md`, `docs/DEMO_SCRIPT.md`, `scripts/make_demo_backup.py`, `docs/demo/demo_backup.json`, `tests/demo_backup.test.mjs`, `docs/benchmarks/lighthouse-defense/*`, `docs/screens/defense-check/*`, `docs/WORK_JOURNAL_70.md`, `docs/TASK_QUEUE.md`, `docs/CODEX_CONTEXT.md`, `docs/WORK_JOURNAL_ANTIGRAVITY.md`

---

## Короткий список дій для власника (потрібна людина)

1. **Закоммітити й запушити** за планом вище; викласти фінальну збірку в `Sazexs888/AXON` за інструкцією **`docs/DEPLOY_DEFENSE.md`** (щоб `https://sazexs888.github.io/AXON/app/` з роботи МАН показував актуальну версію).
2. **Перевірити на фізичному телефоні** головну, урок курсу, пробний НМТ та офлайн-режим після деплою.
3. **Провести живий пілот із друзями** (`?pilot=1`) і підтвердити рядки в Supabase.
4. **Передати вчителю пакет `docs/review/`** (включно з `docs/review/TRIAGE_70.csv`).
5. **Заповнити `avtor.json`** / анкету автора та узгодити з науковим керівником.

---

## Фінальні перевірки

- `py scripts/build_sw_manifest.py --check`: **OK (154 файли)**
- `node --test tests/*.test.mjs`: **627/627 pass, 0 fail** (включно з новим `tests/demo_backup.test.mjs`)
- `py scripts/qa_browser.py --scenario offline --port 8091`: **OFFLINE OK (`cache=156`)**
- `py scripts/check_all.py --skip-simulation`: пройдено на етапі 1 (**OK**, exit 0)
