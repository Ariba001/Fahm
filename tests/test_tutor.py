from datetime import UTC, datetime, timedelta

import pytest

from quran_tutor.db import DB_PATH

if not DB_PATH.exists():
    pytest.skip("data not built", allow_module_level=True)

from fastapi.testclient import TestClient

from quran_tutor import api, lessons
from quran_tutor.tutor import MAX_REVIEWS, LessonMoved, Memory, Tutor

LANGS = ("en", "ur", "hi")


class Learner(Tutor):
    """A tutor whose clock we can move."""

    clock = datetime(2027, 1, 1, 12, tzinfo=UTC)

    def now(self):
        return self.clock

    def sleep(self, days=1):
        self.clock += timedelta(days=days)

    def step(self, lesson):
        values = self.state(lesson).values
        return values["steps"][values["at"]]


def right_answer(step):
    if step["kind"] in ("meaning", "recall", "gap"):
        return [tuple(o) for o in step["options"]].index(tuple(step["ref"]))
    if step["kind"] == "order":
        return sorted(step["options"])
    return True


def wrong_answer(step):
    if step["kind"] in ("meaning", "recall", "gap"):
        return (right_answer(step) + 1) % 4
    return step["options"] if step["kind"] == "order" else False


def study(tutor, answer=right_answer, lang="en"):
    view = tutor.start(lang)
    kinds = []
    while "step" in view:
        step = tutor.step(view["lesson"])
        kinds.append(step["kind"])
        assert len(kinds) < 200
        view = tutor.answer(view["lesson"], view["number"], answer(step), lang)
    return view["done"], kinds


@pytest.fixture
def tutor(tmp_path):
    return Learner(tmp_path)


def test_every_meaning_is_in_its_own_language():
    assert len(lessons.course()) == 55
    for word in lessons.words().values():
        assert all(word["meanings"].get(lang) for lang in LANGS)
        for lang in ("ur", "hi"):
            assert not any(c.isascii() and c.isalpha() for c in word["meanings"][lang]), word


def test_options_are_fair():
    for ref in lessons.words():
        options = [lessons.find(r) for r in lessons.choices(ref)]
        assert len(options) == 4 and lessons.find(ref) in options
        assert len({w["key"] for w in options}) == 4
        for lang in LANGS:
            assert len({w["meanings"][lang] for w in options}) == 4


def test_first_lesson(tutor):
    done, kinds = study(tutor)
    assert kinds[:3] == ["listen", "words", "meaning"] and kinds[-1] == "tarjuma"
    assert done["right"] == done["asked"] and not done["missed"]
    assert done["passed"][0] == "Al-Fatihah 1:1"
    progress = tutor.progress("en")
    assert progress["words"]["known"] >= 3 and progress["coverage"] > 3 and progress["due"] == 0


def test_questions_do_not_give_the_answer_away(tutor):
    for lang in LANGS:
        ref = (1, 2, 3)
        shown = lessons.show(lessons.ask_word("meaning", ref, verse=(1, 2)), lang)
        assert "verse" not in shown and "meaning" not in shown["word"]
        shown = lessons.show(lessons.ask_word("gap", ref, verse=(1, 2)), lang)
        assert shown["verse"]["words"][2] == {"position": 3}
        shown = lessons.show(lessons.ask_order((1, 2)), lang)
        assert "translation" not in shown["verse"] and "meaning" not in shown["verse"]["words"][0]


def test_words_come_back_later_when_known_and_sooner_when_not(tutor):
    study(tutor)
    with tutor.session() as db:
        first = {m.key: m.due for m in db.query(Memory)}
    assert min(first.values()) > tutor.today()
    tutor.sleep(3)
    assert len(tutor.due()) == len(first)
    missed = []

    def one_mistake(step):
        if step["kind"] in ("meaning", "recall") and not missed and step["key"] in first:
            missed.append(step["key"])
            return wrong_answer(step)
        return right_answer(step)

    done, kinds = study(tutor, one_mistake)
    assert kinds[0] in ("meaning", "recall") and len(done["missed"]) == 1
    with tutor.session() as db:
        due = {m.key: m.due for m in db.query(Memory) if m.key in first}
    assert due[missed[0]] < min(d for k, d in due.items() if k != missed[0])
    assert len(tutor.progress("en")["mixed_up"]) == 1


def test_a_failed_verse_is_taught_again(tutor):
    done, kinds = study(tutor, wrong_answer)
    assert done["repeat"] and not done["passed"]
    assert tutor.progress("en")["next_verse"] == "Al-Fatihah 1:1"
    done, _ = study(tutor)
    assert done["passed"][0] == "Al-Fatihah 1:1"


def test_a_lesson_continues_after_a_restart_in_another_language(tutor, tmp_path):
    view = tutor.start("en")
    for _ in range(3):
        view = tutor.answer(view["lesson"], view["number"], right_answer(tutor.step(view["lesson"])), "en")
    again = Learner(tmp_path).start("ur")
    assert (again["lesson"], again["number"]) == (view["lesson"], 3)
    assert again["step"]["options"] != view["step"]["options"]


def test_a_double_click_is_ignored(tutor):
    view = tutor.start("en")
    tutor.answer(view["lesson"], 0, True, "en")
    with pytest.raises(LessonMoved):
        tutor.answer(view["lesson"], 0, True, "en")


def test_no_answer_counts_as_wrong(tutor):
    done, _ = study(tutor, lambda s: None)
    assert done["right"] == 0 and done["asked"] > 0
    assert tutor.progress("en")["mixed_up"] == []


def test_the_whole_course_can_be_finished(tutor):
    lessons_taken, longest = 0, 0
    while tutor.progress("en")["next_verse"]:
        _, kinds = study(tutor)
        longest = max(longest, len(kinds))
        lessons_taken += 1
        tutor.sleep()
        assert lessons_taken < 60
    progress = tutor.progress("hi")
    assert progress["words"]["known"] == progress["words"]["course"]
    assert progress["coverage"] > 30
    assert all(s["passed"] == s["verses"] for s in progress["surahs"])
    assert longest <= MAX_REVIEWS + 45
    study(tutor)  # only reviews, or nothing at all


def test_level_check(tutor):
    questions = lessons.level_check("ur")
    assert [q["kind"] for q in questions] == ["letter"] * 4 + ["read"] * 4 + ["word"] * 12
    assert all(q["id"] in [o["id"] for o in q["options"]] and len(q["options"]) == 4 for q in questions)
    tutor.place([{"kind": q["kind"], "id": q["id"], "chosen": q["id"]} for q in questions])
    progress = tutor.progress("en")
    assert progress["learner"] == {"pace": 7, "reads": True} and progress["words"]["known"] == 12
    tutor.place([])
    assert tutor.progress("en")["learner"] == {"pace": 3, "reads": False}


def test_api(tutor, monkeypatch):
    monkeypatch.setattr(api, "TUTOR", tutor)
    client = TestClient(api.app)
    assert client.get("/api/tutor").json()["learner"] is None
    assert client.post("/api/tutor/check", json={"answers": []}).json()["learner"]["pace"] == 3
    view = client.post("/api/tutor/lesson?lang=hi").json()
    body = {"lesson": view["lesson"], "number": 0, "answer": True}
    assert client.post("/api/tutor/answer?lang=hi", json=body).json()["number"] == 1
    assert client.post("/api/tutor/answer?lang=hi", json=body).status_code == 409
    assert client.post("/api/tutor/answer", json={**body, "lesson": "nope"}).status_code == 409


def test_recitation_is_part_of_a_lesson_only_when_it_can_be_heard(tmp_path, tutor):
    assert "recite" not in study(tutor)[1]
    done, kinds = study(Learner(tmp_path / "other", lambda: True))
    assert "recite" in kinds and done["right"] == done["asked"]


def test_weak_sounds_are_remembered_until_learned(tutor):
    tutor.recited(["ح", "ح", "ق"], [{"word": 1, "expected": "ح", "heard": "ه", "sure": True}, {"word": 2, "missing": True}])
    assert tutor.progress("en")["sounds"] == [{"letter": "ح", "heard": "ه", "right": 1, "times": 2}]
    tutor.recited(["ح"] * 10, [])
    assert tutor.progress("en")["sounds"] == []


def test_recite_api(tutor, monkeypatch):
    monkeypatch.setattr(api, "TUTOR", tutor)
    client = TestClient(api.app)
    sound = b"\0\0" * 16000
    monkeypatch.setattr(api.recitation, "available", lambda: False)
    assert client.get("/api/recite").json() == {"available": False}
    assert client.post("/api/recite/112/1", content=sound).status_code == 503
    monkeypatch.setattr(api.recitation, "available", lambda: True)
    problem = {"word": 4, "expected": "ح", "heard": "ه", "sure": True}
    asked = []

    def check(surah, verse, wave, word, count):
        asked.append((surah, verse, len(wave), word, count))
        return ["ح"], [problem]

    monkeypatch.setattr(api.recitation, "check", check)
    assert client.post("/api/recite/112/1?word=4", content=sound).json() == {"problems": [problem]}
    assert asked == [(112, 1, 16000, 4, 4)]
    assert tutor.progress("en")["sounds"][0]["letter"] == "ح"
    assert client.post("/api/recite/112/1?word=5", content=sound).status_code == 404
    assert client.post("/api/recite/112/9", content=sound).status_code == 404
    assert client.post("/api/recite/112/1", content=b"").status_code == 422
    assert client.post("/api/recite/112/1", content=sound * 61).status_code == 413
    monkeypatch.setattr(api.recitation, "check", lambda *a: ([], None))
    assert client.post("/api/recite/112/1", content=sound).json() == {"problems": None}


def test_the_word_list_has_every_word_of_the_verse():
    known = set()
    for verse, words in lessons.course().items():
        step = next(s for s in lessons.verse_steps(verse, known, lambda key: ()) if s["kind"] == "words")
        shown = lessons.show(step, "en")["words"]
        assert [w["parts"] for w in shown] == [w["parts"] for w in words]
        known |= {w["key"] for w in words}
    second = lessons.verse_steps((1, 2), {lessons.find((1, 1, 2))["key"]}, lambda key: ())[1]
    assert [w["seen"] for w in lessons.show(second, "en")["words"]] == [False, True, False, False]


def skip_all(tutor, what):
    view = tutor.start("en")
    while "step" in view:
        view = tutor.answer(view["lesson"], view["number"], None, "en", what)
        assert not view.get("feedback")
    return view["done"]


def test_skipping_questions_gives_no_score_and_the_verse_stays(tutor):
    done = skip_all(tutor, "step")
    assert done["asked"] == 0 and not done["passed"] and not done["skipped"]
    progress = tutor.progress("en")
    assert progress["words"]["seen"] == 0 and progress["next_verse"] == "Al-Fatihah 1:1"


def test_a_skipped_verse_comes_last_or_when_asked_for(tutor):
    done = skip_all(tutor, "verse")
    assert done["skipped"][0] == "Al-Fatihah 1:1" and not done["repeat"]
    progress = tutor.progress("en")
    count = len(progress["skipped"])
    assert progress["next_verse"] == f"Al-Fatihah 1:{count + 1}"
    tutor.unskip(1, 1)
    assert tutor.progress("en")["next_verse"] == "Al-Fatihah 1:1"
    study(tutor)
    for _ in range(60):
        if not tutor.progress("en")["next_verse"]:
            break
        study(tutor)
        tutor.sleep()
    progress = tutor.progress("en")
    assert progress["next_verse"] is None and progress["skipped"] == []
