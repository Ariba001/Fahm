import pytest

from sqlalchemy import select

from quran_tutor.db import DB_PATH, Session, Verse

if not DB_PATH.exists():
    pytest.skip("database not built", allow_module_level=True)

from fastapi.testclient import TestClient

from quran_tutor.api import app
from quran_tutor.words import meaning_key

client = TestClient(app)


def find_word(surah, verse, position):
    verses = client.get(f"/api/surahs/{surah}").json()["verses"]
    word_id = verses[verse - 1]["words"][position - 1]["id"]
    return client.get(f"/api/words/{word_id}").json()


def test_surahs():
    surahs = client.get("/api/surahs").json()
    assert len(surahs) == 114
    assert surahs[0]["name"] == "Al-Fatihah"


@pytest.mark.parametrize("lang", ["en", "ur", "hi"])
def test_surah_in_every_language(lang):
    verses = client.get("/api/surahs/112", params={"lang": lang}).json()["verses"]
    assert len(verses) == 4
    assert all(v["translation"] and v["words"][0]["meaning"] for v in verses)


def test_missing_items():
    assert client.get("/api/surahs/115").status_code == 404
    assert client.get("/api/words/0").status_code == 404
    assert client.get("/api/surahs/1", params={"lang": "xx"}).status_code == 422


def test_ummah_changes_meaning_between_surahs():
    word = find_word(12, 45, 7)
    assert word["root"] == "أ م م"
    groups = word["occurrences"]["groups"]
    assert groups[0]["here"] and len(groups) > 1
    assert groups[0]["meaning"] == "period"
    assert {"nation", "community", "religion"} <= {g["meaning"] for g in groups[1:]}


def test_meaning_key_ignores_filler():
    assert meaning_key("(is) a nation,") == meaning_key("the nation") == "nation"


def test_app_is_served():
    assert "Fahm" in client.get("/").text


def test_the_opening_pages():
    pages = client.get("/api/opening").json()
    assert [len(pages["1"]), len(pages["2"])] == [7, 5]
    with Session() as db:
        for surah, verses in pages.items():
            rows = db.scalars(select(Verse.text).where(Verse.surah_id == int(surah), Verse.number <= len(verses)))
            for shown, text in zip(verses, rows, strict=True):
                assert text.endswith(shown)  # 2:1 also holds the bismillah
