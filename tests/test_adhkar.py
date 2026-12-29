"""Checks on the adhkar page: every source marked as checked must hold the text."""

import json
import re
from unicodedata import normalize

import pytest
from sqlalchemy import select

from quran_tutor.db import DB_PATH, Hadith, Session

if not DB_PATH.exists():
    pytest.skip("database not built", allow_module_level=True)

from quran_tutor import adhkar, export_site

DUAS = [dua for group in adhkar.collection() for dua in group["duas"]]


def letters(text):
    """Arabic without vowel marks, punctuation, or the different ways to write alif and ya."""
    text = "".join(c for c in normalize("NFD", text) if "\u0621" <= c <= "\u064a" and c != "\u0640" or c in "\u0671 ")
    return re.sub(r"\s+", " ", text.replace("\u0671", "ا").replace("ى", "ي")).strip()


def test_every_dua_is_complete():
    assert [d["number"] for d in DUAS] == list(range(1, 26))
    assert len({d["id"] for d in DUAS}) == len(DUAS)
    for dua in DUAS:
        assert all(dua[key].strip() for key in ("title", "arabic", "roman", "en", "ur", "hi", "source")), dua["number"]
        assert dua.get("kind") in (None, "weak", "personal")


def test_quran_duas_use_the_words_of_the_verse():
    found = {d["verse"]: letters(d["arabic"]) for d in DUAS if "verse" in d}
    assert found == {
        "28/16": letters("رَبِّ إِنِّي ظَلَمْتُ نَفْسِي فَاغْفِرْ لِي"),
        "2/127": letters("رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ"),
        "28/24": letters("رَبِّ إِنِّي لِمَا أَنْزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ"),
    }


@pytest.mark.parametrize("dua", [d for d in DUAS if "hadith" in d], ids=lambda d: d["hadith"])
def test_hadith_duas_are_in_the_hadith(dua):
    book, number = dua["hadith"].split(":")
    with Session() as db:
        hadith = db.scalars(select(Hadith).where(Hadith.collection == book, Hadith.number == number)).one()
    if number == "2698":  # it names the dhikr without spelling it out
        assert letters("يسبح مائة تسبيحة") in letters(hadith.arabic)
    else:
        assert letters(dua["arabic"]) in letters(hadith.arabic)


def test_the_site_has_the_same_texts():
    assert json.loads((export_site.OUT / "data" / "adhkar.json").read_text("utf-8")) == adhkar.collection()
