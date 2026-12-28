"""Corrections to the source's word meanings, kept in meanings.tsv.

The file is written into the database when it is built, and again whenever the
file changes, so every page shows the same meanings.
"""

import re
import sys
from pathlib import Path
from zlib import crc32

from sqlalchemy import select, text

from .db import Session, Verse, Word, WordMeaning, engine

FILE = Path(__file__).with_name("meanings.tsv")
NOTES = ("translated", "corrected", "check")


def load():
    """[((surah, verse, word), language, meaning, note), ...]"""
    rows = []
    for line in FILE.read_text("utf-8").splitlines():
        if line and not line.startswith("#"):
            ref, language, meaning, note = line.split("\t")
            rows.append((tuple(map(int, ref.split(":"))), language, meaning, note))
    return rows


def apply():
    """Write the corrections into the database. Does nothing if they are already there."""
    version = crc32(FILE.read_bytes()) & 0x7FFFFFFF
    with engine.connect() as connection:
        if connection.scalar(text("PRAGMA user_version")) == version:
            return 0
    rows = load()
    with Session.begin() as db:
        ids = {
            (surah, verse, position): word_id
            for word_id, surah, verse, position in db.execute(
                select(Word.id, Verse.surah_id, Verse.number, Word.position).join(Verse, Verse.id == Word.verse_id)
            )
        }
        for ref, language, meaning, _ in rows:
            db.merge(WordMeaning(word_id=ids[ref], language=language, text=meaning))
        db.execute(text(f"PRAGMA user_version = {version}"))
    return len(rows)


def to_check(out=sys.stdout):
    """List the meanings a teacher should read, with their verses."""
    with Session() as db:
        for (surah, verse, position), language, meaning, note in load():
            if note == "check":
                word = db.execute(
                    select(Word.text, WordMeaning.text)
                    .join(Verse, Verse.id == Word.verse_id)
                    .join(WordMeaning, WordMeaning.word_id == Word.id)
                    .where(Verse.surah_id == surah, Verse.number == verse, Word.position == position)
                    .where(WordMeaning.language == "en")
                ).one()
                arabic = re.sub(r"\s+", " ", word[0])
                print(f"{surah}:{verse}\t{arabic}\t{word[1]}\t{language}\t{meaning}", file=out)


if __name__ == "__main__":  # uv run python -m quran_tutor.meanings
    apply()
    to_check()
