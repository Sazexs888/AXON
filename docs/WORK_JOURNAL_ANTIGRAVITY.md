# Журнал Antigravity (02.12.2026)

## Що зроблено

1. **Візуальні завдання власника:**
   - У правому верхньому куті для гостей додано кнопки **«Увійти»** та **«Реєстрація»** (`app/index.html`, `app/email_auth.js`, `app/ui/polish.css`), а `.top-avatar` показується після входу.
   - У лівому нижньому куті над карткою «Мій профіль» додано кнопку з шестернею **«Налаштування»** (`.settings-gear-link`), яка відкриває вкладку «Вигляд» (`#settings-tab-look`).
   - Реалізовано завантаження власних фото для аватара й фону зі стисненням на клієнті (`app/media_prefs.js`, `app/appearance.js`, `app/app_events_settings.js`, `app/ui/polish.css`), окремим зберіганням у `localStorage` (`vektor-custom-avatar`, `vektor-custom-bg`, `vektor-custom-bg-dim`) та регулюванням затемнення.

2. **Фаза 1 (P0) — Анонімна телеметрія та вихід (`docs/GEMINI_PROMPT_FIX.md` + `docs/ANTIGRAVITY_SENIOR_PROMPT.md` §1.1, §1.5):**
   - Прибрано надсилання `p_display_name` у `app/telemetry.js` і підстановку імені з email у `app/email_auth.js`; при виході додано відкликання токена через `POST /auth/v1/logout`.
   - Кабінет учителя (`app/teacher.html`, `app/teacher/teacher_cloud.js`) показує лише анонімний `student_id` через `textContent` (без імені та колонки «Імʼя» у CSV).
   - Оновлено `docs/PRIVACY.md` і додано тести в `tests/telemetry.test.mjs`.

3. **Фаза 5.1 — Прискорення Python-тестів (`docs/GEMINI_PROMPT_FIX.md` + `docs/ANTIGRAVITY_SENIOR_PROMPT.md` §5.1):**
   - У `scripts/audit_content.py` та `scripts/check_official_languages.py` додано `_fast_ratio` (`real_quick_ratio` / `quick_ratio` перед `.ratio()`).
   - У `tests/test_backend.py` (`ContentTests`) кешовано аудит `seed` у `setUpClass`, синтетичні мутації переведено на `_scoped_content(...)`, прибрано дубль `test_review_packet_matches_content`.
   - У `tests/test_generator.py` винесено список `misconceptions` за цикл і зменшено прогін із 200 до 60 сідів на шаблон (з коментарем-причиною).

## Докази (перевірки)
- `py scripts/build_sw_manifest.py`: оновлено прекеш `app/sw.js` (469 файлів).
- `py scripts/check_all.py --skip-simulation`: **exit 0**, усі перевірки **OK** (`Python tests: OK 162.2s`, `Node tests: OK 4.0s`, `HMT baseline: SKIP`).
- `node --test tests/*.test.mjs`: **619/619 pass, 0 fail** (включно з `tests/security_sql.test.mjs`).
- Браузерна перевірка (ПК `1440×900` і телефон `375×812`): кнопки «Увійти / Реєстрація», шестерня на вкладку «Вигляд» та завантаження фото перевірені (**PASS**).

## Що не зроблено / наступні кроки
- Решта пунктів із `docs/ANTIGRAVITY_SENIOR_PROMPT.md` (Фази 1.7, 2, 3, 4, 6, 7) не виконувалися в цьому проході.
- Нічого не закоммічено й не опубліковано (`git push` не виконувався).


---

## Прохід А–Д (P0, за `docs/ANTIGRAVITY_PLAN_A_Z.md`)

### Розділ А — Хвости безпеки (LOW-1..6)
- `scripts/build_pages.py`: `verify_pages()` декодує всі JWT у збірці й падає, якщо `role != "anon"`, а також перевіряє заборонені префікси ключів (`FORBIDDEN_KEY_MARKERS`). Додано тест у `tests/test_build_pages.py`.
- `app/assistant/ai.js`, `app/index.html`: модель за замовчуванням змінено на `claude-haiku-5-5`, додано lock `inFlight`, інкремент денного лічильника до `fetch` з відкатом при помилці, а також чекбокс «Лише на цю сесію» (`#ai-session-only`, `sessionStorage`). Додано `tests/ai_helper.test.mjs`.
- `app/views/progress.js`, `app/core/backup.js`: безпечне приведення `Number(row.score) || 0` та валідація `isValidExamRow`.
- `app/index.html`, `app/teacher.html`: звужено CSP `connect-src` до `https://pljvqefqwiqkhwtcwgsu.supabase.co`, додано `base-uri 'none'; form-action 'self'; object-src 'none'`.
- `app/email_auth.js`: при помилці `ensureFreshToken()` сесія очищується з повідомленням `«Сесія застаріла — увійди ще раз.»`.

### Розділ Б — Діалог злиття при вході в хмарний акаунт
- `app/core/backup.js`: `compareProgressStates()` і `mergeBackups()` (злиття `attempts` за `id` без дублів, об’єднання закладок, історії іспитів, прогресу курсу, карток і словника).
- `app/app_backup_flow.js`, `app/email_auth.js`: модальний `<dialog>` `askSyncChoice()` із трьома діями («Об’єднати», «Залишити на пристрої», «Завантажити з хмари»). Додано `tests/cloud_sync_merge.test.mjs`.

### Розділ В — Чесне «засвоєно»
- `app/recommenders.js`, `backend/app/recommenders.py`: синхронні `isTopicMasteredFromRows` / `isTopicMastered` (`n >= 4`, `p >= 0.8`, точність >= 0.6 при `n >= 5`, >= 4 з останніх 5, 2 останні поспіль правильні). Підключено до `knowledge_map.js`, `dashboard.js`, `app.js`.
- Оновлено тести у `tests/model.test.mjs`, `tests/core_refactor.test.mjs`, `tests/test_backend.py`.

### Розділ Г — Єдина `nextStep` і чесна діагностика
- `app/quiz.js`, `app/app.js`: у режимі `placementMode` приховано підказку та детальний розбір до завершення перевірки.
- `app/feedback.js`: прибрано `0 загалом` одразу після першої помилки.
- `app/placement.js`, `app/placement_ui.js`: до 7 тем × 2 завдання (макс. 14), «замало даних» при `< 2` спостережень, розбір помилок на екрані результату.
- `app/views/dashboard.js`: єдина `nextStep()`, підрахунок унікальних питань у дельті діагностики, виключення діагностики з «сьогодні виконано».

### Розділ Д — Міні-тести курсу в моделі знань
- `app/recommenders.js`: додано `ALLOWED_UI_MODES` з `'course'` без зміни `ALLOWED_RESEARCH_MODES`.
- `app/course.js`, `app/app.js`: запис відповідей міні-тесту з `mode: 'course'` через `recordAnswer`; кнопка «Позначити урок пройденим» (`canCompleteLesson`) розблоковується лише при `>= 80%`. Додано `tests/course_sync.test.mjs`.

### Докази P0
- `node --test tests/*.test.mjs`: **626/626 pass, 0 fail**.
- `pytest tests/test_backend.py -k test_mastered_topic_review_schedule -q`: **1 passed**.
- `node --check app/quiz.js`: **OK**.


---

## Прохід Е–З (P1, за `docs/ANTIGRAVITY_PLAN_A_Z.md`)

### Розділ Е — Мобільний UX 375 px
- `app/course.js`, `app/styles.css`: липка смуга читання (`.course-read-progress` з `transform: scaleX`), зміст уроку (`.course-toc`), кнопка «До перевірки ↓» та збереження позиції прокрутки.
- `app/index.html`, `app/ui/polish.css`: пошук перенесено у верхню шапку (`.top-search-btn`), у нижньому меню замінено «Пошук» на «Курс»; приховано `.streak-pill` у шапці на `<=520px` для всіх 5 стилів інтерфейсу (`body .topbar .streak-pill`), збільшено ціль кнопки ока пароля `.auth-eye-btn` до `44×44`.
- `app/index.html`, `app/app_state.js`, `app/app_navigation.js`, `app/app_events_study.js`, `app/app_exam.js`, `app/app_practice_flow.js`, `app/dom.js`: бібліотеку пробних винесено в окремий маршрут `#/exam-library`, 52 навчальні добірки отримали назви за темами замість `Добірка 01`, підсумок практики винесено в окремий екран (`.is-session-result`), «балів» у практиці замінено на «правильних відповідей», скорочені варіанти (`mockUkrainian3`, `mockHistory5`) позначено як `скорочений варіант` без перерахунку в 100–200.
- `app/views/error_log.js`, `app/app_events_delegated.js`: причина помилки підтягується з дистрактора (`wrong_options`), скидання фільтра тем при зміні предмета, «Розв’язати ще раз →» відкриває схоже завдання (`data-open-similar`).
- `app/app_onboarding.js`: крок 3 адаптовано для 375×812 (компактна сітка предметів + липкий блок кнопок), без математики показується прямий старт «Почати навчання →».
- Перевірено у Chromium (`375×812`) у всіх 5 стилях (`classic`, `editorial`, `cushion`, `swiss`, `glass`) та Service Worker (`sw.js` HTTP 200, оновлення активується, 0 помилок консолі).

### Розділ Ж — CI (`.github/workflows/pages.yml`)
- Додано встановлення `backend/requirements-dev.txt`, `build_sw_manifest.py --check`, `check_content.py`, `audit_content.py` та `check_all.py --skip-simulation` перед `build_pages.py` і `deploy`.
- `tests/security_sql.test.mjs` (MED-6): **7/7 pass**.

### Розділ З — Продуктивність і офлайн
- `scripts/build_sw_manifest.py`, `app/sw.js`, `tests/sw.test.mjs`: прекеш скорочено з 469 файлів (10.29 MB) до 144 файлів (**4.02 MB**; після переведення `pets/*.js` у JSON у Розділі Л — `< 3.7 MB`). Курси, довідники (крім math), шрифти, інші офіційні банки, `teacher*` і `math_items.json` кешуються ліниво при запиті.
- `app/index.html`, `app/prefetch.js`, `app/appearance.js`: синхронне підключення активного `ui/<style>.css` до першого рендеру без FOUC.
- `app/math_render.js`: ліниве підключення `vendor/katex/katex.min.css` разом із `katex.min.js`.
- `tests/sw.test.mjs`: **10/10 pass**.


---

## Прохід И–М (P1–P2, за `docs/ANTIGRAVITY_PLAN_A_Z.md`)

### Розділ И — Інструменти контролю контенту
- `scripts/check_content.py`, `scripts/audit_content.py`, `scripts/content_rules.py`: підключено `scripts/sample_content.collect()` (7662 видимих завдань у всіх банках), винесено нові евристики як попередження (`wo-shared`, `forbidden-formula`, `absurd`, `prob-range`, `few-choices`, `stress-key-only`, `latin-explanation`, `longest-key`).
- `scripts/audit_course.py`: додано попередження на короткі `wrong_options` (`< 20` символів).
- `scripts/shuffle_course_keys.py`: скрипт синхронної перестановки `choices`, `answer` та `explanation.wrong_options`.
- `tests/fixtures/official_keys.json` + `tests/test_official_keys.py`: шаблон та автотест для звірки офіційних ключів з PDF.
- `scripts/import_review.py` + `tests/test_content_tools.py`: імпорт рішень учителя без автоматичного виставлення `reviewed`.

### Розділ К — Пакет перевірки вчителю (`docs/review/`)
- `scripts/build_teacher_review.py`: згенеровано `docs/review/{math,ukrainian,history,english}.{csv,md}` (першими йдуть завдання підвищеного ризику: іспит/діагностика/міні-тести, далі по 25 випадкових) та 1-сторінкову інструкцію `docs/review/README.md`.

### Розділ Л — Якість коду та гігієна репозиторію
- `app/assistant/pets/*.js` (8 файлів по ~38 КБ) переведено у JSON (`atomik.json` .. `sonechko.json`) із лінивим завантаженням у `app/assistant/pets/pet.js` (`~28 КБ` кожен, прекеш зменшено до **3.76 МБ / 137 файлів**).
- `scripts/audit_content.py` частково розбито (`scripts/content_rules.py` винесено окремо). `scripts/qa_browser.py` і `tests/test_backend.py` залишено без розбиття (ризик регресій при масовому перенесенні фікстур; зафіксовано як частково).
- BKT: нові скрипти імпортують `backend.app.recommenders`; `scripts/simulate.py` та дослідницькі скрипти не змінювалися.
- Гігієна репозиторію (без видалення файлів та без переписування git-історії):
  - Важкі артефакти для Git LFS / Releases: `docs/LESSON_REVIEW_PACKET.md` (~3.9 МБ) та `data/sources/raw/` (~25.2 МБ PDF).
  - Кандидати на очищення у `tmp/`: `tmp/python-3.13.17-amd64.exe` (~29.9 МБ), `tmp/audit25/`, `tmp/backup_*`, `tmp/pages_check/`, `tmp/lh_*`, `tmp/check_all_*.log`.

### Розділ М — Документація
- `docs/TASK_QUEUE.md`: прибрано старі шляхи `/home/illidan/...`, проставлено чесні статуси `✅` / `⚠️ частково` за фактичним станом коду.
- `docs/CODEX_CONTEXT.md` (§6) та `docs/PRIVACY.md`: синхронізовано з реалізацією анонімної телеметрії (`classCode` + `telemetryToken`), лінивого завантаження `math_items.json` та сховищ у Supabase.
