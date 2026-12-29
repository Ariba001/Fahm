"""Checks on the Reflect page: every reference exists, reads well on a card, and is the same on the site."""

import json

import pytest

from quran_tutor.db import DB_PATH

if not DB_PATH.exists():
    pytest.skip("database not built", allow_module_level=True)

from fastapi.testclient import TestClient

from quran_tutor import export_site, prophets, reflect
from quran_tutor.api import app

client = TestClient(app)
CHOSEN = client.get("/api/reflect").json()


def test_nothing_is_listed_twice():
    for kind in ("verses", "bukhari", "muslim", "words"):
        assert len(set(reflect.CHOSEN[kind])) == len(reflect.CHOSEN[kind])


@pytest.mark.parametrize("lang", ["en", "ur", "hi"])
def test_every_card_has_its_text(lang):
    for p in CHOSEN["verses"] + CHOSEN["stories"]:
        verses = client.get(f"/api/passages/{p['surah']}/{p['first']}/{p['last']}?lang={lang}").json()
        assert [v["number"] for v in verses] == list(range(p["first"], p["last"] + 1))
        assert all(v["words"] and v["text"] for v in verses)
    for place in range(CHOSEN["hadiths"]):
        h = client.get(f"/api/reflect/hadith/{place}?lang={lang}").json()
        assert h["arabic"] and h["url"] and 40 < len(h["text"]) < 900, h["label"]
    for place in range(len(CHOSEN["words"])):
        w = client.get(f"/api/reflect/word/{place}?lang={lang}").json()
        assert w["parts"] and w["say"] and w["audio"] and w["meaning"] and w["root"]


def test_what_is_not_listed_is_not_found():
    assert client.get(f"/api/reflect/hadith/{CHOSEN['hadiths']}").status_code == 404
    assert client.get(f"/api/reflect/word/{len(CHOSEN['words'])}").status_code == 404


def test_each_story_is_part_of_its_prophets_page():
    for story in CHOSEN["stories"]:
        page = prophets.details(story["prophet"])
        passages = [p for e in page["events"] for p in e["passages"]] + page["also_named"]
        assert any(p["surah"] == story["surah"] and p["first"] <= story["first"] and story["last"] <= p["last"] for p in passages), story


def test_the_site_has_the_same_cards():
    saved = {name: json.loads((export_site.OUT / "data" / f"{name}.json").read_text("utf-8")) for name in ("reflect", "reflect_hadiths")}
    assert saved["reflect"] == CHOSEN
    assert [(collection, number) for collection, _, number, _ in saved["reflect_hadiths"]] == reflect.HADITHS
