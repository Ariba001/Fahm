import json
from uuid import uuid4

import pytest

from quran_tutor.db import DB_PATH
from quran_tutor.search import INDEX_DIR

if not DB_PATH.exists() or not (INDEX_DIR / "hadith.version").exists():
    pytest.skip("data not built", allow_module_level=True)

from fake_groq import FakeGroq, good_answers
from fastapi.testclient import TestClient

from quran_tutor import chat_agent
from quran_tutor.api import app
from quran_tutor.chat_agent import find_errors, full_source, label, named_sources, only_references


@pytest.fixture
def groq(monkeypatch, tmp_path):
    fake = FakeGroq(good_answers())
    monkeypatch.setenv("GROQ_API_KEY", "test")
    monkeypatch.setenv("GROQ_API_BASE", fake.url)
    monkeypatch.setattr(chat_agent, "GRAPH", chat_agent.open_graph(tmp_path / "chats.db"))
    yield fake
    fake.close()


def run(message, thread=None):
    events = list(chat_agent.ask(message, thread or str(uuid4())))
    return [e["step"] for e in events if "step" in e], events[-1].get("result")


def test_full_answer(groq):
    steps, result = run("What do the Quran and hadith say about patience?")
    assert steps[0] == "plan" and steps[-1] == "write"
    assert {"quran_researcher", "hadith_researcher"} <= set(steps)
    assert [p["sources"] for p in result["paragraphs"]] == [[1, 2], [3]]
    kinds = [s["kind"] for s in result["sources"]]
    assert kinds == ["quran", "quran", "hadith"]
    assert result["sources"][0]["words"] and result["sources"][2]["arabic"]
    assert result["written_by_ai"] and not result["doubts"]


def test_second_question_starts_clean_but_remembers(groq):
    thread = str(uuid4())
    _, first = run("What about patience?", thread)
    _, second = run("And in hardship?", thread)
    assert len(second["sources"]) == len(first["sources"])  # nothing left over
    plans = [b for b in groq.requests if groq.name(b) == "Plan"]
    assert "What about patience?" in plans[1]["messages"][-1]["content"]
    run("A new chat")
    plans = [b for b in groq.requests if groq.name(b) == "Plan"]
    assert "What about patience?" not in plans[2]["messages"][-1]["content"]


def test_reference_needs_no_model(groq):
    _, result = run("Show me 2:255")
    assert groq.requests == []
    assert [s["label"] for s in result["sources"]] == ["Al-Baqarah 2:255"]
    assert run("bukhari 1")[1]["sources"][0]["label"] == "Sahih al-Bukhari 1"
    missing = run("show 2:999")[1]
    assert not missing["sources"] and "could not find" in missing["paragraphs"][0]["text"]
    assert groq.requests == []


def test_question_about_a_named_verse_uses_that_verse(groq):
    _, result = run("What does 2:255 teach us?")
    assert result["sources"][0]["label"] == "Al-Baqarah 2:255"


def test_unrelated_question(groq):
    plan = good_answers()["Plan"](None)
    groq.answers["Plan"] = lambda b: {**plan, "about_islam": False}
    steps, result = run("Who won the football?")
    assert groq.names() == ["Plan"] and not result["sources"]
    assert result["paragraphs"][0]["text"] == chat_agent.OFF_TOPIC["en"]


def test_nothing_relevant_is_admitted(groq):
    groq.answers["Selection"] = lambda b: {"relevant": []}
    _, result = run("Something obscure")
    assert "Answer" not in groq.names()
    assert result["paragraphs"][0]["text"] == chat_agent.NOT_FOUND["en"]


def test_bad_draft_is_fixed_or_withheld(groq):
    good, bad = groq.answers["Answer"], []

    def invents_a_source_once(body):
        bad.append(body)
        answer = good(body)
        if len(bad) == 1:
            answer["paragraphs"][0]["sources"] = [99]
        return answer

    groq.answers["Answer"] = invents_a_source_once
    steps, result = run("Patience?")
    assert "retry" in steps and result["written_by_ai"]
    assert "do not exist: [99]" in bad[1]["messages"][-1]["content"]

    groq.answers["Answer"] = lambda b: {
        "enough": True, "paragraphs": [{"text": "No source here.", "sources": []}],
    }
    _, result = run("Patience?")
    assert not result["written_by_ai"] and result["sources"]
    assert result["paragraphs"][0]["text"] == chat_agent.SOURCES_ONLY["en"]


def test_a_doubted_paragraph_is_never_shown(groq):
    good = groq.answers["Answer"]

    def three(body):
        answer = good(body)
        answer["paragraphs"].append({"text": "A wrong claim.", "sources": answer["paragraphs"][0]["sources"][:1]})
        return answer

    groq.answers["Answer"] = three
    groq.answers["AnswerReview"] = lambda b: {"approved": False, "problems": ["Unsupported."], "wrong": [3]}
    steps, result = run("Patience?")
    assert "3. A wrong claim." in groq.requests[-1]["messages"][-1]["content"]
    assert "retry" not in steps and len(result["paragraphs"]) == 2 and not result["doubts"]

    groq.answers["Answer"] = lambda b: {
        "enough": True, "paragraphs": [{"text": "A wrong claim.", "sources": [1]}],
    }
    groq.answers["AnswerReview"] = lambda b: {"approved": False, "problems": ["Unsupported."], "wrong": [1]}
    steps, result = run("Patience?")
    assert "retry" in steps and result["paragraphs"][0]["text"] == chat_agent.SOURCES_ONLY["en"]


def test_other_languages_are_translated_after_the_check(groq):
    plan = groq.answers["Plan"]
    groq.answers["Plan"] = lambda b: {**plan(b), "language": "ur"}
    _, result = run("صبر کیا ہے؟")
    assert groq.names()[-3:] == ["Answer", "AnswerReview", "Translated"]
    prompt = groq.requests[-1]["messages"][-1]["content"]
    assert "صبر کیا ہے؟" in prompt and "patien = صبر" in prompt and "orphan" not in prompt
    assert [p["text"] for p in result["paragraphs"]] == ["ترجمہ 1", "ترجمہ 2"]
    assert result["language"] == "ur" and [p["sources"] for p in result["paragraphs"]] == [[1, 2], [3]]
    groq.answers["Translated"] = lambda b: {"paragraphs": ["ایک"]}  # one is missing
    _, result = run("صبر کیا ہے؟")
    assert result["language"] == "en" and "Patience" in result["paragraphs"][0]["text"]


def test_personal_ruling_points_to_a_scholar(groq):
    plan = good_answers()["Plan"](None)
    groq.answers["Plan"] = lambda b: {**plan, "personal_ruling": True, "language": "ur"}
    _, result = run("کیا میرے لیے جائز ہے؟")
    assert result["advice"] == chat_agent.SCHOLAR["ur"]
    assert result["sources"][0]["text_language"] == "ur"


def test_personal_ruling_without_an_answer_still_points_to_a_scholar(groq):
    plan = groq.answers["Plan"]
    groq.answers["Plan"] = lambda b: {**plan(b), "personal_ruling": True}
    groq.answers["Selection"] = lambda b: {"relevant": []}
    _, result = run("Is my divorce valid?")
    assert not result["sources"] and "scholar" in result["advice"]


def test_only_english_phrases_are_searched():
    assert chat_agent.search_phrases(["दान", "charity", " ", "giving to the poor"]) == [
        "charity",
        "giving to the poor",
    ]


def test_every_part_of_a_prophets_story_is_offered(groq):
    plan = groq.answers["Plan"]
    groq.answers["Plan"] = lambda b: {
        **plan(b), "overview": True, "person": "Ibrahim",
        "topics": [f"Ibrahim episode {n}" for n in range(9)],
    }
    run("Tell me the story of prophet Ibrahim")
    choices = [b["messages"][-1]["content"] for b in groq.requests if groq.name(b) == "Selection"]
    quran = next(c for c in choices if "Quran verses" in c)
    # the debate with the king, the four birds, the fire and the guests
    for words in ("argued with Abraham", "give life to the dead", "coolness and safety", "guests of Abraham"):
        assert words in quran
    assert "Abraham episode 7" in quran and "Abraham episode 8" not in quran
    for person in ("Moses", "Joseph", "Mary"):
        assert 0 < len(chat_agent.mentions(person)) <= chat_agent.MAX_MENTIONS
    assert chat_agent.mentions("") == []


def test_chosen_verses_come_with_their_neighbours():
    with chat_agent.Session() as db:
        by_name = {label({"kind": "quran", "id": i}): i for i in db.scalars(chat_agent.select(chat_agent.Verse.id))}
    state = {
        "plan": {"named": []},
        "found": [
            {"kind": "quran", "id": by_name[f"Quran {v}"], "text": "chosen"}
            for v in ("37:104", "37:102", "2:1")
        ],
    }
    sources = chat_agent.numbered(state)
    chosen = [label(s) for s in sources.values() if not s.get("nearby")]
    assert sorted(chosen) == ["Quran 2:1", "Quran 37:102", "Quran 37:104"]
    names = [label(s) for s in sources.values()]
    assert len(names) == len(set(names))
    assert "Quran 37:103" in names and "Quran 2:3" in names
    assert not any(n.startswith("Quran 1:") for n in names)  # stays inside the surah


def test_an_invalid_reply_is_tried_again(groq):
    groq.invalid_replies = 1
    _, result = run("What about patience?")
    assert result["written_by_ai"]
    assert groq.names().count("Plan") == 2


def test_one_failing_researcher_does_not_stop_the_answer(groq):
    groq.always_invalid = lambda body: "You select hadiths" in body["messages"][-1]["content"]
    groq.answers["Answer"] = lambda b: {
        "enough": True, "paragraphs": [{"text": "Patience is praised.", "sources": [1]}],
    }
    _, result = run("What about patience?")
    assert result["written_by_ai"] and result["sources"][0]["kind"] == "quran"


def test_find_errors():
    verse = named_sources("2:153")[0]
    draft = lambda text, cited=(1,): {"paragraphs": [{"text": text, "sources": list(cited)}]}
    sources = {1: verse}
    assert find_errors(draft("Seek help through patience and prayer."), sources) == []
    assert find_errors(draft('It says "seek help through patience and prayer".'), sources) == []
    assert "quotation" in find_errors(draft('It says "patience is the key to all relief".'), sources)[0]
    assert "verse number" in find_errors(draft("As 3:200 also says."), sources)[0]
    assert "vowelled" in find_errors(draft("قُلْ هُوَ ٱللَّهُ أَحَدٌ"), sources)[0]
    assert not find_errors(draft("یہ براہِ راست والدین کے حقِ مالی معاونت سے متعلق ہے"), sources)
    assert not find_errors(draft("من يكذب يُعَدّ من الظالمين ويُلقى عليه اللوم"), sources)


def test_reading_references():
    names = [label(s) for s in named_sources("compare 94:5-6 with Sahih Muslim 8a and Bukhari hadith 13")]
    assert names == ["Quran 94:5", "Quran 94:6", "Sahih al-Bukhari 13", "Sahih Muslim 8a"] or set(names) == {
        "Quran 94:5", "Quran 94:6", "Sahih al-Bukhari 13", "Sahih Muslim 8a"}
    assert only_references("Show me 2:255 please") and not only_references("Explain 2:255")
    assert full_source(named_sources("muslim 2564b")[0], "hi")["url"] == "https://sunnah.com/muslim:2564b"


def test_requests_fit_the_free_plan(groq):
    run("What do the Quran and hadith say about patience?")
    budget = {}
    for body in groq.requests:
        assert body["response_format"]["json_schema"]["strict"]
        size = len(json.dumps(body, ensure_ascii=False)) // 4
        budget[body["model"]] = budget.get(body["model"], 0) + size
    assert max(budget.values()) < 6000, budget


def test_api_checks_input(groq):
    client = TestClient(app)
    assert client.post("/api/chat", json={"message": "", "thread": str(uuid4())}).status_code == 422
    assert client.post("/api/chat", json={"message": "hi", "thread": "x"}).status_code == 422
    reply = client.post("/api/chat", json={"message": "2:255", "thread": str(uuid4())})
    assert json.loads(reply.text.splitlines()[-1])["result"]["sources"][0]["verse"] == 255
