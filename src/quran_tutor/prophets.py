"""Where the Quran, Bukhari and Muslim tell of each prophet. No AI is involved.

The events in prophets.toml are fixed references. Every other verse that names a
prophet is found from the grammar data, so none can be missed.
"""

import re
import tomllib
from functools import lru_cache
from pathlib import Path
from unicodedata import normalize

from sqlalchemy import select

from .db import Hadith, Session, Surah, Translation, Verse, Word
from .symbols import with_families

PROPHETS = {
    p["id"]: p
    for p in tomllib.loads(Path(__file__).with_suffix(".toml").read_text("utf-8"))["prophet"]
}
# The hadith books' own chapters on the prophets come first.
MAIN_BOOKS = {("bukhari", "Prophets"): 0, ("muslim", "The Book of Virtues"): 1}


def parse(reference):
    """'12:4-6' -> (12, 4, 6)"""
    surah, _, verses = reference.partition(":")
    first, _, last = verses.partition("-")
    return int(surah), int(first), int(last or first)


@lru_cache(maxsize=1)
def surah_names():
    with Session() as db:
        return dict(db.execute(select(Surah.id, Surah.name)).all())


def described(surah, first, last):
    verses = str(first) if first == last else f"{first}-{last}"
    return {
        "surah": surah,
        "first": first,
        "last": last,
        "label": f"{surah_names()[surah]} {surah}:{verses}",
    }


@lru_cache(maxsize=1)
def names_in_quran():
    """(name, surah, verse) for each proper name. Salih the prophet is one, "righteous" is not."""
    with Session() as db:
        rows = db.execute(
            select(Word.lemma, Word.grammar, Verse.surah_id, Verse.number)
            .join(Verse, Verse.id == Word.verse_id)
            .where(Word.lemma.is_not(None))
        )
        return [
            (normalize("NFC", lemma), surah, number)
            for lemma, grammar, surah, number in rows
            if any("PN" in part["tags"] for part in grammar)
        ]


@lru_cache(maxsize=None)
def named_verses(prophet_id):
    """Every (surah, verse) that names the prophet, in order."""
    prophet = PROPHETS[prophet_id]
    found = {parse(r)[:2] for r in prophet.get("named", [])}
    # Marks on one letter can be stored in any order, so compare a standard form.
    lemmas = {normalize("NFC", lemma) for lemma in prophet.get("lemmas", [])}
    found |= {(s, n) for lemma, s, n in names_in_quran() if lemma in lemmas}
    return sorted(found - {parse(r)[:2] for r in prophet.get("not_named", [])})


@lru_cache(maxsize=1)
def hadiths():
    """Ids of the hadiths for each prophet, the main chapters first."""
    found = {}
    with Session() as db:
        rows = db.execute(
            select(Hadith.id, Hadith.collection, Hadith.number, Hadith.book, Hadith.english)
            .order_by(Hadith.id)
        ).all()
    for prophet in PROPHETS.values():
        pattern = re.compile(prophet["hadith"]) if "hadith" in prophet else None
        also = set(prophet.get("also", []))
        books = {tuple(b) for b in prophet.get("books", [])}
        matches = [
            row
            for row in rows
            if (pattern and pattern.search(row.english))
            or f"{row.collection} {row.number}" in also
            or (row.collection, row.book) in books
        ]
        matches.sort(key=lambda r: MAIN_BOOKS.get((r.collection, r.book), 2))
        found[prophet["id"]] = [row.id for row in matches]
    return found


def overview():
    return [
        {
            "id": p["id"],
            "name": p["name"],
            "english": p.get("english"),
            "arabic": p["arabic"],
            "verses": len(named_verses(p["id"])),
            "events": len(p["events"]),
            "hadiths": len(hadiths()[p["id"]]),
        }
        for p in PROPHETS.values()
    ]


def details(prophet_id):
    prophet = PROPHETS[prophet_id]
    events = [
        {"title": title, "passages": [parse(r) for r in references]}
        for title, *references in prophet["events"]
    ]
    told = {(s, n) for e in events for s, a, b in e["passages"] for n in range(a, b + 1)}
    others = []  # verses that name him outside the events, neighbours joined
    for surah, number in named_verses(prophet_id):
        if (surah, number) in told:
            continue
        if others and others[-1][0] == surah and others[-1][2] == number - 1:
            others[-1][2] = number
        else:
            others.append([surah, number, number])
    return {
        **next(p for p in overview() if p["id"] == prophet_id),
        "events": [
            {"title": e["title"], "passages": [described(*p) for p in e["passages"]]}
            for e in events
        ],
        "also_named": [described(*p) for p in others],
        "hadith_note": prophet.get("hadith_note"),
    }


def passage(surah, first, last, language):
    """The exact text of some verses in a row."""
    with Session() as db:
        verses = db.execute(
            select(Verse.id, Verse.number, Translation.text, Translation.source)
            .join(Translation, Translation.verse_id == Verse.id)
            .where(
                Verse.surah_id == surah,
                Verse.number.between(first, last),
                Translation.language == language,
            )
            .order_by(Verse.number)
        ).all()
        words = {v.id: [] for v in verses}
        for verse_id, tajweed in db.execute(
            select(Word.verse_id, Word.tajweed)
            .where(Word.verse_id.in_(words))
            .order_by(Word.verse_id, Word.position)
        ):
            words[verse_id].append(with_families(tajweed))
    return [
        {"number": v.number, "words": words[v.id], "text": v.text, "credit": v.source}
        for v in verses
    ]
