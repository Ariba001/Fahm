from datetime import UTC, datetime, timedelta

import pytest

from quran_tutor.db import DB_PATH, Session, Verse

if not DB_PATH.exists():
    pytest.skip("data not built", allow_module_level=True)

from fastapi.testclient import TestClient
from sqlalchemy import select

from quran_tutor import api, lessons
from quran_tutor.symbols import printed
from quran_tutor.tutor import MAX_REVIEWS, LessonMoved, Memory, Studied, Tutor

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
    assert len(lessons.course()) == 55 + len(lessons.VERSES) + 109
    for word in lessons.words().values():
        assert all(word["meanings"].get(lang) for lang in LANGS)
        for lang in ("ur", "hi"):
            assert not any(c.isascii() and c.isalpha() for c in word["meanings"][lang]), word


def test_no_word_is_missing():
    with Session() as db:
        for (surah, number), words in lessons.course().items():
            verse = db.scalar(select(Verse).where(Verse.surah_id == surah, Verse.number == number))
            shown = " ".join("".join(text for text, *_ in w["parts"]) for w in words)
            has_bismillah = number == 1 and surah != 1
            text = verse.text.split(" ", 4)[4] if has_bismillah else verse.text
            assert shown.replace(" ", "") == printed(text).replace(" ", ""), (surah, number)


def test_each_meaning_of_a_word_is_learned_by_itself():
    key = lambda *ref: lessons.find(ref)["key"]  # noqa: E731
    assert key(113, 2, 3) == "ما" and key(111, 2, 1) == "ما#not"
    assert key(1, 4, 3) == "دِين" and key(109, 6, 2) == "دِين#religion"
    assert key(111, 1, 4) == "لَهَب" and key(111, 3, 4) == "لَهَب#flame"
    frequency = lessons.frequency()
    for word in lessons.words().values():
        assert frequency[word["key"]]
        assert lessons.places(word["key"].split("#")[0])  # progress saved under the plain key still works


def test_meanings_of_one_word_are_never_options_together():
    for ref in ((113, 2, 3), (111, 2, 1), (109, 6, 2)):
        for _ in range(20):
            lemmas = [lessons.find(r)["key"].split("#")[0] for r in lessons.choices(ref)]
            assert len(set(lemmas)) == 4


def test_a_meaning_not_asked_before_comes_up_in_review(tutor):
    """Progress from before the meanings were kept apart."""
    with tutor.session.begin() as db:
        db.add(Studied(surah=111, verse=2, day="2026-12-28", passed=True))
    assert tutor.unasked() == ["ما#not"] and tutor.progress("en")["due"] == 1
    first = tutor.start("en")["step"]
    assert first["kind"] == "meaning" and first["from"].endswith("111:2")
    study(tutor)
    assert tutor.unasked() == []


def test_long_verses_are_not_put_in_order():
    steps = lessons.verse_steps((2, 255), set(), lambda key: ())
    assert "order" not in [s["kind"] for s in steps]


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
        assert lessons_taken < 260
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


def test_answers_are_counted_for_each_day(tutor):
    assert tutor.progress("en")["answers"] == {}
    study(tutor)
    first = tutor.today()
    tutor.sleep(2)
    study(tutor)
    found = tutor.progress("en")
    assert list(found["answers"]) == [first, tutor.today()] and found["today"] == tutor.today()
    assert all(found["answers"].values()) and found["days"] == 2


def test_a_new_level_starts_a_new_lesson_and_keeps_what_is_known(tutor):
    study(tutor)
    before = tutor.progress("en")
    old = tutor.start("en")["lesson"]
    tutor.place([])
    after = tutor.progress("en")
    assert not after["open_lesson"] and tutor.start("en")["lesson"] != old
    assert after["words"] == before["words"] and after["answers"] == before["answers"]


def test_reset_forgets_everything(tutor, monkeypatch):
    new = tutor.progress("en")
    tutor.place([])
    study(tutor)
    tutor.start("en")
    tutor.choose("dua", 7)
    tutor.start("en")
    monkeypatch.setattr(api, "TUTOR", tutor)
    assert TestClient(api.app).post("/api/tutor/reset").status_code == 200
    assert tutor.progress("en") == new
    assert not list(tutor.saver.list(None))
    assert study(tutor)[0]["asked"]


@pytest.mark.parametrize("reply", [right_answer, wrong_answer, "step", "verse"])
def test_going_back_undoes_every_step(tutor, reply):
    study(tutor)  # so that some words are known already
    tutor.sleep(3)
    everything = lambda: (tutor.progress("en"), [  # noqa: E731
        (m.key, m.card, m.due, m.right, m.wrong, m.known) for m in tutor.session().scalars(select(Memory).order_by(Memory.key))
    ])
    plain = lambda view: {k: v for k, v in view.items() if k != "feedback"}  # noqa: E731
    view = tutor.start("en")
    lesson, seen = view["lesson"], []
    assert not view["back"]
    for _ in range(9):
        steps = tutor.state(lesson).values["steps"][view["number"]:]
        if len({str(s.get("verse")) for s in steps}) == 1:
            break  # skipping this verse would end the lesson
        seen.append((plain(view), everything()))
        skip = reply if isinstance(reply, str) else None
        answer = None if skip else reply(tutor.step(lesson))
        view = tutor.answer(lesson, view["number"], answer, "en", skip)
    assert len(seen) > 2
    for before, state in reversed(seen):
        view = tutor.answer(lesson, view["number"], None, "en", "back")
        assert (plain(view), everything()) == (before, state)
    assert tutor.answer(lesson, 0, None, "en", "back")["number"] == 0  # nothing to go back to


def test_finishing_early_keeps_the_results(tutor):
    view = tutor.start("en")
    while tutor.step(view["lesson"])["kind"] != "meaning":
        view = tutor.answer(view["lesson"], view["number"], True, "en")
    view = tutor.answer(view["lesson"], view["number"], right_answer(tutor.step(view["lesson"])), "en")
    done = tutor.answer(view["lesson"], view["number"], None, "en", "finish")["done"]
    assert (done["asked"], done["right"], done["passed"], done["started"]) == (1, 1, [], ["Al-Fatihah 1:1"])
    found = tutor.progress("en")
    assert not found["open_lesson"] and found["words"]["known"] == 1 and found["next_verse"] == "Al-Fatihah 1:1"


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
        until = 0
        while until is not None:  # a long verse is learned in parts
            step = lessons.verse_steps(verse, known, lambda key: ())[1]
            until = step.get("until")
            shown = lessons.show(step, "en")["words"]
            assert [w["parts"] for w in shown] == [w["parts"] for w in words[:until]]
            known |= {lessons.find(r)["key"] for r in step["refs"]}
        assert {w["key"] for w in words} <= known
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


def test_a_skipped_verse_comes_last_or_when_asked_for(tutor, monkeypatch):
    short = dict(list(lessons.course().items())[:20])  # enough to see the order, and much faster
    monkeypatch.setattr(lessons, "course", lambda: short)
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


# ---------- Learning by juz or by dua ----------


def test_every_verse_and_dua_can_be_taught():
    assert sum(count for *_, count in lessons.juz_starts()) == 6236
    for number, (surah, verse, count) in enumerate(lessons.juz_starts(), 1):
        assert lessons.juz_of((surah, verse)) == number
    verses = lessons.juz(1)
    assert len(verses) == 148 and list(verses)[0] == (1, 1) and list(verses)[-1] == (2, 141)
    for verse in [*list(verses)[::9], *lessons.duas()]:
        for word in lessons.words_of(verse):
            assert all(word["meanings"].get(lang) for lang in LANGS), word
            options = [lessons.find(r) for r in lessons.choices(word["ref"])]
            assert len({w["key"] for w in options}) == 4
            for lang in LANGS:
                assert len({w["meanings"][lang] for w in options}) == 4
    assert not lessons.exists((2, 300)) and not lessons.exists((0, 999))


def test_every_dua_can_be_learned_and_the_next_one_follows(tutor):
    for number in lessons.dua_details():
        tutor.choose("dua", number)
        for _ in range(12):  # a long dua takes some lessons
            done, _ = study(tutor)
            tutor.sleep()
            if done["passed"]:
                break
            assert done["started"] == [lessons.dua_details()[number]["title"]]
        assert done["passed"] == [lessons.dua_details()[number]["title"]]
    progress = tutor.progress("ur")
    assert all(d["passed"] for d in progress["duas"]) and progress["next_verse"] is None
    tutor.choose("dua", 7)  # practise again, and nothing is lost by failing
    assert tutor.progress("en")["next_verse"] == "Istighfar"
    study(tutor, wrong_answer)
    assert all(d["passed"] for d in tutor.progress("en")["duas"])


def test_all_paths_share_one_memory(tutor):
    tutor.choose("juz", 1)
    done, _ = study(tutor)
    assert done["passed"][0] == "Al-Fatihah 1:1"
    known = tutor.progress("en")["words"]["known"]
    tutor.choose("course")
    progress = tutor.progress("en")
    assert progress["words"]["known"] == known and progress["surahs"][0]["passed"] == len(done["passed"])
    assert progress["next_verse"] == f"Al-Fatihah 1:{len(done['passed']) + 1}"
    # Words of a verse outside the course come back for review in the course as well.
    tutor.choose("juz", 2)
    assert tutor.progress("en")["next_verse"] == "Al-Baqarah 2:142"
    study(tutor)
    tutor.choose("course")
    tutor.sleep(5)
    assert tutor.progress("en")["due"] > known
    study(tutor)


def test_each_path_keeps_its_own_unfinished_lesson(tutor, tmp_path):
    views = {}
    for path in (("course", None), ("juz", 30), ("dua", 8)):
        tutor.choose(*path)
        view = tutor.start("en")
        views[path] = tutor.answer(view["lesson"], 0, True, "en")
    again = Learner(tmp_path)
    for path, view in views.items():
        again.choose(*path)
        now = again.start("en")
        assert (now["lesson"], now["number"]) == (view["lesson"], 1)
    progress = again.progress("en")
    assert [j["number"] for j in progress["juz"] if j["open"]] == [30]
    assert [d["id"] for d in progress["duas"] if d["open"]] == [8]


def test_a_long_verse_is_learned_in_parts(tutor):
    tutor.choose("juz", 3)  # starts with 2:253
    done, kinds = study(tutor)
    assert done["started"] == ["Al-Baqarah 2:253"] and not done["passed"] and "tarjuma" not in kinds
    for _ in range(6):
        done, kinds = study(tutor)
        if done["passed"]:
            break
    assert done["passed"][0] == "Al-Baqarah 2:253" and "tarjuma" in kinds


def test_path_api(tutor, monkeypatch):
    monkeypatch.setattr(api, "TUTOR", tutor)
    client = TestClient(api.app)
    assert client.get("/api/tutor").json()["path"] == {"kind": "course"}
    assert client.post("/api/tutor/path", json={"kind": "juz", "number": 5}).json()["path"] == {"kind": "juz", "number": 5}
    for body in ({"kind": "juz", "number": 31}, {"kind": "juz"}, {"kind": "dua", "number": 999}):
        assert client.post("/api/tutor/path", json=body).status_code == 404
    assert client.post("/api/tutor/path", json={"kind": "course"}).json()["path"] == {"kind": "course"}
