import json

import pytest
from sqlalchemy import select

from quran_tutor.db import DB_PATH, Explanation, Session, Verse, Word

if not DB_PATH.exists():
    pytest.skip("database not built", allow_module_level=True)

from fake_groq import FakeGroq, good_answers
from fastapi.testclient import TestClient

from quran_tutor import tafsir, word_agent
from quran_tutor.api import app
from quran_tutor.words import load_usages


@pytest.fixture(scope="module")
def ummah():
    with Session() as db:
        return db.scalar(
            select(Word.id)
            .join(Verse, Verse.id == Word.verse_id)
            .where(Verse.surah_id == 12, Verse.number == 45, Word.position == 7)
        )


@pytest.fixture
def groq(monkeypatch):
    fake = FakeGroq(good_answers())
    monkeypatch.setenv("GROQ_API_KEY", "test")
    monkeypatch.setenv("GROQ_API_BASE", fake.url)
    monkeypatch.setattr(word_agent, "VERSION", "test")
    yield fake
    fake.close()
    with Session.begin() as db:
        for row in db.scalars(select(Explanation).where(Explanation.version == "test")):
            db.delete(row)


def run(word_id):
    events = list(word_agent.explain(word_id, "en"))
    return [e["step"] for e in events if "step" in e], events[-1].get("result")


def test_full_run(groq, ummah):
    steps, result = run(ummah)
    assert steps[0] == "collect" and steps[-1] == "write"
    assert steps.count("read_context") == 2  # 12 usages in two parallel batches
    assert result["approved"] and result["total"] == 64
    here, other = result["senses"]
    assert here["here"] and here["usages"] == [{"word_id": ummah, "surah": 12, "verse": 45}]
    assert not other["here"] and len(other["usages"]) == 11
    assert "remembered" in result["tafsir"]["quote"]
    assert sorted(groq.names()) == [
        "Readings", "Readings", "Review", "Study", "TafsirFinding", "search_tafsir",
    ]
    search_result = next(m for b in groq.requests for m in b["messages"] if m["role"] == "tool")
    assert "remembered" in search_result["content"]


def test_result_is_saved(groq, ummah):
    run(ummah)
    calls = len(groq.requests)
    steps, result = run(ummah)
    assert steps == [] and result and len(groq.requests) == calls


def test_bad_grouping_is_sent_back(groq, ummah):
    good, tries = groq.answers["Study"], []

    def first_draft_forgets_usages(body):
        tries.append(body)
        study = good(body)
        if len(tries) == 1:
            study["senses"].pop()
        return study

    groq.answers["Study"] = first_draft_forgets_usages
    steps, result = run(ummah)
    assert "retry" in steps and result["approved"]
    assert "are in no group" in tries[1]["messages"][-1]["content"]


def test_reviewer_doubts_are_shown_and_not_saved(groq, ummah):
    groq.answers["Review"] = lambda b: {"approved": False, "problems": ["Groups overlap"]}
    _, result = run(ummah)
    assert not result["approved"] and result["doubts"] == ["Groups overlap"]
    assert groq.names().count("Study") == word_agent.MAX_ATTEMPTS
    assert word_agent.saved(ummah, "en") is None


def test_invented_quote_is_dropped(groq, ummah):
    groq.answers["TafsirFinding"] = lambda b: {
        "found": True, "says": "Something", "quote": "words that the commentary never says",
    }
    assert run(ummah)[1]["tafsir"] is None


def test_code_checks():
    word = {"text": "أُمَّةٍ", "lemma": "أُمَّة"}
    usages = [{"number": 1}, {"number": 2}]
    sense = {"meaning": "time", "explanation": "", "usages": [1, 2]}
    draft = {"here": "", "link": "", "senses": [sense]}
    assert word_agent.find_errors(draft, usages, word) == []
    bad = {**draft, "senses": [{**sense, "usages": [1, 1, 9]}]}
    assert len(word_agent.find_errors(bad, usages, word)) == 3
    written = {**draft, "here": "قُلْ هُوَ ٱللَّهُ أَحَدٌ"}
    assert word_agent.find_errors(written, usages, word) == ["Do not write vowelled Arabic text"]


def test_sample_covers_rare_meanings(ummah):
    word, usages = load_usages(ummah, 12)
    assert usages[0]["word_id"] == ummah and len(usages) == 12
    assert len({(u["surah"], u["verse"]) for u in usages}) == 12
    assert any("religion" in u["gloss"] for u in usages)


def test_tafsir_search():
    hits = tafsir.search(12, 45, "remembered forgetfulness years")
    assert any("remembered" in h for h in hits)
    assert tafsir.contains_quote(12, 45, hits[0][:80])
    assert tafsir.search(12, 45, "remembered") and not tafsir.contains_quote(12, 45, "made up words here")


def test_missing_key_gives_a_clear_message(monkeypatch, ummah):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.setattr(word_agent, "VERSION", "test")
    response = TestClient(app).post(f"/api/words/{ummah}/explain")
    last = json.loads(response.text.strip().splitlines()[-1])
    assert "GROQ_API_KEY" in last["error"]


def test_requests_fit_groq_rules(groq, ummah):
    """Strict mode needs closed objects with every field required, and the free
    plan allows 8,000 tokens a minute per model."""
    run(ummah)

    def objects(node):
        if isinstance(node, dict):
            if node.get("type") == "object":
                yield node
            for value in node.values():
                yield from objects(value)
        elif isinstance(node, list):
            for value in node:
                yield from objects(value)

    budget = {}
    for body in groq.requests:
        if "response_format" in body:
            schema = body["response_format"]["json_schema"]
            assert schema["strict"]
            for obj in objects(schema["schema"]):
                assert obj["additionalProperties"] is False
                assert set(obj["required"]) == set(obj["properties"])
        size = len(json.dumps(body, ensure_ascii=False)) // 4
        budget[body["model"]] = budget.get(body["model"], 0) + size
    assert len(budget) == 2 and max(budget.values()) < 5000, budget
