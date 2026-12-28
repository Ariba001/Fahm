"""The adhkar page. The texts are in adhkar.toml; Quran duas take their Arabic from the database."""

import tomllib
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select

from .db import Session, Verse, Word


def quran_words(surah, verse, first, last):
    with Session() as db:
        return " ".join(
            db.scalars(
                select(Word.text)
                .join(Verse, Verse.id == Word.verse_id)
                .where(Verse.surah_id == surah, Verse.number == verse, Word.position.between(first, last))
                .order_by(Word.position)
            )
        )


@lru_cache(maxsize=1)
def collection():
    """[{title, duas: [...]}, ...] with the duas numbered through the whole page."""
    groups, number = [], 0
    for group in tomllib.loads(Path(__file__).with_suffix(".toml").read_text("utf-8"))["group"]:
        duas = []
        for dua in group["dua"]:
            number += 1
            dua = {"number": number, **dua}
            if "quran" in dua:
                surah, verse, first, last = dua.pop("quran")
                dua |= {"arabic": quran_words(surah, verse, first, last), "verse": f"{surah}/{verse}"}
            duas.append(dua)
        groups.append({"title": group["title"], "duas": duas})
    return groups
