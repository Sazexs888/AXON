#!/usr/bin/env python3
"""Build elementary NMT-2026 mapping_2026.json with skill_ids (no topic-level double counting)."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROGRAM_DIR = ROOT / "data" / "program"


def build_mappings() -> dict:
    m: dict[str, dict] = {}

    def add(pid: str, skills: list[str], lessons: list[str], ref_kw: tuple[str, ...] = (), ref_req: bool = True, kw: list[str] | None = None, rationale: str = "", excl: list[str] | None = None):
        m[pid] = {
            "skill_ids": skills,
            "lesson_ids": lessons,
            "reference_keywords": list(ref_kw),
            "reference_required": ref_req,
            "prompt_keywords": kw or [],
            "exclude_keywords": excl or [],
            "rationale": rationale or f"Навички: {', '.join(skills) or 'за ключовими словами'}",
        }

    # --- MATH (80) ---
    add("math.p.1.01", ["math.skill.number_representation", "arithmetic"], ["math.numbers_expressions.01"], ("числ",), False, kw=["натуральн", "ділиться", "остач", "парн", "непарн", "цифр"])
    add("math.p.1.02", ["math.skill.number_representation", "integer_solutions"], ["math.numbers_expressions.01"], (), False, kw=["подільн", "остач", "кратн", "ділиться"])
    add("math.p.1.03", ["math.skill.number_representation"], ["math.numbers_expressions.01"], (), False, kw=["нсд", "нск", "найбільший спільний", "найменше спільне", "прості"])
    add("math.p.1.04", ["math.skill.number_representation", "arithmetic"], ["math.numbers_expressions.02"], (), False, kw=["ціл", "протилежн", "модуль"])
    add("math.p.1.05", ["fractions", "math.skill.fraction_operations"], ["math.numbers_expressions.03"], (), False, kw=["скоротіть", "звичайний дріб", "дробу"])
    add("math.p.1.06", ["math.skill.fraction_operations", "fractions"], ["math.numbers_expressions.03"], (), False)
    add("math.p.1.07", ["decimals", "math.skill.fraction_operations"], ["math.numbers_expressions.04"], (), False, kw=["десятков"])
    add("math.p.1.08", ["decimals", "math.skill.number_representation"], ["math.numbers_expressions.04"], (), False, kw=["округл", "приблизн"])
    add("math.p.1.09", ["math.skill.number_representation"], ["math.numbers_expressions.06"], (), False, kw=["раціональн", "ірраціональн", "дійсн"])
    add("math.p.1.10", ["math.skill.absolute_value"], ["math.numbers_expressions.06"], (), False)
    add("math.p.1.11", ["math.skill.proportion", "proportions"], ["math.numbers_expressions.05"], (), False)
    add("math.p.1.12", ["math.skill.percent", "percentages"], ["math.numbers_expressions.05"], (), False)
    add("math.p.1.13", ["math.skill.exponent_product", "math.skill.exponent_rules", "powers"], ["math.numbers_expressions.07"], ("степен",))
    add("math.p.1.14", ["math.skill.principal_square_root", "math.skill.cube_root", "roots"], ["math.numbers_expressions.07"], ("корен",))
    add("math.p.1.15", ["math.skill.factorization", "factoring"], ["math.numbers_expressions.08"], ("скороченого множення",))
    add("math.p.1.16", ["math.skill.rational_simplification", "rational_expressions"], ["math.numbers_expressions.09"], ("скороченого множення",))
    add("math.p.1.17", ["math.skill.logarithm_definition", "math.skill.logarithm_properties"], ["math.numbers_expressions.10"], ("логарифм",))
    add("math.p.1.18", ["math.skill.trig_identity", "math.skill.trig_values"], ["math.numbers_expressions.10"], ("тригонометр",))

    add("math.p.2.01", ["equations", "math.skill.linear_transposition"], ["math.equations.01"], (), False, kw=["корінь рівняння", "рівносильн"])
    add("math.p.2.02", ["math.skill.linear_transposition", "math.skill.linear_division", "math.skill.linear_distributive", "math.skill.linear_inverse", "linear_equations"], ["math.equations.02"], (), False)
    add("math.p.2.03", ["math.skill.quadratic_equation", "quadratic_equations"], ["math.equations.03"], (), False)
    add("math.p.2.04", ["math.skill.quadratic_factorization", "math.skill.vieta_sum", "math.skill.vieta_product", "math.skill.vieta_sign", "vieta"], ["math.equations.03"], (), False)
    add("math.p.2.05", ["math.skill.rational_equation"], ["math.equations.04"], (), False)
    add("math.p.2.06", ["math.skill.irrational_equation"], ["math.equations.05"], (), False)
    add("math.p.2.07", ["math.skill.absolute_value"], ["math.equations.09"], (), False, kw=["|"])
    add("math.p.2.08", ["math.skill.exponential_equations", "exponential_equations"], ["math.equations.06"], ("логарифм",))
    add("math.p.2.09", ["math.skill.logarithmic_equations", "logarithmic_equations"], ["math.equations.06"], ("логарифм",))
    add("math.p.2.10", ["math.skill.trig_periodic_roots", "math.skill.trig_equations", "math.skill.trig_equation"], ["math.equations.06"], ("тригонометр",))
    add("math.p.2.11", ["math.skill.linear_inequality", "math.skill.inequality_interval_notation"], ["math.equations.07"], ("нерівн",))
    add("math.p.2.12", ["math.skill.interval_method", "math.skill.quadratic_inequality"], ["math.equations.07"], ("нерівн",))
    add("math.p.2.13", ["math.skill.exponential_equations", "math.skill.logarithmic_equations", "inequalities"], ["math.equations.07"], ("нерівн",), kw=["нерівн", "<", ">", "\\le", "\\ge"])
    add("math.p.2.14", ["math.skill.systems", "math.skill.word_problem", "systems_of_equations"], ["math.equations.08", "math.equations.10"], (), False)

    add("math.p.3.01", ["math.skill.function_evaluation"], ["math.functions.01"], (), False)
    add("math.p.3.02", ["math.skill.domain_range", "domain_range"], ["math.functions.02"], (), False)
    add("math.p.3.03", ["math.skill.function_properties"], ["math.functions.08"], (), False)
    add("math.p.3.04", ["math.skill.function_properties", "parity"], ["math.functions.08"], (), False, kw=["парн", "непарн", "зроста", "спада"])
    add("math.p.3.05", ["math.skill.function_graph", "graphs"], ["math.functions.03", "math.functions.07"], (), False)
    add("math.p.3.06", ["math.skill.slope", "math.skill.function_graph"], ["math.functions.04"], (), False, kw=["лінійн", "кутовий коефіцієнт", "прямої"])
    add("math.p.3.07", ["parabola", "math.skill.function_graph"], ["math.functions.04"], (), False, kw=["парабол", "квадратичн", "x^2"])
    add("math.p.3.08", ["math.skill.function_graph", "functions"], ["math.functions.05"], (), False, kw=["степенев", "гіпербол", "оберненої пропорційності"])
    add("math.p.3.09", ["math.skill.function_graph", "functions"], ["math.functions.05"], (), False, kw=["показников", "a^x", "2^x"])
    add("math.p.3.10", ["math.skill.logarithm_definition", "math.skill.function_graph"], ["math.functions.05"], ("логарифм",), kw=["логарифмічн", "log_"])
    add("math.p.3.11", ["math.skill.trig_values", "math.skill.trig_special_angles", "math.skill.trig_radian"], ["math.functions.06"], ("тригонометр",))
    add("math.p.3.12", ["math.skill.progression_term", "math.skill.progression_identification", "math.skill.progression_sum"], ["math.functions.09"], ("прогрес",))
    add("math.p.3.13", ["math.skill.geometric_progression"], ["math.functions.09"], ("прогрес",))
    add("math.p.3.14", ["math.skill.derivative_power_rule", "math.skill.derivative_trigonometric"], ["math.functions.10"], ("похідн",))
    add("math.p.3.15", ["math.skill.derivative_at_point", "math.skill.tangent_line"], ["math.functions.10"], ("похідн",))
    add("math.p.3.16", ["math.skill.derivative_application"], ["math.functions.11"], ("похідн",))
    add("math.p.3.17", ["math.skill.definite_integral", "math.skill.antiderivative"], ["math.functions.12"], ("первісн", "інтеграл"))

    add("math.p.4.01", ["math.skill.combinatorics_sum_product", "math.skill.combinatorics"], ["math.combinatorics_probability_statistics.01"], ("комбінатор",))
    add("math.p.4.02", ["math.skill.permutations_arrangements"], ["math.combinatorics_probability_statistics.02"], ("комбінатор",), excl=["порядок не має значення", "порядок не важливий"])
    add("math.p.4.03", ["math.skill.combinations"], ["math.combinatorics_probability_statistics.02"], ("комбінатор",))
    add("math.p.4.04", ["math.skill.probability_basics"], ["math.combinatorics_probability_statistics.03"], ("ймовірн",))
    add("math.p.4.05", ["math.skill.independent_events"], ["math.combinatorics_probability_statistics.04"], ("ймовірн",))
    add("math.p.4.06", ["math.skill.mean", "math.skill.statistics"], ["math.combinatorics_probability_statistics.05"], ("ймовірн",))

    add("math.p.5.01", ["angles", "perpendicular", "math.skill.triangle_angles"], ["math.planimetry.01"], ("трикут",), kw=["суміжн", "вертикальн", "паралельн", "перпендикул"])
    add("math.p.5.02", ["math.skill.triangle_angles"], ["math.planimetry.02"], ("трикут",))
    add("math.p.5.03", ["math.skill.triangle_geometry"], ["math.planimetry.02"], ("трикут",))
    add("math.p.5.04", ["math.skill.trig_ratio", "pythagoras"], ["math.planimetry.04"], ("трикут",))
    add("math.p.5.05", ["law_of_cosines", "math.skill.trig_ratio"], ["math.planimetry.04"], ("трикут",), kw=["синусів", "косинусів"])
    add("math.p.5.06", ["similarity", "math.skill.triangle_geometry"], ["math.planimetry.03"], ("трикут",), kw=["подібн"])
    add("math.p.5.07", ["math.skill.quadrilateral_geometry", "math.skill.rectangle_measure"], ["math.planimetry.05"], ("чотирикут",))
    add("math.p.5.08", ["trapezoid", "math.skill.quadrilateral_geometry"], ["math.planimetry.05"], ("чотирикут",), kw=["трапец", "многокутник"])
    add("math.p.5.09", ["math.skill.circle_geometry", "circle", "circles"], ["math.planimetry.06"], ("коло",))
    add("math.p.5.10", ["math.skill.area", "math.skill.geometry_model", "area"], ["math.planimetry.07"], ("чотирикут", "коло"))
    add("math.p.5.11", ["math.skill.coordinate_geometry", "coordinates"], ["math.planimetry.08"], ("вектор",))
    add("math.p.5.12", ["math.skill.vector_coordinates", "math.skill.vector_length"], ["math.planimetry.08"], ("вектор",))
    add("math.p.5.13", ["math.skill.vector_dot_product"], ["math.planimetry.08"], ("вектор",))
    add("math.p.5.14", ["math.skill.coordinate_geometry"], ["math.planimetry.09"], (), False, kw=["симетр", "перенесен", "поворот"])

    add("math.p.6.01", ["math.skill.solid_angles", "stereometry"], ["math.stereometry.01"], ("просторов",), kw=["мимобіж", "перетина", "площин"])
    add("math.p.6.02", ["math.skill.solid_angles", "stereometry"], ["math.stereometry.02"], ("просторов",), kw=["паралельн"])
    add("math.p.6.03", ["math.skill.solid_angles", "stereometry"], ["math.stereometry.02"], ("просторов",), kw=["перпендикуляр"])
    add("math.p.6.04", ["math.skill.solid_angles"], ["math.stereometry.02"], ("просторов",))
    add("math.p.6.05", ["prism", "math.skill.solid_volume", "math.skill.solid_units"], ["math.stereometry.03"], ("призм",), kw=["призм"])
    add("math.p.6.06", ["math.skill.box_volume", "math.skill.cube_volume"], ["math.stereometry.03"], ("паралелепіпед", "куб"))
    add("math.p.6.07", ["pyramid", "pyramids", "math.skill.solid_volume", "math.skill.solid_units"], ["math.stereometry.04"], ("пірамід", "тетраедр"), kw=["пірамід", "тетраедр"])
    add("math.p.6.08", ["cylinder", "math.skill.volume_of_revolution", "math.skill.solid_volume"], ["math.stereometry.04"], ("циліндр", "обертається"), kw=["циліндр", "обертається"])
    add("math.p.6.09", ["cone", "math.skill.cone_unfolding_angle", "math.skill.volume_of_revolution"], ["math.stereometry.04"], ("просторов",), kw=["конус"])
    add("math.p.6.10", ["math.skill.volume_of_revolution", "math.skill.solid_volume", "math.skill.surface_area"], ["math.stereometry.04"], ("просторов",), kw=["кул", "сфер"])
    add("math.p.6.11", ["math.skill.spatial_coordinates", "math.skill.spatial_vectors"], ["math.stereometry.05"], ("просторов",))

    # --- UKRAINIAN (59) ---
    add("ukr.p.1.01", ["ukr.skill.sound_analysis"], ["ukrainian.phonetics.01"], ("фонет",))
    add("ukr.p.1.02", ["ukr.skill.sound_classification"], ["ukrainian.phonetics.02"], ("фонет",))
    add("ukr.p.1.03", ["ukr.skill.orthoepy", "stress", "orthoepy"], ["ukrainian.phonetics.03"], ("наголос",))
    add("ukr.p.1.04", ["ukr.skill.euphony"], ["ukrainian.phonetics.03"], (), False)
    add("ukr.p.1.05", ["ukr.skill.phonetic_change"], ["ukrainian.phonetics.05"], ("чергуван",))
    add("ukr.p.1.06", ["ukr.skill.consonant_simplification"], ["ukrainian.phonetics.04"], ("спрощен",))
    add("ukr.p.1.07", ["ukr.skill.alternation", "alternation"], ["ukrainian.phonetics.05"], ("чергуван",))
    add("ukr.p.1.08", ["ukr.skill.consonant_alternation"], ["ukrainian.phonetics.05"], ("чергуван",))
    add("ukr.p.1.09", ["ukr.skill.apostrophe", "apostrophe"], ["ukrainian.phonetics.06"], ("апостроф",))
    add("ukr.p.1.10", ["ukr.skill.soft_sign", "soft_sign"], ["ukrainian.phonetics.07"], ("м’який",))
    add("ukr.p.1.11", ["ukr.skill.double_consonants", "doubling"], ["ukrainian.phonetics.08"], ("подвоєн",), excl=["іншомов"])
    add("ukr.p.1.12", ["foreign_words", "pravopys_2019"], ["ukrainian.phonetics.09"], ("іншомов",))
    add("ukr.p.1.13", ["ukr.skill.capitalization"], ["ukrainian.phonetics.09"], ("велика",))
    add("ukr.p.1.14", ["ukr.skill.orthography", "orthography"], ["ukrainian.phonetics.09"], ("правопис",), kw=["складн", "дефіс", "разом", "пів"], excl=["не/недо", "з не "])
    add("ukr.p.2.01", ["ukr.skill.lexical_meaning"], ["ukrainian.lexicology.01", "ukrainian.lexicology.02"], (), False)
    add("ukr.p.2.02", ["ukr.skill.synonyms"], ["ukrainian.lexicology.03"], (), False)
    add("ukr.p.2.03", ["ukr.skill.paronyms"], ["ukrainian.lexicology.04"], ("паронім",))
    add("ukr.p.2.04", ["ukr.skill.lexical_norm"], ["ukrainian.lexicology.01"], (), False)
    add("ukr.p.2.05", ["ukr.skill.lexicon_groups"], ["ukrainian.lexicology.01"], (), False)
    add("ukr.p.2.06", ["ukr.skill.phraseology"], ["ukrainian.lexicology.05"], ("фразеолог",))
    add("ukr.p.3.01", ["ukr.skill.morphemes"], ["ukrainian.word_formation.01", "ukrainian.word_formation.02"], (), False)
    add("ukr.p.3.02", ["ukr.skill.cognates"], ["ukrainian.word_formation.01"], (), False)
    add("ukr.p.3.03", ["ukr.skill.word_formation"], ["ukrainian.word_formation.03"], ("словотвір",))
    add("ukr.p.3.04", ["ukr.skill.prefix_spelling", "prefixes"], ["ukrainian.word_formation.04"], ("префікс",))
    add("ukr.p.3.05", ["ukr.skill.suffixes"], ["ukrainian.word_formation.04"], ("правопис",))
    add("ukr.p.4.01", ["ukr.skill.noun"], ["ukrainian.morphology.01"], ("іменник",))
    add("ukr.p.4.02", ["ukr.skill.declension"], ["ukrainian.morphology.02"], ("відмін",))
    add("ukr.p.4.03", ["ukr.skill.genitive_singular"], ["ukrainian.morphology.02"], ("родовий",))
    add("ukr.p.4.04", ["ukr.skill.vocative_patronymic"], ["ukrainian.morphology.02"], (), False)
    add("ukr.p.4.05", ["ukr.skill.adjective"], ["ukrainian.morphology.03"], ("прикметник",))
    add("ukr.p.4.06", ["ukr.skill.adjective_comparison"], ["ukrainian.morphology.03"], ("ступен",))
    add("ukr.p.4.07", ["ukr.skill.numeral"], ["ukrainian.morphology.04"], ("числівник",))
    add("ukr.p.4.08", ["ukr.skill.numeral_agreement"], ["ukrainian.morphology.04"], ("числівник",))
    add("ukr.p.4.09", ["ukr.skill.pronoun"], ["ukrainian.morphology.05"], ("займенник",))
    add("ukr.p.4.10", ["ukr.skill.verb"], ["ukrainian.morphology.06"], ("дієслов",))
    add("ukr.p.4.11", ["ukr.skill.participle"], ["ukrainian.morphology.07"], ("дієприкметник",))
    add("ukr.p.4.12", ["ukr.skill.gerund"], ["ukrainian.morphology.07"], ("дієприслівник",))
    add("ukr.p.4.13", ["ukr.skill.adverb"], ["ukrainian.morphology.08"], ("прислівник",))
    add("ukr.p.4.14", ["ukr.skill.function_words"], ["ukrainian.morphology.09"], ("службов",))
    add("ukr.p.4.15", ["negation", "ukr.skill.orthography", "particles"], ["ukrainian.morphology.09"], ("не ",), kw=["«не»", " не ", "частк"])
    add("ukr.p.5.01", ["ukr.skill.word_combination"], ["ukrainian.syntax.01"], ("синтаксис",))
    add("ukr.p.5.02", ["ukr.skill.sentence_structure"], ["ukrainian.syntax.02"], ("синтаксис",), kw=["підмет", "присуд"])
    add("ukr.p.5.03", ["ukr.skill.sentence_structure"], ["ukrainian.syntax.02"], ("синтаксис",), kw=["тире", "означення", "приклад"])
    add("ukr.p.5.04", ["ukr.skill.one_member_sentence"], ["ukrainian.syntax.03"], (), False)
    add("ukr.p.5.05", ["ukr.skill.homogeneous_members"], ["ukrainian.syntax.04"], ("однорідн",))
    add("ukr.p.5.06", ["ukr.skill.address_parenthetical"], ["ukrainian.syntax.05"], ("вставн",))
    add("ukr.p.5.07", ["ukr.skill.detached_modifiers"], ["ukrainian.syntax.06"], ("відокремлен",))
    add("ukr.p.5.08", ["ukr.skill.detached_adverbials"], ["ukrainian.syntax.06"], ("відокремлен",))
    add("ukr.p.5.09", ["ukr.skill.compound_sentence"], ["ukrainian.syntax.07"], ("складносуряд",))
    add("ukr.p.5.10", ["ukr.skill.complex_sentence"], ["ukrainian.syntax.08"], ("складнопідряд",))
    add("ukr.p.5.11", ["ukr.skill.asyndetic_sentence"], ["ukrainian.syntax.09"], ("безсполучник",))
    add("ukr.p.5.12", ["ukr.skill.punctuation", "ukr.skill.comma", "ukr.skill.dash"], ["ukrainian.syntax.10"], ("пунктуац",), kw=["сурядн", "підрядн", "безсполучник", "зв’язк", "різними видами"], excl=["діалог", "прям"])
    add("ukr.p.5.13", ["ukr.skill.direct_speech"], ["ukrainian.speech.03"], ("пряма мова",))
    add("ukr.p.6.01", ["ukr.skill.stylistics"], ["ukrainian.style.01", "ukrainian.style.02"], (), False, kw=["стил", "публіцист", "офіційно-ділов", "науков", "розмовн"], excl=["троп", "метонім", "епітет", "метафор"])
    add("ukr.p.6.02", ["ukr.skill.speech_types"], ["ukrainian.speech.01"], (), False)
    add("ukr.p.6.03", ["ukr.skill.text_cohesion"], ["ukrainian.speech.02"], (), False)
    add("ukr.p.6.04", ["ukr.skill.grammar_editing"], ["ukrainian.style.02"], (), False)
    add("ukr.p.7.01", [], [], (), False, rationale="Поза НМТ-2026 (література)")
    add("ukr.p.7.02", [], [], (), False, rationale="Поза НМТ-2026 (література)")

    # --- HISTORY (64) ---
    hist_map = {
        "01": (["hist.ancient.01"] if False else ["history.ancient.01"], ["chronology", "dates_events"], ["періодизац", "столітт", "тисячолітт", "археолог"]),
        "02": (["history.ancient.04"], ["ancient_history"], ["трипіл", "скіф", "сармат", "античн", "слов’ян", "киммер"]),
        "03": (["history.rus.01", "history.rus.02", "history.rus.03", "history.rus.04"], ["kyivan_rus"], ["київ", "русь", "олег", "ігор", "ольга", "святослав", "володимир", "ярослав", "руська правда"]),
        "04": (["history.rus.05", "history.rus.06", "history.rus.07"], ["galicia_volhynia"], ["галицько", "романовичі", "данило", "монгол", "батий", "золота орда"]),
        "05": (["history.early_modern.01", "history.early_modern.02"], ["lithuanian_period", "lithuanian_polish_era"], ["литов", "кревськ", "городель", "кримськ", "гіре", "острозьк"]),
        "06": (["history.early_modern.03", "history.early_modern.04"], ["cossacks"], ["люблінськ", "берестейськ", "річ посполит", "запорозьк", "січ", "вишневецьк", "реєстров"]),
        "07": (["history.early_modern.05", "history.early_modern.09"], [], ["сагайдачн", "хотин", "могила", "косинськ", "наливайк", "павлюк", "ордин"]),
        "08": (["history.early_modern.06"], ["khmelnytsky", "khmelnytsky_war"], ["хмельницьк", "жовті води", "зборів", "берестеч", "переяслав", "1648"]),
        "09": (["history.early_modern.07"], ["ruin", "ruina"], ["руїна", "виговськ", "конотоп", "андрусі", "дорошенко", "вічний мир"]),
        "10": (["history.early_modern.08"], ["mazepa"], ["мазепа", "орлик", "конституц", "полтав", "скоропад", "апостол"]),
        "11": (["history.early_modern.08", "history.early_modern.09"], [], ["розумовськ", "коліївщ", "гайдамак", "опришк", "зруйнування січі", "1775", "поділи польщ"]),
        "12": (["history.imperial.01", "history.imperial.02"], [], ["російськ", "декабрист", "кирило-мефод", "кріпацтв", "1812", "микола"]),
        "13": (["history.imperial.01", "history.imperial.05"], ["first_half_19c"], ["руська трійця", "русалка дністрова", "весна народів", "1848", "габсбург"]),
        "14": (["history.imperial.03", "history.imperial.06"], ["national_revival"], ["котляревськ", "шевченко", "остроград", "харківськ", "київськ"]),
        "15": (["history.imperial.04"], ["19c_second_half"], ["громад", "драгоманов", "валуєвськ", "емськ", "1861", "руп"]),
        "16": (["history.imperial.05"], [], ["москвофіл", "народовц", "радикальн", "франко", "просвіт", "нтш", "галичин", "буковин"]),
        "17": (["history.imperial.06"], ["culture"], ["театр корифеїв", "лісенок", "лисенко", "українка", "коцюбинськ", "модерн"]),
        "18": (["history.twentieth.01"], [], ["міхновськ", "столипін", "дума", "1905", "шевченківські"]),
        "19": (["history.twentieth.01"], [], ["шептицький", "січ", "сокіл", "пласт", "виборча реформа"]),
        "20": (["history.twentieth.02"], ["ww1"], ["перша світова", "січові стрільці", "гус", "брусилов", "1914"]),
        "21": (["history.twentieth.03"], ["central_rada", "revolution_1917", "universals"], ["центральна рада", "грушевськ", "універсал", "крути", "берестейський", "скоропадськ"]),
        "22": (["history.twentieth.03"], ["zunr"], ["директорія", "петлюра", "зунр", "акт злуки", "1919", "варшавськ"]),
        "23": (["history.twentieth.04"], [], ["неп", "українізац", "коренізац", "срср", "хвильовий", "вапліте"]),
        "24": (["history.twentieth.04"], ["executed_renaissance"], ["голодомор", "1932", "індустріалізац", "колективізац", "великий терор", "розстріляне"]),
        "25": (["history.twentieth.05"], [], ["ундо", "оун", "пацифікац", "карпатська україна", "волошин", "рига"]),
        "26": (["history.twentieth.06"], ["ww2"], ["друга світова", "упа", "шухевич", "бандера", "бабин яр", "1941", "1944"]),
        "27": (["history.twentieth.07"], ["postwar"], ["відбудова", "вісла", "жданов", "радянізац", "крим", "1946"]),
        "28": (["history.twentieth.08"], ["thaw", "shistdesiatnyky"], ["відлига", "хрущов", "шістдесятник", "симоненко", "1954", "совнаргосп"]),
        "29": (["history.twentieth.08"], ["dissidents", "stagnation"], ["застій", "дисидент", "географі", "гельсінкськ", "чорновіл", "стус", "шелест", "щербицьк"]),
        "30": (["history.twentieth.09"], [], ["перебудова", "чорнобиль", "рух", "суверенітет", "24 серпня", "1991"]),
        "31": (["history.independent.01", "history.independent.02"], ["independent_ukraine"], ["конституція 1996", "гривня", "кравчук", "кучма", "помаранчева", "2004"]),
        "32": (["history.independent.03", "history.independent.04"], [], ["гідності", "2014", "ато", "оос", "2022", "томос", "єс", "нато"]),
    }
    for num, (lessons, sks, kws) in hist_map.items():
        add(f"hist.p.{num}.events", sks + ["hist.skill.chronology", "hist.skill.statehood", "hist.skill.periods", "hist.skill.causes"], lessons, (), False, kws, f"Тема {int(num)}: події та хронологія")
        add(f"hist.p.{num}.people", sks + ["hist.skill.people", "hist.skill.culture", "hist.skill.sources"], lessons, (), False, kws, f"Тема {int(num)}: постаті та культура")

    # --- ENGLISH (30) ---
    add("eng.p.1.01", ["reading_matching", "main_idea"], ["eng.reading.01", "eng.reading.06"], (), False)
    add("eng.p.1.02", ["specific_detail", "b1_reading"], ["eng.reading.02", "eng.reading.07"], (), False)
    add("eng.p.1.03", ["eng.skill.reading", "reading"], ["eng.reading.05"], (), False, kw=["gap", "missing", "blank", "fit", "complete the text", "пропущ"])
    add("eng.p.1.04", ["eng.skill.reading"], ["eng.lexicon.01", "eng.lexicon.05", "eng.travel.01"], (), False, kw=["family", "home", "travel", "health", "hobby", "shop"])
    add("eng.p.1.05", ["eng.skill.reading"], ["eng.lexicon.10", "eng.lexicon.12", "eng.lexicon.13"], (), False, kw=["environment", "media", "science", "city", "weather", "culture"])
    add("eng.p.1.06", ["eng.skill.reading"], ["eng.lexicon.15"], (), False, kw=["school", "education", "job", "career", "university", "work"])
    add("eng.p.2.01", ["eng.skill.cloze", "eng.skill.context_vocabulary", "grammar"], ["eng.grammar_b1.07"], ("злічуван",), kw=["plural", "singular", "uncountable", "countable", "luggage", "furniture", "information", "news", "advice"])
    add("eng.p.2.02", ["eng.skill.articles", "articles"], ["eng.foundation.05", "eng.grammar_b1.06"], ("артикль",))
    add("eng.p.2.03", ["eng.skill.relative_clauses", "eng.skill.pronouns"], ["eng.grammar_b1.08"], ("займенник",))
    add("eng.p.2.04", ["eng.skill.quantifiers"], ["eng.grammar_b1.07"], ("квантифікатор",))
    add("eng.p.2.05", ["eng.skill.comparison", "adjectives"], ["eng.grammar_b1.09"], ("прикметник",))
    add("eng.p.2.06", ["eng.skill.so_such_too_enough"], ["eng.grammar_b1.09"], ("too / enough",))
    add("eng.p.2.07", ["eng.skill.numerals"], [], (), True)
    add("eng.p.2.08", ["present_perfect", "tenses", "verbs"], ["eng.foundation.02", "eng.grammar_b1.02", "eng.grammar_b1.04"], ("час",))
    add("eng.p.2.09", ["past_simple", "past_continuous", "past_perfect"], ["eng.foundation.03", "eng.grammar_b1.03"], ("час",))
    add("eng.p.2.10", ["future_forms"], ["eng.foundation.04", "eng.grammar_b1.05"], ("час",))
    add("eng.p.2.11", ["eng.skill.passive", "passive_voice"], ["eng.grammar_b1.12"], ("пасив",))
    add("eng.p.2.12", ["modals"], ["eng.grammar_b1.10"], ("модальн",))
    add("eng.p.2.13", ["gerund", "infinitive"], ["eng.grammar_b1.13"], ("герундій",))
    add("eng.p.2.14", ["participles"], ["eng.grammar_b1.13"], ("дієприкметник",))
    add("eng.p.2.15", ["eng.skill.conditionals", "conditionals"], ["eng.grammar_b1.11", "eng.grammar_b2.02"], ("умовн",))
    add("eng.p.2.16", ["sequence_of_tenses", "reported_speech"], ["eng.grammar_b2.03"], ("непряма",))
    add("eng.p.2.17", ["word_order", "agreement"], ["eng.grammar_b1.01"], ("узгодження",))
    add("eng.p.2.18", ["prepositions", "dependent_prepositions"], ["eng.grammar_b1.14"], ("прийменник",))
    add("eng.p.2.19", ["linking_words", "conjunctions"], ["eng.grammar_b1.15", "eng.grammar_b2.04"], ("сполучник",))
    add("eng.p.2.20", ["eng.skill.word_formation", "word_formation"], ["eng.grammar_b1.16"], (), False)
    add("eng.p.2.21", ["phrasal_verbs", "collocations"], ["eng.grammar_b2.05"], ("колокац",))
    add("eng.p.2.22", ["eng.skill.context_vocabulary", "eng.skill.cloze", "vocabulary_in_context", "synonyms", "confusable_words"], ["eng.reading.08", "eng.grammar_b2.06"], (), False)
    add("eng.p.3.01", [], [], (), False, rationale="Поза НМТ-2026 (аудіювання)")
    add("eng.p.3.02", [], [], (), False, rationale="Поза НМТ-2026 (письмо)")

    out = {"version": "2026-12-04-elementary", "mappings": m}
    (PROGRAM_DIR / "mapping_2026.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote mapping_2026.json: {len(m)} items")
    return out


if __name__ == "__main__":
    build_mappings()
