"""The Reflect page: verses, hadiths, words and stories to slide through. No AI is involved."""

import tomllib
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select

from .db import Hadith, Session, Verse, Word, WordMeaning
from .prophets import described, parse
from .symbols import with_families

CHOSEN = tomllib.loads(Path(__file__).with_suffix(".toml").read_text("utf-8"))
HADITHS = [(collection, number) for collection in ("bukhari", "muslim") for number in CHOSEN[collection]]
WORDS = [tuple(map(int, place.split(":"))) for place in CHOSEN["words"]]


def references():
    """What the page can show. The hadiths and words are asked for by their place in the list."""
    return {
        "verses": [described(*parse(verses)) for verses in CHOSEN["verses"]],
        "stories": [
            {"title": title, "prophet": prophet, **described(*parse(verses))}
            for title, verses, prophet in CHOSEN["stories"]
        ],
        "hadiths": len(HADITHS),
        "words": [described(surah, verse, verse) | {"position": p} for surah, verse, p in WORDS],
    }


@lru_cache(maxsize=1)
def hadith_ids():
    with Session() as db:
        ids = {(h.collection, h.number): h.id for h in db.scalars(select(Hadith))}
    return [ids[chosen] for chosen in HADITHS]


def word(place, language):
    surah, verse, position = WORDS[place]
    with Session() as db:
        found, meaning = db.execute(
            select(Word, WordMeaning.text)
            .join(Verse, Verse.id == Word.verse_id)
            .join(WordMeaning, (WordMeaning.word_id == Word.id) & (WordMeaning.language == language))
            .where(Verse.surah_id == surah, Verse.number == verse, Word.position == position)
        ).one()
    return {
        "parts": with_families(found.tajweed), "say": found.transliteration, "audio": found.audio_url,
        "meaning": meaning, "root": " ".join(found.root) if found.root else None,
    }
