# Відтворення дослідницьких артефактів

Усі симульовані результати — синтетичні, не містять даних учнів. Для повторення повного прогону (20 seeds × 200 синтетичних учнів на seed, bootstrap=1000) виконай:

```bash
python3 scripts/simulate.py --config docs/sim/config.json --out docs/research/protocol-v3.1
python3 scripts/build_results_pack.py
# очікуваний SHA-256 docs/research/protocol-v3.1/results.json:
# f002eb22d50ec95eb80d9a081b83a38fbf099ac128f70b79b663038b71956828
```

Повний симулятор створює таблиці й SVG; `build_research_materials.py` будує реєстр чисел, PNG (300 dpi) та рисунок офіційного P-value проти модельної P(correct). Модельний прогноз використовує 5000 відтворюваних синтетичних профілів, Q-рядок кожного завдання та параметри slip/guess. Spearman з bootstrap CI описує лише узгодженість у малій вибірці n=22; це не IRT і не калібрування.

PNG рендеряться Firefox у висоту, що відповідає SVG-холсту, без зайвої нижньої області. Усі джерела, seed і параметри записані у `numbers.json`; дані не є результатами пілоту.

Прогін займає ≈11 хв на одному ядрі. Попередня публікація `protocol-v3-own-rank/` збережена для порівняння; відхилення v3.1 від неї описані в `docs/man/RESULTS_PACK.md` («Відтворюваність»).

## Навчання параметрів BKT (CODEX_TASK_63)

Протокол зафіксовано до запуску в `docs/research/bkt-fit/PROTOCOL.md`. Відтворення:

```text
py scripts/fit_bkt.py --recovery --seed 1 --out-dir docs/research/bkt-fit
```

Запускайте з кореня проєкту. Команда генерує recovery (EM і grid), синтетичне прогнозне порівняння п’яти моделей, JSON, звіт і дві SVG-фігури:

```bash
py scripts/fit_bkt.py --recovery --seed 1 --out-dir docs/research/bkt-fit
py scripts/build_results_pack.py
```

Після підтвердженого повного запуску повторний SHA-256 `docs/research/bkt-fit/results.json` має збігатися. Для перебудови прогнозного порівняння і звіту на вже отриманому recovery JSON (без повторного дорогого recovery) можна виконати `py scripts/fit_bkt.py --reuse-recovery --seed 1 --out-dir docs/research/bkt-fit`; фінальний артефакт усе одно відтворюється першою командою з нуля. Recovery синтетичний і не є даними учнів. Прогнозна синтетика генерується окремою BKT-моделлю: `simulate.py` моделює вибір рекомендацій, а не послідовності відповідей.

Стенд пілотного імпорту перевіряється так:

```bash
py scripts/build_pilot_fixture.py --out tests/fixtures/pilot_synthetic
py scripts/analyze_pilot.py --input-dir tests/fixtures/pilot_synthetic --out-dir docs/research/pilot-friends-synthetic --seed 1 --min-attempts 20
```

Отриманий звіт має бути позначений `СИНТЕТИЧНІ ДАНІ — НЕ РЕЗУЛЬТАТ ПІЛОТУ`.


Перевірено 25.11.2026 (протокол v1.2): SHA-256 `docs/research/bkt-fit/results.json` = `b662d931da9c47e6afe9f85ad31370b7567f52d31a5a0e211971054cae8a83c5`; повторний запуск дав ідентичний файл. Повний recovery (5 наборів × 9 клітинок × 20 seed) на 4 ядрах триває десятки хвилин.

Перевірено 25.11.2026, задача 65 (Windows 11, Python 3.13.17; еталон отримано раніше). Повний recovery з нуля: `py scripts/fit_bkt.py --recovery --seed 1 --out-dir tmp/bktrun_check`. Порівняння скриптом `py scripts/compare_bkt_recovery.py docs/research/bkt-fit/results.json <новий results.json>` (точна рівність чисел, без допуску): блок `recovery` **збігається повністю** (45 клітинок; SHA-256 канонічного JSON блоку `5a15fd974982b87b0748dfa0648165eefa8f2ea5cfe42e3e3b49ff76540a55e0` в обох). Увесь файл спершу відрізнявся лише кінцями рядків: на Windows `write_text` писав CRLF (SHA-256 `94874410557ce3946d14faba8aad959ac86bf170c2d6c385af434fe558b29a72`). **Виправлено**: `scripts/bkt_research.py` і `scripts/simulate.py` пишуть LF явно (`newline="\n"`). Після виправлення `--reuse-recovery` дав файл, ідентичний еталону: SHA-256 `b662d931da9c47e6afe9f85ad31370b7567f52d31a5a0e211971054cae8a83c5` в обох.
