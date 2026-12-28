"""Checks on the built database. Skipped until `uv run quran-tutor-load` has run."""

import pytest
from sqlalchemy import func, select

from quran_tutor.db import DB_PATH, Session, Verse, Word
from quran_tutor.symbols import SMALL_MEEMS, is_iqlab, printed

pytestmark = pytest.mark.skipif(not DB_PATH.exists(), reason="database not built")


@pytest.fixture(scope="module")
def verses():
    with Session() as db:
        words = {}
        for verse_id, text in db.execute(
            select(Word.verse_id, Word.text).order_by(Word.verse_id, Word.position)
        ):
            words.setdefault(verse_id, []).append(text)
        return [
            (v.surah_id, v.number, v.text, words[v.id])
            for v in db.scalars(select(Verse).order_by(Verse.surah_id, Verse.number))
        ]


def test_complete():
    with Session() as db:
        assert db.scalar(select(func.count(Verse.id))) == 6236


def test_words_rebuild_the_exact_tanzil_text(verses):
    for surah, number, text, words in verses:
        joined = " ".join(words)
        if joined != text:
            assert number == 1 and surah not in (1, 9), (surah, number)
            assert text.endswith(" " + joined) and len(text.split()) - len(joined.split()) == 4


def test_iqlab_always_comes_before_ba(verses):
    checked = 0
    for surah, number, _, words in verses:
        text = " ".join(words)
        for i, ch in enumerate(text):
            if ch in SMALL_MEEMS and is_iqlab(text[i - 1], ch):
                following = next((c for c in text[i + 1 :] if "\u0628" <= c <= "\u064a"), None)
                # At the end of a verse the next letter is in the following verse.
                assert following in ("ب", None), (surah, number)
                checked += following == "ب"
    assert checked > 400


def test_coloured_words_keep_every_tanzil_sign():
    with Session() as db:
        for text, tajweed in db.execute(select(Word.text, Word.tajweed)):
            shown = "".join(part for part, _ in tajweed)
            assert shown.replace(" ", "") == printed(text).replace(" ", "")


def test_word_audio_is_numbered_by_word():
    """The source's own addresses also count pause signs, and play a later word."""
    with Session() as db:
        rows = db.execute(
            select(Verse.surah_id, Verse.number, Word.position, Word.audio_url).join(Word, Word.verse_id == Verse.id)
        )
        for surah, number, position, url in rows:
            assert url.endswith(f"/{surah:03}_{number:03}_{position:03}.mp3")
