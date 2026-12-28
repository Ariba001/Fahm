"""Checks on the corrected word meanings, over the whole Quran."""

import re

import pytest
from sqlalchemy import func, select

from quran_tutor.db import DB_PATH, Session, Verse, Word, WordMeaning

if not DB_PATH.exists():
    pytest.skip("database not built", allow_module_level=True)

from quran_tutor import meanings


@pytest.fixture(scope="module", autouse=True)
def applied():
    meanings.apply()


def test_the_file_is_well_formed():
    rows = meanings.load()
    assert len({(ref, language) for ref, language, _, _ in rows}) == len(rows)
    for ref, language, meaning, note in rows:
        assert language in ("en", "ur", "hi") and note in meanings.NOTES
        assert meaning and meaning == meaning.strip(), ref


def test_every_correction_is_in_the_database():
    with Session() as db:
        saved = {
            ((surah, verse, position), language): text
            for surah, verse, position, language, text in db.execute(
                select(Verse.surah_id, Verse.number, Word.position, WordMeaning.language, WordMeaning.text)
                .join(Word, Word.verse_id == Verse.id)
                .join(WordMeaning, WordMeaning.word_id == Word.id)
            )
        }
    for ref, language, meaning, _ in meanings.load():
        assert saved[ref, language] == meaning
    assert meanings.apply() == 0  # nothing left to do


def test_every_word_has_a_meaning_in_its_own_language():
    with Session() as db:
        words = db.scalar(select(func.count(Word.id)))
        for language in ("en", "ur", "hi"):
            texts = db.scalars(select(WordMeaning.text).where(WordMeaning.language == language)).all()
            assert len(texts) == words
            if language != "en":
                assert not [t for t in texts if re.search("[A-Za-z]", t) or not t.strip()]
