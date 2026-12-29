"""Checks on the Namaz page: the Arabic must be in the source named beside it."""

import json
import shutil
import subprocess

import pytest
from sqlalchemy import select
from test_adhkar import letters

from quran_tutor import export_site
from quran_tutor.adhkar import quran_words
from quran_tutor.db import Hadith, Session

if not shutil.which("node"):
    pytest.skip("Node.js is not installed", allow_module_level=True)

SCRIPT = "import(process.argv[1]).then((m) => console.log(JSON.stringify([m.PARTS, ['en', 'ur', 'hi'].map((l) => m.namazHtml(l, ''))])))"
PAGE = export_site.HERE / "web" / "namaz.js"
PARTS, PAGES = json.loads(
    subprocess.run(["node", "-e", SCRIPT, PAGE], capture_output=True, text=True, timeout=60, check=True).stdout
)
STEPS = [step for part in PARTS for step in part["steps"]]
RECITED = [text for step in STEPS for text in step["recite"]]


def hadith(place):
    book, number = place.split(":")
    with Session() as db:
        return db.scalars(select(Hadith).where(Hadith.collection == book, Hadith.number == number)).one()


def test_every_step_is_complete():
    assert len(STEPS) == 13  # the page speaks of "steps 10 to 12"
    assert [s["name"][0] for s in STEPS[8:12]] == ["Second sajdah", "Tashahhud", "Durood and dua", "Salam"]
    for step in STEPS:
        assert all(len(step[key]) == 3 and all(step[key]) for key in ("name", "how")) and step["recite"]
    assert all(len(line) == 5 and all(line) for text in RECITED for line in text["lines"])
    assert not any("undefined" in page for page in PAGES)


def test_quran_is_the_text_of_the_quran():
    surahs = {t["quran"]: [line[0] for line in t["lines"]] for t in RECITED if "quran" in t}
    assert set(surahs) == {1, 112}
    for surah, lines in surahs.items():
        assert lines == [quran_words(surah, verse, 1, 99) for verse in range(1, len(lines) + 1)]


def test_recitations_are_in_the_hadith():
    checked = [t for t in RECITED if "hadith" in t]
    assert len(checked) >= 9
    for text in checked:
        arabic = letters(hadith(text["hadith"]).arabic)
        for line in text["lines"]:
            assert letters(line[0]) in arabic, (text["hadith"], line[1])


def test_every_source_exists():
    for step in STEPS:
        for place in step["sources"]:
            assert hadith(place)
