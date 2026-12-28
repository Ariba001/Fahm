import pytest

from quran_tutor.db import DB_PATH, Hadith, Session, Verse

if not DB_PATH.exists():
    pytest.skip("data not built", allow_module_level=True)

from collections import Counter

from fastapi.testclient import TestClient
from sqlalchemy import select

from quran_tutor import prophets
from quran_tutor.api import app
from quran_tutor.prophets import PROPHETS, details, hadiths, named_verses, names_in_quran, parse

# How often each name occurs in the Quran, as commonly counted.
KNOWN = {
    "adam": 25, "idris": 2, "nuh": 43, "hud": 7, "salih": 9, "ibrahim": 69, "lut": 27,
    "ismail": 12, "ishaq": 17, "yaqub": 16, "yusuf": 27, "ayyub": 4, "shuayb": 11,
    "musa": 136, "harun": 20, "dawud": 16, "sulayman": 17, "ilyas": 3, "alyasa": 2,
    "yunus": 4, "zakariya": 7, "yahya": 5, "isa": 25, "muhammad": 5,
}


def test_names_match_the_known_counts():
    counts = Counter()
    for prophet in PROPHETS.values():
        lemmas = {prophets.normalize("NFC", x) for x in prophet.get("lemmas", [])}
        verses = set(named_verses(prophet["id"]))
        counts[prophet["id"]] = sum(
            lemma in lemmas and (s, n) in verses for lemma, s, n in names_in_quran()
        )
    assert {k: counts[k] for k in KNOWN} == KNOWN
    assert len(PROPHETS) == 25


def test_every_reference_exists():
    with Session() as db:
        verses = set(db.execute(select(Verse.surah_id, Verse.number)).tuples())
        known = {f"{c} {n}" for c, n in db.execute(select(Hadith.collection, Hadith.number))}
    for prophet in PROPHETS.values():
        for _, *references in prophet["events"]:
            for surah, first, last in map(parse, references):
                assert first <= last < first + 60
                assert {(surah, n) for n in range(first, last + 1)} <= verses
        assert set(prophet.get("also", [])) <= known


def test_no_verse_that_names_a_prophet_is_left_out():
    for prophet_id in PROPHETS:
        d = details(prophet_id)
        passages = [p for e in d["events"] for p in e["passages"]] + d["also_named"]
        shown = {(p["surah"], n) for p in passages for n in range(p["first"], p["last"] + 1)}
        assert set(named_verses(prophet_id)) <= shown


def test_narrators_are_not_mistaken_for_prophets():
    with Session() as db:
        ids = {f"{c} {n}": i for i, c, n in db.execute(select(Hadith.id, Hadith.collection, Hadith.number))}
    found = hadiths()
    assert ids["bukhari 3364"] in found["ibrahim"]  # Hagar and Zamzam
    assert ids["muslim 1360a"] in found["ibrahim"]  # "Ibrahim declared Mecca sacred"
    assert ids["muslim 695a"] not in found["ibrahim"]  # a narrator
    assert ids["bukhari 1043"] not in found["ibrahim"]  # the son of Prophet Muhammad
    assert ids["bukhari 11"] not in found["musa"]  # Abu Musa
    assert ids["bukhari 305"] not in found["adam"]  # "daughters of Adam"
    assert ids["muslim 2380a"] in found["musa"]  # Musa and al-Khadir
    assert not found["shuayb"]
    assert all(len(v) == len(set(v)) for v in found.values())


def test_api():
    client = TestClient(app)
    assert [p["id"] for p in client.get("/api/prophets").json()][:3] == ["adam", "idris", "nuh"]
    assert "The four birds" in [e["title"] for e in client.get("/api/prophets/ibrahim").json()["events"]]
    assert client.get("/api/prophets/nobody").status_code == 404
    verses = client.get("/api/passages/12/4/6?lang=ur").json()
    assert [v["number"] for v in verses] == [4, 5, 6] and verses[0]["words"] and verses[0]["text"]
    assert client.get("/api/passages/2/1/286").status_code == 422
    assert client.get("/api/passages/200/1/2").status_code == 404
    first = client.get("/api/prophets/musa/hadiths").json()
    second = client.get("/api/prophets/musa/hadiths?start=10").json()
    assert first["total"] > 100 and len(first["hadiths"]) == 10
    assert not {h["label"] for h in first["hadiths"]} & {h["label"] for h in second["hadiths"]}
