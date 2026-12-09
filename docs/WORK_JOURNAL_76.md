# Журнал сесії 76 — Покриття НМТ-2026 та наповнення банку завдань

**Дата:** 2026-12-05  
**Промт:** `docs/ANTIGRAVITY_PROMPT_76_LONG.md`  
**Режим:** Локальні коміти по етапах після проходження Gate G (без `git push`).

---

## 1. Статус етапів і комітів

| Етап | Зміст | Коміт | Gate G після етапу |
|---|---|---|---|
| **0a** | Чекпоінт проходу А–М, задач 71–75 та UI-шару; узгоджено `primary_skill` у 2 завданнях `math.json` | `10d5fcc` (`AXON 76.0a`) | `check_program`: 233/233; `node --test`: 632/632; `pytest -q tests`: 314 passed |
| **0b** | Застосовано 109 правок Claude (`apply_claude_patches.py`), синхронізовано `U8.single.203` | `72c589f` (`AXON 76.0b`) | `test_item_defects`: 5/5; `pytest -q tests`: 314 passed |
| **1** | Аудит і виправлення `program_coverage.py`, `build_mapping_2026.py`, `mapping_2026.json` (73 неіснуючі `skill_ids`, пошук у `choices`, нормалізація `1.1`/`1.01`/`.events`/`.people`) | `c583662` (`AXON 76.1`) | `check_program`: 233/233; `node --test`: 637/637; `pytest -q tests`: 315 passed |
| **2a** | Англійська, партія 1: додано 40 `single_choice` завдань (`eng.p.2.01`, `2.06`, `2.10`, `1.04`) у `english.json` (всього 130) | `2341d0a` (`AXON 76.2a`) | `find_item_defects`: 0; `node --test`: 637/637; `pytest -q tests`: 315 passed |
| **2b** | Англійська, партія 2: додано 40 `single_choice` завдань (`eng.p.2.14`, `2.16`, `2.17`, `2.19`) у `english.json` (всього 170) | `59d2be0` (`AXON 76.2b`) | `find_item_defects`: 0; `check_program`: 233/233; `node --test`: 637/637; `pytest -q tests`: 315 passed |
| **3** | Українська мова: додано 40 завдань (`ukr.p.1.04`, `1.13`, `2.03`, `4.03`, `4.04`) у `ukrainian/ukr_gaps_76.json`, оновлено `ukrainian_index.json` (всього 2020) | `0b516ea` (`AXON 76.3`) | `find_item_defects`: 0; `check_program`: 233/233; `node --test`: 637/637; `pytest -q tests`: 315 passed (438.96s) |
| **4** | Математика: додано 6 завдань (`math.p.1.08`: 1, `math.p.4.05`: 2, `math.p.6.09`: 3) у `gemini/math.json` та `gemini_math_skills.json` (1587), оновлено `test_gemini_graph_54.py` | `da828a1` (`AXON 76.4`) | `find_item_defects`: 0; `check_program`: 233/233; `node --test`: 637/637; `pytest -q tests`: 315 passed (467.09s) |
| **5** | Історія України: перевірено й додано 10 чернеток `CL.hist.h6.001–010` (`hist.p.16.people`) до `history/hist_people.json` (221) та `history_index.json` (2210) | `60561ba` (`AXON 76.5`) | `find_item_defects`: 0; `check_program`: 233/233; `node --test`: 637/637; `pytest -q tests`: 315 passed (462.72s) |
| **6** | Перерахунок покриття (`seed=2027`), оновлення SW precache (155 файлів), фінальний звіт `WORK_JOURNAL_76.md` | коміт `76.6` | `check_program`: 233/233; `node --test`: 637/637; `pytest -q tests`: 315 passed (405.65s) |

---

## 2. Етап 1: аудит 5 контрольних пунктів

| Пункт | До Етапу 1 | Після Етапу 1 | Поріг `needed` | Статус після Етапу 1 |
|---|---:|---:|---:|---|
| `hist.p.16.people` | 0 | 7 | 8 | `partial` (закрито на Етапі 5 → `covered`) |
| `hist.p.16.events` | 6 | 91 | — | `covered` |
| `math.p.1.01` | 0 | 71 | — | `covered` |
| `ukr.p.4.15` | 0 | 33 | — | `covered` |
| `eng.p.2.01` | 0 | 8 | 8 | `partial` |

---

## 3. Етап 5: двохетапна перевірка фактів (`CL.hist.h6.001–010`)

Джерело 1: академічні енциклопедії (**ЕІУ** `resource.history.org.ua`, **ЕСУ** `esu.com.ua`, **ВУЕ** `vue.gov.ua`).  
Джерело 2: навчальні матеріали НМТ / шкільного курсу історії України 9 класу (`osvita.ua`, `ed-era.com`, `lvivcenter.org`).

| ID | Ключовий факт | Джерело 1 | Джерело 2 | Вердикт |
|---|---|---|---|---|
| `CL.hist.h6.001` | Співзасновником РУРП (1890 р., Львів) разом з І. Франком був М. Павлик | ВУЕ / ЕІУ | `osvita.ua` (ЗНО/НМТ) | Підтверджено |
| `CL.hist.h6.002` | Брошуру «Україна irredenta» (1895 р., Львів) із обґрунтуванням самостійності написав Ю. Бачинський | ВУЕ | `lvivcenter.org` | Підтверджено |
| `CL.hist.h6.003` | «Нова ера» (1890 р.) — угода частини галицьких народовців із польською адміністрацією та австрійським урядом | ЕІУ | `osvita.ua` | Підтверджено |
| `CL.hist.h6.004` | Москвофіли в Галичині та на Буковині орієнтувалися на Російську імперію (концепція «єдиного руського народу») | ЕСУ / ЕІУ | Підручник 9 кл. (`naurok.com.ua`) | Підтверджено |
| `CL.hist.h6.005` | Товариство «Просвіта» засновано 1868 р. у Львові (перший голова — А. Вахнянин) | ЕСУ | Курс 9 кл. | Підтверджено |
| `CL.hist.h6.006` | М. Грушевський із 1894 р. очолив кафедру у Львівському університеті, а з 1897 р. — НТШ | ЕСУ / ЕІУ | Курс 9 кл. | Підтверджено |
| `CL.hist.h6.007` | М. Драгоманов (еміграція 1876 р., Женева, збірник «Громада») був ідейним наставником галицьких радикалів | ЕІУ | НБУ ім. Ярослава Мудрого (`nlu.org.ua`) | Підтверджено |
| `CL.hist.h6.008` | УНДП утворено 1899 р. у Львові об’єднанням народовців і частини радикалів (І. Франко, М. Грушевський) | ЕІУ | Курс 9 кл. | Підтверджено |
| `CL.hist.h6.009` | Ольга Кобилянська (Буковина) — авторка «Царівни» (1895) і «Землі» (1902) | ЕСУ | Шкільна програма | Підтверджено |
| `CL.hist.h6.010` | НТШ засновано 1873 р. у Львові як Літературне товариство ім. Шевченка, реорганізоване в наукове 1892 р. | ЕСУ | Матеріали НМТ | Підтверджено |

---

## 4. Покриття програми НМТ-2026: до і після сесії 76

| Предмет | Активних пунктів | До сесії 76 (до Етапу 1) | Після Етапу 1 | Після Етапів 2–5 (`program_coverage.py`) | `uncovered` |
|---|---:|---|---|---|---:|
| **Математика** | 80 | 39/80 (48.8%) | 55/80 (68.8%) | **58/80 (72.5%)**, `partial=22` | 0 |
| **Українська мова** | 55 | 24/55 (43.6%) | 25/55 (45.5%) | **30/55 (54.5%)**, `partial=25` | 0 |
| **Історія України** | 64 | 41/64 (64.1%) | 47/64 (73.4%) | **48/64 (75.0%)**, `partial=16` | 0 |
| **Англійська мова** | 26 | 7/26 (26.9%) | 7/26 (26.9%) | **14/26 (53.8%)**, `partial=12` | 0 |

---

## 5. Вибірка 10 випадкових нових завдань з англійської (`G76.eng.*`, `seed=2027`)

1. **`G76.eng.206.04`** (`eng.p.2.06`)  
   - **Prompt:** *The lecturer spoke _____ clearly that even beginners understood the main idea.*  
   - **Choices:** `['such', 'so', 'enough', 'too']` · **Key:** `so`  
   - **Explanation:** „so“ — правильний вибір перед прислівником clearly у конструкції so … that.

2. **`G76.eng.216.10`** (`eng.p.2.16`)  
   - **Prompt:** *Bohdan said he _____ his laptop at that moment, so he couldn't lend it to me.*  
   - **Choices:** `['used', 'was using', 'is using', 'will use']` · **Key:** `was using`  
   - **Explanation:** „was using“ — правильна форма Past Continuous у непрямій мові.

3. **`G76.eng.206.01`** (`eng.p.2.06`)  
   - **Prompt:** *The suitcase was _____ heavy for Maksym to carry up to the fourth floor alone.*  
   - **Choices:** `['enough', 'too', 'such', 'many']` · **Key:** `too`  
   - **Explanation:** „too“ — правильний прислівник міри перед прикметником у конструкції too … to.

4. **`G76.eng.201.02`** (`eng.p.2.01`)  
   - **Prompt:** *Could you give me _____ on how to prepare for the speaking part of the exam?*  
   - **Choices:** `['some advice', 'an advice', 'many advices', 'few advice']` · **Key:** `some advice`  
   - **Explanation:** „some advice“ — граматично правильне поєднання з незлічуваним іменником.

5. **`G76.eng.214.02`** (`eng.p.2.14`)  
   - **Prompt:** *Our biology teacher recommended an _____ documentary about deep-sea ecosystems.*  
   - **Choices:** `['amazed', 'amazing', 'amaze', 'amazement']` · **Key:** `amazing`  
   - **Explanation:** „amazing“ — правильне означення для документального фільму.

6. **`G76.eng.216.02`** (`eng.p.2.16`)  
   - **Prompt:** *The coach asked us whether we _____ ready for the regional tournament.*  
   - **Choices:** `['are', 'were', 'have been', 'will be']` · **Key:** `were`  
   - **Explanation:** „were“ — правильна форма за правилом узгодження часів.

7. **`G76.eng.210.04`** (`eng.p.2.10`)  
   - **Prompt:** *We _____ our dentist at 4 p.m. on Friday; the appointment was confirmed yesterday.*  
   - **Choices:** `['see', 'were seeing', 'are seeing', 'saw']` · **Key:** `are seeing`  
   - **Explanation:** „are seeing“ — правильна форма для підтвердженої зустрічі в майбутньому.

8. **`G76.eng.219.05`** (`eng.p.2.19`)  
   - **Prompt:** *_____ the tickets were quite expensive, the charity concert sold out in two hours.*  
   - **Choices:** `['Despite', 'Although', 'Because', 'Therefore']` · **Key:** `Although`  
   - **Explanation:** „Although“ — правильний сполучник поступки перед повним реченням.

9. **`G76.eng.219.04`** (`eng.p.2.19`)  
   - **Prompt:** *Neither the bus _____ the tram stops directly in front of the new sports centre.*  
   - **Choices:** `['or', 'nor', 'and', 'but']` · **Key:** `nor`  
   - **Explanation:** „nor“ — єдина правильна пара до neither.

10. **`G76.eng.214.05`** (`eng.p.2.14`)  
    - **Prompt:** *The passengers looked _____ when the platform number changed at the last moment.*  
    - **Choices:** `['confusing', 'confused', 'confuse', 'confusion']` · **Key:** `confused`  
    - **Explanation:** „confused“ — правильна форма для опису розгубленості пасажирів.

---

## 6. Залишок пунктів у статусі `partial` (`uncovered = 0` по всіх предметах)

- **Математика (22 пункти `partial`):**  
  - Мають достатньо завдань, але бракує прив’язаного довідника (`ref_ok=None`): `math.p.2.11` (38/15), `math.p.2.12` (37/8), `math.p.2.13` (17/15), `math.p.3.17` (48/8), `math.p.6.06` (28/15).  
  - Мають нестачу завдань `> 3`: `math.p.1.02` (1/8), `math.p.1.03` (0/8), `math.p.1.04` (0/8), `math.p.1.05` (1/15), `math.p.1.07` (1/8), `math.p.1.09` (0/8), `math.p.2.01` (2/15), `math.p.3.08` (0/8), `math.p.3.09` (0/8), `math.p.5.01` (2/15), `math.p.5.05` (0/8), `math.p.5.06` (1/8), `math.p.5.14` (0/8), `math.p.6.01` (1/8), `math.p.6.02` (0/8), `math.p.6.03` (0/8), `math.p.6.04` (1/8).
- **Українська мова (25 пунктів `partial`):**  
  - Бракує лише довідника (`ref_ok=None`) попри наявні завдання: `ukr.p.1.10` (43/8), `ukr.p.4.09` (19/8).  
  - Пункт із нестачею 1 завдання (понад ліміт 40 на Етап 3): `ukr.p.1.12` (7/8).  
  - Решта 22 пункти (`0/8` або мала кількість завдань): `ukr.p.1.08`, `2.01`, `2.05`, `3.01`, `3.02`, `4.06`, `4.08`, `4.11`, `4.12`, `5.13`, `6.03`, `6.04` та ін.
- **Історія України (16 пунктів `partial` — усі групи `*.people`):**  
  - `hist.p.01.people` (4/8), `11.people` (6/8), `13.people` (1/8), `15.people` (1/8), `18.people` (1/8), `19.people` (3/8), `20.people` (1/8), `22.people` (4/8), `24.people` (3/8), `25.people` (0/8), `26.people` (6/8), `28.people` (6/8), `29.people` (6/8), `30.people` (5/8), `31.people` (4/8), `32.people` (3/8).
- **Англійська мова (12 пунктів `partial`):**  
  - Мають достатньо завдань, але бракує довідника (`ref_ok=None`): `eng.p.2.01` (18/8), `eng.p.2.02` (26/8).  
  - Решта 10 пунктів з нестачею завдань (не увійшли до 80 завдань Етапу 2): `eng.p.1.05` (2/8), `1.06` (1/8), `2.04` (3/8), `2.08` (5/8), `2.09` (2/8), `2.12` (2/8), `2.13` (3/8), `2.18` (4/8), `2.20` (5/8), `2.21` (4/8).
