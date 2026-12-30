"""Builds docs/, the version of the app that GitHub Pages can serve without a server.

Only texts that may be republished are written: the Tanzil Arabic text, grammar from the
Quranic Arabic Corpus, our own corrections and lists of references. The browser loads the
rest from its owners. Run with: uv run python -m quran_tutor.export_site
"""

import json
import re
import shutil
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select

from . import adhkar, lessons, meanings, prophets, reflect, symbols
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
FILES = ("app.js", "books.js", "deck.js", "namaz.js", "names.js", "recite.js", "reflect.js", "streak.js", "tutor.js", "style.css",
         "icon.svg")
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


def alike(word):
    """Names of the groups a word is in. Words that share one are too close to be options together."""
    texts = word["meanings"]
    names = {("lemma", word["key"].split("#")[0]), ("ur", texts["ur"]), ("hi", texts["hi"])}
    names |= {("en", token) for token in lessons.core(texts["en"])}
    return sorted(names | ({("root", word["root"])} if word["root"] else set()))


@lru_cache(maxsize=1)
def groups():
    """{name: number} for the course. All wrong options come from there, so other groups do not matter."""
    names = [name for word in lessons.words().values() for name in alike(word)]
    return {name: i for i, name in enumerate(dict.fromkeys(names))}


def numbered(words):
    """Words as [number, key, groups, meaning], and their keys as [key, content word, uses]."""
    keys, same_meaning, rows, rooted = {}, {}, [], {}
    frequency = lessons.frequency()
    for word in words:
        key = keys.setdefault(word["key"], len(keys))
        rooted[word["key"]] = int(bool(word["root"]))
        meaning = same_meaning.setdefault(tuple(sorted(word["meanings"].items())), len(same_meaning))
        close = sorted(groups()[name] for name in alike(word) if name in groups())
        rows.append([number_of(*word["ref"]), key, close, meaning])
    return {"words": rows, "keys": [[key, rooted[key], frequency[key]] for key in keys]}


def duas():
    """The duas of the Learn page. Their word meanings are our own, so they can be here."""
    words = [w for verse in lessons.duas().values() for w in verse]
    return {
        **numbered(words),
        "shown": {number_of(*w["ref"]): [w["parts"][0][0], w["say"], w["meanings"]] for w in words},
        "duas": [
            {"id": n, "title": d["title"], "group": d["group"], "translation": {lang: d[lang] for lang in ("en", "ur", "hi")}}
            for n, d in lessons.dua_details().items()
        ],
    }


def course():
    """The lessons as numbers."""
    return {
        **numbered(lessons.words().values()),
        "total": lessons.frequency().total(),
        "juz": lessons.juz_starts(),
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


def chosen_hadiths():
    """The hadiths of the Reflect page: collection, number in the source's files, printed number, book"""
    keys = hadith_keys()
    with Session() as db:
        found = [db.get(Hadith, i) for i in reflect.hadith_ids()]
    return [[h.collection, keys[h.collection, h.number, h.english], h.number, h.book] for h in found]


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


INFO = (
    '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18"/><path d="M24 22v11M24 15v.5"/></svg>'
)


def page():
    html = (HERE / "web" / "index.html").read_text("utf-8")
    for old, new in {
        '<script src="app.js" type="module"></script>':
            '<script src="site.js" type="module"></script>',  # it starts app.js
        '  <link rel="stylesheet" href="style.css">':
            '  <link rel="stylesheet" href="style.css">\n'
            f'  <meta name="content-api" content="{CONTENT_API}">',
        "Ask</a>\n      </div>": f'Ask</a>\n        <a href="about.html">{INFO}About</a>\n      </div>',
        "<body>": '<body class="site">',
    }.items():
        assert html.count(old) == 1, old
        html = html.replace(old, new)
    return html


def about():
    """The About page, with the navigation of the app."""
    nav = re.search(r'<nav class="pages".*?</nav>', page(), re.S)[0]
    nav = re.sub(r' id="go-\w+"', "", nav).replace('href="#/', 'href="./#/')
    nav = nav.replace('href="about.html"', 'href="about.html" aria-current')
    html = (HERE / "site" / "about.html").read_text("utf-8")
    assert html.count("<!-- pages -->") == 1
    return html.replace("<!-- pages -->", nav)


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
    write("duas", duas())
    (data / "juz").mkdir()
    for number in range(1, 31):
        write(f"juz/{number}", numbered(w for verse in lessons.juz(number).values() for w in verse))
    write("adhkar", adhkar.collection())
    write("reflect", reflect.references())
    write("reflect_hadiths", chosen_hadiths())
    write("opening", opening())
    write("prophets", {p: prophets.details(p) for p in prophets.PROPHETS})
    found, books = hadiths()
    write("hadiths", found)
    write("hadith_books", books)
    for name in FILES:
        shutil.copy(HERE / "web" / name, OUT / name)
    for source in (HERE / "site").iterdir():
        shutil.copy(source, OUT / source.name)
    (OUT / "index.html").write_text(page(), "utf-8")
    (OUT / "about.html").write_text(about(), "utf-8")
    (OUT / ".nojekyll").touch()
    size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"Built {OUT}, {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
