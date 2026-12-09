# Деплой фінальної версії AXON до захисту МАН (`DEPLOY_DEFENSE.md`)

Дата: 05.12.2026 (оновлено до сесії 80).

## 0. Короткий чекліст публікації для власника (сесія 80)

> Автономний агент локально фіксує коміти в `main`, але **ніколи не виконує `git push`**. Публікацію запускає власник:

1. **`git push`** у `origin` (`axon-nmt`) та, за Варіантом А, у `axon-old` (`Sazexs888/AXON`):
   ```powershell
   cd C:\МАН
   git push origin main
   git push axon-old main
   ```
2. **Дочекатися зеленого GitHub Actions** (workflow `.github/workflows/pages.yml` збирає `dist/pages` без `docs/`, `tmp/`, `incoming/`, `data/sources/raw/` і деплоїть GitHub Pages).
3. **Відкрити [`https://sazexs888.github.io/AXON/app/`](https://sazexs888.github.io/AXON/app/)** у режимі інкогніто й переконатися, що інтерфейс завантажився без помилок у консолі.
4. **Перевірити офлайн-режим:** зачекати ~10 с для кешування Service Worker, вимкнути мережу (або Offline у DevTools) і перезавантажити сторінку — оболонка, уроки та завдання мають відкриватися без інтернету.

---

## 1. Порівняння живого сайту з роботи (`sazexs888.github.io/AXON`) та локальної збірки (`dist/pages`)

Текст роботи МАН і постер посилаються на **`https://sazexs888.github.io/AXON/app/`** (репозиторій `Sazexs888/AXON`). Основна розробка зараз у `Sazexs888/axon-nmt`.

| Перевірка | Живий сайт `sazexs888.github.io/AXON/app/` (03.12.2026) | Локальна збірка `dist/pages/app/` (03.12.2026) |
|---|---|---|
| `seed_content.json` (`content_version`) | `2026-11-10.70` | `2026-11-10.70` |
| Акаунт без пароля (12 слів) | Є | Є |
| Кнопки «Увійти / Реєстрація» у шапці | Немає (`has auth-bar: False`) | Є |
| Стратегія `root_frontier` | Є | Є |
| Курс з нуля | Є | Є |
| Міні-тести курсу в BKT + чесне «засвоєно» (прохід А–М) | Немає (`ALLOWED_UI_MODES: False`) | Є |
| Service Worker `VERSION` | `h0ccf442a4ed6` | `h7ec32d769b6f` (оновлений прекеш + фонове довантаження уроків) |
| `/docs/OWNER_NOTES.md` | 404 (захищено) | Відсутній у `dist/pages` (захищено `verify_pages()`) |

**Висновок:** На `Sazexs888/AXON` уже є задачі 65–69 (`root_frontier`, акаунт без пароля), але **відсутні** фінальні правки безпеки/UX/BKT-курсу/офлайну (прохід А–М + стабілізація до захисту). До захисту жюри має бачити актуальну версію за тим самим URL з роботи.

---

## 2. Варіанти публікації

### Варіант А (рекомендований): публікувати фінальну збірку `dist/pages` і в `Sazexs888/AXON`

URL у роботі МАН і на постері (`https://sazexs888.github.io/AXON/app/`) **не змінюється** і одразу показує фінальну версію.

**Що виключається автоматично (`scripts/build_pages.py` + `.github/workflows/pages.yml`):**
- `docs/` (включно з `docs/man/`, `docs/OWNER_NOTES.md`, внутрішніми задачами);
- `tmp/`, `incoming/`, `tests/`, `scripts/`, `backend/`, `supabase/`;
- `data/sources/raw/` (оригінальні PDF-скани УЦОЯО — не публікуються, що знімає ризики авторських прав на сирі скани).

#### Покрокові команди (виконує власник після комітів у `axon-nmt`)

1. Перевірити, що дерево у `C:\МАН` закоммічене і `dist/pages` збирається без помилок:
   ```powershell
   cd C:\МАН
   py scripts/build_sw_manifest.py --check
   py scripts/check_all.py --skip-simulation
   py scripts/build_pages.py --out dist/pages
   ```
2. Якщо в `Sazexs888/AXON` увімкнено **GitHub Actions** (як у `axon-nmt`), достатньо додати другий remote і запушити гілку `main` (або окрему гілку `deploy`):
   ```powershell
   git remote add axon-old https://github.com/Sazexs888/AXON.git
   git push axon-old main
   ```
   *(У GitHub → `Sazexs888/AXON` → Settings → Pages має бути **Source = GitHub Actions**, інакше з кореня гілки опублікуються службові папки `docs/`, `supabase/`, `data/sources/raw/`!)*
3. Якщо у `Sazexs888/AXON` не налаштовано GitHub Actions і потрібно викласти лише зібрані файли у гілку `gh-pages`:
   ```powershell
   # Публікація лише вмісту dist/pages (без docs/man, tmp, incoming, data/sources/raw)
   npx gh-pages -d dist/pages -r https://github.com/Sazexs888/AXON.git -b gh-pages
   ```
   *(І в Settings → Pages вибрати `Deploy from a branch: gh-pages / (root)`.)*

---

### Варіант Б: редирект зі старого сайту (`AXON`) на новий (`axon-nmt`)

У репозиторії `Sazexs888/AXON` замінити `index.html` і `app/index.html` на `<meta http-equiv="refresh" content="0; url=https://sazexs888.github.io/axon-nmt/app/">` + JS-редірект із збереженням `location.hash` і `location.search`.

---

## 3. Порівняння варіантів та ризик для пілоту

| Критерій | Варіант А (фінальна збірка в `AXON`) | Варіант Б (редирект `AXON` → `axon-nmt`) |
|---|---|---|
| URL у роботі та на постері | Залишається без змін (`.../AXON/app/`) | Перекидає на `.../axon-nmt/app/` (помітно в адресному рядку) |
| Повторні викладки | Потрібен `push` у два remote (або 1 скрипт) | Достатньо пушити лише в `axon-nmt` |
| `localStorage` учнів і пілоту | Зберігається на тому самому path `/AXON/app/` | На новому path `/axon-nmt/app/` `localStorage` може не збігатися за ключами кешу SW |
| Сервіс-воркер (офлайн) | Працює чисто в межах `/AXON/app/` | Старий SW у `/AXON/app/` може затримати редирект для тих, хто вже відкривав сайт |

**⚠️ Ризик для пілоту (спільний Supabase):**
Обидва сайти (`AXON` та `axon-nmt`) ходять в **один і той самий проєкт Supabase** (однакові таблиці `pilot_attempts`, `pilot_sessions`, `pilot_survey`, `student_telemetry`, `account_vault`).
- Якщо учасники пілоту заходять із різними версіями клієнта (старою на `AXON` і новою на `axon-nmt`), у БД змішаються відповіді з різними правилами (`root_frontier` / `course` / `telemetryToken`).
- **Рекомендація:** перед стартом пілоту оновити `Sazexs888/AXON` за Варіантом А, щоб усі учасники пілоту та журі працювали на ідентичній версії.

---

## 4. Чек-лист після деплою (обов'язково перевірити власнику)

1. **Головна сторінка:** відкрити `https://sazexs888.github.io/AXON/app/` у режимі інкогніто — відображається інтерфейс AXON, кнопки «Увійти» / «Реєстрація» вгорі праворуч, 0 помилок у консолі.
2. **Урок:** відкрити «Курс з нуля» → будь-який урок (наприклад, з історії або математики) — завантажується теорія, приклади, міні-тест.
3. **Пілот (`?pilot=1`):** відкрити `https://sazexs888.github.io/AXON/app/?pilot=1`, ввести тестовий код (наприклад, `P29` або виданий тестовий код), відповісти на 2–3 завдання і переконатися, що індикатор синхронізації не показує помилку.
4. **Офлайн:** зачекати ~10 сек після першого відкриття, вимкнути Wi-Fi / мобільну мережу, перезавантажити сторінку, відкрити урок та довідник — усе відкривається без інтернету.
5. **Захист службових файлів:** відкрити `https://sazexs888.github.io/AXON/docs/OWNER_NOTES.md` та `https://sazexs888.github.io/AXON/supabase/telemetry.sql` — обидва мають повертати **404 Not Found**.
