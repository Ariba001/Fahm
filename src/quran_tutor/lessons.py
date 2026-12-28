"""What the tutor teaches, and the questions it asks. No AI, everything from the database.

A step holds only references, so a saved lesson can be shown in any language.
"""

import random
import re
from collections import Counter
from functools import lru_cache

from sqlalchemy import select, tuple_

from .db import Session, Surah, Translation, Verse, Word, WordMeaning
from .symbols import LETTERS, with_families

FIRST = [1, *range(114, 104, -1)]  # Al-Fatihah, then the last ten, shortest first
# Known verses that hold most of the 300 commonest words. Each one adds only a few new words.
VERSES = [
    (21, 10), (29, 42), (53, 39), (4, 110), (3, 32), (15, 49), (15, 50), (57, 2), (2, 21), (20, 11),
    (6, 127), (71, 5), (25, 51), (14, 7), (19, 30), (67, 13), (87, 16), (87, 17), (31, 9), (49, 10),
    (20, 46), (5, 9), (45, 30), (85, 11), (3, 190), (6, 160), (68, 7), (82, 19), (43, 76), (3, 8),
    (2, 3), (62, 10), (23, 51), (27, 59), (22, 75), (3, 53), (43, 67), (39, 27), (76, 9), (63, 11),
    (26, 26), (40, 59), (19, 92), (56, 57), (16, 50), (39, 44), (20, 9), (20, 55), (23, 78), (15, 99), (25, 74), (20, 24), (42, 43), (29, 2), (86, 5), (2, 2), (7, 180), (3, 102), (3, 42), (2, 152), (2, 153), (20, 19), (23, 16), (37, 109), (84, 7), (6, 1), (5, 74), (15, 9), (30, 17), (9, 119), (10, 9), (18, 46), (47, 7), (23, 97), (25, 54), (2, 156), (11, 6), (10, 64), (21, 83),
    (37, 79), (55, 19), (55, 22), (64, 13), (76, 3), (29, 57), (6, 162), (6, 163), (26, 83), (55, 60), (34, 28), (2, 255), (17, 82), (47, 24), (25, 71), (92, 13), (33, 41), (28, 56),
]
LAST = [*range(104, 92, -1)]
SURAHS = FIRST + LAST  # taught in full
OPTIONS = 4
ORDER_WORDS = range(3, 13)  # a longer verse is too much to put in order
CHECK = {"letter": 4, "read": 4, "word": 12}

# One dictionary form can have meanings that must be learned one by one. The first meaning
# taught keeps the plain key, and the others are found by their English meaning.
SENSES = {
    "دِين": {"religion": r"religion|faith"},
    "لَهَب": {"flame": r"flame|blaz"},
    "آمَنَ": {"believe": r"believ|faith"},
    "أَغْنَى": {"rich": r"self-suff|rich"},
    "أَحَد": {"any": r"\bany|\bno one"},
    "إِنّ": {"only": r"\bonly\b"},
    "مِن": {"any": r"\bany\b"},
    "ذا": {"this": r"\bthis\b|\bthese\b"},
    "كَفَرَ": {"ungrateful": r"ungrateful|thankless"},
    "خَيْر": {"good": r"\bgood\b", "wealth": r"wealth"},
    "شَرّ": {"worst": r"worst"},
    "كِتاب": {"record": r"record"},
    "مَثَل": {"example": r"example|parable"},
}


def key_of(lemma, text, meaning="", grammar=()):
    """What counts as one word to learn. Pronouns have no dictionary form in the data."""
    if not lemma:
        return "=" + re.sub(r"[^\u0621-\u064a\u0671]", "", text)
    if lemma == "ما" and any("NEG" in part["tags"] for part in grammar):
        return "ما#not"
    for sense, pattern in SENSES.get(lemma, {}).items():
        if re.search(pattern, meaning, re.I):
            return f"{lemma}#{sense}"
    return lemma


@lru_cache(maxsize=1)
def frequency():
    """How often each word occurs in the whole Quran."""
    with Session() as db:
        rows = db.execute(
            select(Word.lemma, Word.text, WordMeaning.text)
            .join(WordMeaning, WordMeaning.word_id == Word.id)
            .where(WordMeaning.language == "en", Word.lemma.is_distinct_from("ما"))
        )
        counts = Counter(key_of(*row) for row in rows)
        for text, grammar in db.execute(select(Word.text, Word.grammar).where(Word.lemma == "ما")):
            counts[key_of("ما", text, grammar=grammar)] += 1
        return counts


@lru_cache(maxsize=1)
def course():
    """{(surah, verse): [word, ...]} in teaching order."""
    order = {part: i for i, part in enumerate([*FIRST, *VERSES, *LAST])}
    with Session() as db:
        rows = db.execute(
            select(Word, Verse.surah_id, Verse.number)
            .join(Verse, Verse.id == Word.verse_id)
            .where(Verse.surah_id.in_(SURAHS) | tuple_(Verse.surah_id, Verse.number).in_(VERSES))
        ).all()
        meanings = {}
        for m in db.scalars(
            select(WordMeaning).where(WordMeaning.word_id.in_([w.id for w, _, _ in rows]))
        ):
            meanings.setdefault(m.word_id, {})[m.language] = m.text
    rows.sort(key=lambda r: (order.get(r[1], order.get((r[1], r[2]))), r[2], r[0].position))
    verses = {}
    for word, surah, number in rows:
        ref = (surah, number, word.position)
        verses.setdefault((surah, number), []).append(
            {
                "ref": ref,
                "key": key_of(word.lemma, word.text, meanings[word.id]["en"], word.grammar),
                "root": word.root,
                "parts": with_families(word.tajweed),
                "say": word.transliteration,
                "audio": word.audio_url,
                "meanings": meanings[word.id],
            }
        )
    return verses


@lru_cache(maxsize=1)
def words():
    """{ref: word} for the whole course."""
    return {w["ref"]: w for verse in course().values() for w in verse}


def find(ref):
    return words()[tuple(ref)]


def places(key, verses=None):
    """Where a word occurs, in all of the course or only in some verses."""
    return [
        w["ref"] for v, ws in course().items() if verses is None or v in verses
        for w in ws if w["key"] == key
    ]


# ---------- Questions ----------

SMALL = {"the", "of", "and", "is", "are", "be", "a", "an", "to", "will"}


def core(text):
    tokens = re.findall(r"[a-z]+", re.sub(r"\(.*?\)|\[.*?\]", "", text.lower()))
    return {t for t in tokens if t not in SMALL} or set(re.findall(r"[a-z]+", text.lower()))


def too_close(a, b):
    """Two words that would make an unfair pair of options."""
    if a["key"].split("#")[0] == b["key"].split("#")[0] or (a["root"] and a["root"] == b["root"]):
        return True
    if core(a["meanings"]["en"]) & core(b["meanings"]["en"]):
        return True
    return any(a["meanings"][lang] == b["meanings"][lang] for lang in ("ur", "hi"))


def choices(ref, mixed_up=()):
    """The right word and three wrong ones. Words this learner has mixed up come first,
    then words of the same type, because "and not" is easy to rule out for a noun."""
    picked = [find(ref)]
    pool = random.sample(list(words().values()), len(words()))
    content = bool(find(ref)["root"])
    pool.sort(key=lambda w: (w["key"] not in mixed_up, bool(w["root"]) != content))
    for word in pool:
        if len(picked) == OPTIONS:
            break
        if not any(too_close(word, p) for p in picked):
            picked.append(word)
    random.shuffle(picked)
    return [w["ref"] for w in picked]


def ask_word(kind, ref, mixed_up=(), verse=None):
    """kind: 'meaning' (Arabic to meaning), 'recall' (meaning to Arabic) or 'gap'."""
    ref = tuple(ref)
    return {"kind": kind, "ref": ref, "key": find(ref)["key"], "options": choices(ref, mixed_up), "verse": verse}


def ask_order(verse):
    """Put the meanings in the order of the Arabic words."""
    right = [w["ref"][2] for w in course()[verse]]
    shuffled = right[:]
    while shuffled == right:
        random.shuffle(shuffled)
    return {"kind": "order", "verse": verse, "options": shuffled}


def verse_steps(verse, known, mixed_up, recite=False):
    """Listen, learn the words, answer questions, build the meaning, compare the tarjuma."""
    first = {}  # each different word once
    for word in course()[verse]:
        first.setdefault(word["key"], word)
    new = [w["ref"] for k, w in first.items() if k not in known]
    # A verse seen before is taught again in full, because it was not understood.
    quiz = new or [w["ref"] for w in first.values()]
    steps = [{"kind": "listen", "verse": verse}, {"kind": "words", "verse": verse, "refs": new}]
    steps += [ask_word("meaning", r, mixed_up(find(r)["key"]), verse) for r in random.sample(quiz, len(quiz))]
    if gaps := [r for r in quiz if find(r)["root"]] or [w["ref"] for w in first.values() if w["root"]]:
        ref = random.choice(gaps)
        steps.append(ask_word("gap", ref, mixed_up(find(ref)["key"]), verse))
    if len(course()[verse]) in ORDER_WORDS:
        steps.append(ask_order(verse))
    if recite:
        steps.append({"kind": "recite", "verse": verse})
    return [*steps, {"kind": "tarjuma", "verse": verse}]


def is_right(step, answer):
    """True or False, or None for a step without a right answer."""
    if step["kind"] in ("meaning", "recall", "gap"):
        return isinstance(answer, int) and 0 <= answer < len(step["options"]) and tuple(
            step["options"][answer]
        ) == tuple(step["ref"])
    if step["kind"] == "order":
        verse = course()[tuple(step["verse"])]
        if not isinstance(answer, list) or sorted(answer) != sorted(step["options"]):
            return False
        # Words with the same meaning may be swapped.
        return [verse[p - 1]["meanings"] for p in answer] == [w["meanings"] for w in verse]
    return None


# ---------- What the learner sees ----------


@lru_cache(maxsize=None)
def surah_name(surah):
    with Session() as db:
        return db.get(Surah, surah).name


def show_word(ref, lang):
    word = find(ref)
    return {
        "parts": word["parts"],
        "say": word["say"],
        "audio": word["audio"],
        "meaning": word["meanings"][lang],
        "uses": frequency()[word["key"]],
    }


def show_verse(verse, lang):
    surah, number = verse
    with Session() as db:
        row, translation = db.execute(
            select(Verse, Translation)
            .join(Translation, Translation.verse_id == Verse.id)
            .where(Verse.surah_id == surah, Verse.number == number, Translation.language == lang)
        ).one()
    return {
        "surah": surah,
        "number": number,
        "label": f"{surah_name(surah)} {surah}:{number}",
        "audio": row.audio_url,
        "translation": translation.text,
        "credit": translation.source,
        "words": [
            {"position": w["ref"][2], **show_word(w["ref"], lang)} for w in course()[tuple(verse)]
        ],
    }


def show(step, lang):
    kind = step["kind"]
    shown = {"kind": kind, "again": step.get("again", False)}
    if step.get("verse"):
        shown["verse"] = show_verse(step["verse"], lang)
    if kind == "words":
        # Every word of the verse: one seen before can have another form and meaning here.
        new = {tuple(r) for r in step["refs"]}
        shown["words"] = [
            {**show_word(w["ref"], lang), "seen": w["ref"] not in new} for w in course()[tuple(step["verse"])]
        ]
    if kind in ("meaning", "recall", "gap"):
        word = show_word(step["ref"], lang)
        surah, number, position = step["ref"]
        shown["from"] = f"{surah_name(surah)} {surah}:{number}"
        # The question must not carry its own answer.
        if kind == "meaning":
            shown["word"] = {k: word[k] for k in ("parts", "say", "audio")}
            shown["options"] = [show_word(r, lang)["meaning"] for r in step["options"]]
        else:
            shown["options"] = [show_word(r, lang)["parts"] for r in step["options"]]
        if kind == "recall":
            shown["meaning"] = word["meaning"]
        if kind == "gap":
            shown["gap"] = position
            shown["verse"]["words"][position - 1] = {"position": position}
        elif "verse" in shown:
            del shown["verse"]
            shown["of_verse"] = True  # so that the verse can be skipped
    if kind == "order":
        verse = course()[tuple(step["verse"])]
        shown["options"] = [
            {"position": p, "meaning": verse[p - 1]["meanings"][lang]} for p in step["options"]
        ]
        for word in shown["verse"]["words"]:
            del word["meaning"]
        del shown["verse"]["translation"]
    return shown


def explain(step, answer, right, lang):
    """What to show after an answer."""
    if right is None:
        return None
    feedback = {"right": right}
    if step["kind"] == "order":
        feedback["verse"] = show_verse(step["verse"], lang)
        return feedback
    feedback["word"] = show_word(step["ref"], lang)
    if not right and isinstance(answer, int) and 0 <= answer < len(step["options"]):
        feedback["chosen"] = show_word(step["options"][answer], lang)
    return feedback


# ---------- Level check ----------


def level_check(lang):
    """Letters, reading and common words. Answers are sent back with these ids."""
    letters = [c for c in LETTERS if c in "بتثجحخدذرزسشصضطظعغفقكلمنهوي"]
    questions = []
    for char in random.sample(letters, CHECK["letter"]):
        others = random.sample([c for c in letters if c != char], OPTIONS - 1)
        options = random.sample([char, *others], OPTIONS)
        questions.append(
            {"kind": "letter", "id": char, "letter": char,
             "options": [{"id": c, "text": LETTERS[c][0]} for c in options]}
        )
    unique = {}
    for word in words().values():
        unique.setdefault(word["key"], word)
    rooted = [w for w in unique.values() if w["root"]]
    for word in random.sample(rooted, CHECK["read"]):
        others = random.sample([w for w in rooted if w["say"] != word["say"]], OPTIONS - 1)
        options = random.sample([word, *others], OPTIONS)
        questions.append(
            {"kind": "read", "id": word["key"], "parts": word["parts"],
             "options": [{"id": w["key"], "text": w["say"]} for w in options]}
        )
    common = sorted(rooted, key=lambda w: -frequency()[w["key"]])[: CHECK["word"] * 3]
    for word in random.sample(common, CHECK["word"]):
        questions.append(
            {"kind": "word", "id": word["key"], "parts": word["parts"],
             "options": [{"id": find(r)["key"], "text": find(r)["meanings"][lang]}
                         for r in choices(word["ref"])]}
        )
    return questions
