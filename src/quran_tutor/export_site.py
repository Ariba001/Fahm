"""Builds docs/, the version of the app that GitHub Pages can serve without a server.

Only texts that may be republished are written: the Tanzil Arabic text, grammar from the
Quranic Arabic Corpus, our own corrections and lists of references. The browser loads the
rest from its owners. Run with: uv run python -m quran_tutor.export_site
"""

import json
import shutil
from collections import defaultdict
from pathlib import Path

from sqlalchemy import select

from . import adhkar, lessons, meanings, prophets, symbols
from .api import opening, surahs
from .db import DATA_DIR, Hadith, Session, Verse, Word, WordMeaning
from .grammar import describe
from .ingest import RECITER, TRANSLATIONS
from .ingest_hadith import COLLECTIONS, standard_number
from .tutor import SCHEDULER
from .words import meaning_key

HERE = Path(__file__).parent
OUT = HERE.parents[1] / "docs"
EXAMPLES = 5
# Where the browser asks for verses: the address of backend/ on Cloudflare.
CONTENT_API = "https://fahm.mmargus.workers.dev"


def number_of(surah, verse, position):
    return surah * 1_000_000 + verse * 1000 + position


def quran():
    """{surah: [verse, ...]}, the usage groups, and the kinds of grammar."""
    fixes = defaultdict(dict)
    for ref, language, meaning, _ in meanings.load():
        fixes[ref][language] = meaning
    kinds, entries = {}, {}
    text = defaultdict(lambda: defaultdict(list))
    groups = defaultdict(lambda: defaultdict(list))
    with Session() as db:
        rows = db.execute(
            select(Word, Verse.surah_id, Verse.number, WordMeaning.text)
            .join(Verse, Verse.id == Word.verse_id)
            .join(WordMeaning, WordMeaning.word_id == Word.id)
            .where(WordMeaning.language == "en")
            .order_by(Verse.surah_id, Verse.number, Word.position)
        ).all()
    for word, surah, verse, gloss in rows:
        ref = (surah, verse, word.position)
        item = {"text": word.text}
        item["grammar"] = [
            [g["text"], kinds.setdefault((g["label"], g["details"]), len(kinds))] for g in describe(word.grammar)
        ]
        if word.root:
            item["root"] = word.root
        if word.lemma:
            item["lemma"] = word.lemma
            item["entry"] = entries.setdefault((word.lemma, word.root), len(entries))
            groups[item["entry"]][meaning_key(gloss)].append((number_of(*ref), item))
        if ref in fixes:
            item["fixes"] = fixes[ref]
        text[surah][verse].append(item)
    usage = []
    for entry in range(len(entries)):
        ordered = sorted(groups[entry].values(), key=lambda items: -len(items))
        for i, items in enumerate(ordered):
            for _, item in items:
                item["group"] = i
        usage.append([[len(items), *(number for number, _ in items[:EXAMPLES])] for items in ordered])
    return {s: list(verses.values()) for s, verses in text.items()}, usage, list(kinds)


def course():
    """The lessons as numbers. Words that share a group are too close to be options together."""
    groups, same_meaning, keys = {}, {}, {}
    group = lambda *name: groups.setdefault(name, len(groups))  # noqa: E731
    words = []
    frequency = lessons.frequency()
    for ref, word in lessons.words().items():
        texts = word["meanings"]
        close = {group("lemma", word["key"].split("#")[0])}
        close |= {group("en", token) for token in sorted(lessons.core(texts["en"]))}
        close |= {group("ur", texts["ur"]), group("hi", texts["hi"])}
        if word["root"]:
            close.add(group("root", word["root"]))
        key = keys.setdefault(word["key"], len(keys))
        meaning = same_meaning.setdefault(tuple(sorted(texts.items())), len(same_meaning))
        words.append([number_of(*ref), key, sorted(close), meaning])
    rooted = {w["key"]: int(bool(w["root"])) for w in lessons.words().values()}
    return {
        "words": words,
        "keys": [[key, rooted[key], frequency[key]] for key in keys],
        "total": frequency.total(),
        "first": lessons.FIRST,
        "verses": [f"{s}:{v}" for s, v in lessons.VERSES],
        "last": lessons.LAST,
        "check": lessons.CHECK,
        "order": [lessons.ORDER_WORDS.start, lessons.ORDER_WORDS.stop - 1],
        "fsrs": {"parameters": SCHEDULER.parameters, "retention": SCHEDULER.desired_retention},
    }


def hadith_keys():
    """{(collection, printed number, English text): number in the source's files}"""
    keys = {}
    for collection in COLLECTIONS:
        source = json.loads((DATA_DIR / "raw" / f"hadith_english_{collection}.json").read_text("utf-8"))
        for row in source["hadiths"]:
            keys[collection, standard_number(collection, row), row["text"].strip()] = row["hadithnumber"]
    return keys


def hadiths():
    keys, books = hadith_keys(), {}
    with Session() as db:
        rows = {h.id: h for h in db.scalars(select(Hadith))}
    found = {}
    for prophet, ids in prophets.hadiths().items():
        found[prophet] = [
            [h.collection, keys[h.collection, h.number, h.english], h.number, books.setdefault(h.book, len(books))]
            for h in (rows[i] for i in ids)
        ]
    return found, list(books)


def info(kinds):
    return {
        "surahs": surahs(),
        "translations": TRANSLATIONS,
        "reciter": RECITER,
        "grammar": kinds,
        "signs": symbols.guide(),
        "tables": {
            "letters": symbols.LETTERS, "vowels": symbols.VOWELS, "marks": symbols.MARKS,
            "stops": symbols.STOPS, "places": symbols.PLACES, "tajweed": symbols.TAJWEED,
            "iqlab": symbols.IQLAB, "saktah": symbols.SAKTAH, "seen": symbols.SEEN,
        },
    }


def page():
    html = (HERE / "web" / "index.html").read_text("utf-8")
    for old, new in {
        '<script src="app.js" type="module"></script>':
            '<script src="site.js" type="module"></script>',  # it starts app.js
        '  <link rel="stylesheet" href="style.css">':
            '  <link rel="stylesheet" href="style.css">\n'
            f'  <meta name="content-api" content="{CONTENT_API}">',
        '<a href="#/ask" id="go-ask">Ask</a>': '<a href="#/ask" id="go-ask">Ask</a><a href="about.html">About</a>',
        "<body>": '<body class="site">',
    }.items():
        assert html.count(old) == 1, old
        html = html.replace(old, new)
    return html


def main():
    data = OUT / "data"
    if data.exists():
        shutil.rmtree(data)
    (data / "quran").mkdir(parents=True)

    def write(name, value):
        (data / f"{name}.json").write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), "utf-8")

    text, usage, kinds = quran()
    for surah, verses in text.items():
        write(f"quran/{surah}", verses)
    write("usage", usage)
    write("info", info(kinds))
    write("course", course())
    write("adhkar", adhkar.collection())
    write("opening", opening())
    write("prophets", {p: prophets.details(p) for p in prophets.PROPHETS})
    found, books = hadiths()
    write("hadiths", found)
    write("hadith_books", books)
    for name in ("app.js", "books.js", "names.js", "tutor.js", "recite.js", "style.css"):
        shutil.copy(HERE / "web" / name, OUT / name)
    for source in (HERE / "site").iterdir():
        shutil.copy(source, OUT / source.name)
    (OUT / "index.html").write_text(page(), "utf-8")
    (OUT / ".nojekyll").touch()
    size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"Built {OUT}, {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
