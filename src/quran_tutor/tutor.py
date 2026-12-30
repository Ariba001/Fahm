"""The tutor: one learner's memory, daily lessons and progress.

    plan ─> learner (waits for an answer) ─> grade ─┬─> finish
                 ^────── next step, or again ───────┘

LangGraph pauses the lesson at every step and saves it, so a learner can close the
app and carry on another day. FSRS decides when each word comes back. No AI is used
here: code asks the questions and keeps the scores.
"""

import random
import sqlite3
from collections import Counter
from datetime import UTC, datetime
from threading import RLock
from typing import TypedDict
from uuid import uuid4

from fsrs import Card, Rating, Scheduler
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from sqlalchemy import JSON, create_engine, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from . import lessons

MAX_REVIEWS = 15
TOO_MANY_DUE = 20  # with more than this waiting, a lesson is review only
MAX_VERSES = 3
DUA_REVIEWS = 5  # someone who picked a dua wants to reach it soon
COURSE = {"kind": "course"}
PACES = (3, 8)  # fewest and most new words in a lesson
PASS = 0.6  # a verse below this score is taught again
LEARNED = 10  # a sound is no longer weak after this many right in a row
MAX_TRIES = 3  # how often one question can appear in a lesson
# A word comes back on another day, so no steps within one day are needed.
SCHEDULER = Scheduler(learning_steps=(), relearning_steps=(), enable_fuzzing=False)


class Base(DeclarativeBase):
    pass


class Memory(Base):
    """What the learner remembers of one word."""

    __tablename__ = "memory"
    key: Mapped[str] = mapped_column(primary_key=True)
    card: Mapped[dict] = mapped_column(JSON)  # the FSRS state
    due: Mapped[str] = mapped_column(index=True)  # local date
    right: Mapped[int] = mapped_column(default=0)
    wrong: Mapped[int] = mapped_column(default=0)
    known: Mapped[bool]  # the last answer was right


class Attempt(Base):
    __tablename__ = "attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[str] = mapped_column(index=True)
    kind: Mapped[str]
    key: Mapped[str | None]
    chosen: Mapped[str | None]  # the word picked by mistake
    right: Mapped[bool]


class Sound(Base):
    """How often a letter or vowel was recited correctly."""

    __tablename__ = "sounds"
    letter: Mapped[str] = mapped_column(primary_key=True)
    right: Mapped[int] = mapped_column(default=0)
    wrong: Mapped[int] = mapped_column(default=0)
    streak: Mapped[int] = mapped_column(default=0)  # right in a row since the last mistake
    heard: Mapped[str | None]  # what was said instead, the last time


class Studied(Base):
    """The latest result for a verse."""

    __tablename__ = "studied"
    surah: Mapped[int] = mapped_column(primary_key=True)
    verse: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[str]
    passed: Mapped[bool]


class Setting(Base):
    __tablename__ = "settings"
    name: Mapped[str] = mapped_column(primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)


class Lesson(TypedDict, total=False):
    steps: list[dict]
    at: int
    answer: object
    skip: str | None  # "step", "verse", "back" or "finish", instead of an answer
    undo: list[dict]  # for each step so far, what "back" needs
    skipped: list
    results: list[dict]
    summary: dict


class LessonMoved(Exception):
    """The answer is for a step or lesson that is no longer open."""


class Tutor:
    def __init__(self, folder, can_listen=lambda: False):
        self.can_listen = can_listen
        folder.mkdir(parents=True, exist_ok=True)
        engine = create_engine(
            f"sqlite:///{folder / 'progress.db'}", connect_args={"check_same_thread": False}
        )
        Base.metadata.create_all(engine)
        self.session = sessionmaker(engine, expire_on_commit=False)
        self.saver = SqliteSaver(sqlite3.connect(folder / "lessons.db", check_same_thread=False))
        self.lock = RLock()  # one learner, so one thing at a time
        self.graph = self.build()

    def now(self):
        return datetime.now(UTC)

    def today(self):
        return self.now().astimezone().date().isoformat()

    # ---------- Memory ----------

    def setting(self, name, default=None):
        with self.session() as db:
            row = db.get(Setting, name)
            return row.value if row else default

    def save(self, name, value):
        with self.session.begin() as db:
            db.merge(Setting(name=name, value=value))

    def remember(self, key, right):
        """Update one word and choose the day it comes back. Gives what was remembered before."""
        with self.session.begin() as db:
            row = db.get(Memory, key)
            before = {c: getattr(row, c) for c in ("card", "due", "right", "wrong", "known")} if row else None
            card = Card.from_dict(row.card) if row else Card()
            card, _ = SCHEDULER.review_card(card, Rating.Good if right else Rating.Again, self.now())
            if not row:
                row = Memory(key=key, right=0, wrong=0)
                db.add(row)
            row.card = card.to_dict()
            row.due = card.due.astimezone().date().isoformat()
            row.known = right
            row.right += right
            row.wrong += not right
        return before

    def log(self, kind, key, chosen, right):
        with self.session.begin() as db:
            attempt = Attempt(day=self.today(), kind=kind, key=key, chosen=chosen, right=right)
            db.add(attempt)
            db.flush()
            return attempt.id

    def mixed_up(self, key):
        """Words this learner has confused with a word, in either direction."""
        with self.session() as db:
            pairs = db.execute(
                select(Attempt.key, Attempt.chosen).where(
                    Attempt.chosen.is_not(None), (Attempt.key == key) | (Attempt.chosen == key)
                )
            )
            return {other for pair in pairs for other in pair} - {key}

    def recited(self, tried, problems):
        """Remember which sounds were right and which were not."""
        wrong = Counter(p["expected"] for p in problems if "expected" in p)
        said = {p["expected"]: p["heard"] for p in problems if "expected" in p}
        with self.lock, self.session.begin() as db:
            for letter, times in Counter(tried).items():
                row = db.get(Sound, letter) or Sound(letter=letter, right=0, wrong=0, streak=0)
                right = max(0, times - wrong[letter])
                row.right += right
                row.wrong += wrong[letter]
                row.streak = 0 if wrong[letter] else row.streak + right
                row.heard = said.get(letter, row.heard)
                db.add(row)

    def due(self):
        with self.session() as db:
            return db.scalars(
                select(Memory).where(Memory.due <= self.today(), Memory.key.in_(lessons.index())).order_by(Memory.due, Memory.key)
            ).all()

    def unasked(self):
        """Other meanings of a known word, in verses passed before each meaning was kept apart."""
        with self.session() as db:
            known = set(db.scalars(select(Memory.key)))
            passed = db.execute(select(Studied.surah, Studied.verse).where(Studied.passed)).all()
        keys = [w["key"] for v in passed for w in lessons.course().get(tuple(v), []) if "#" in w["key"]]
        return [k for k in dict.fromkeys(keys) if k not in known]

    # ---------- The lesson graph ----------

    def build(self):
        graph = StateGraph(Lesson)
        for node in (self.plan, self.learner, self.grade, self.finish):
            graph.add_node(node.__name__, node)
        graph.add_edge(START, "plan")
        after = lambda s: "learner" if s["at"] < len(s["steps"]) else "finish"  # noqa: E731
        graph.add_conditional_edges("plan", after, ["learner", "finish"])
        graph.add_edge("learner", "grade")
        graph.add_conditional_edges("grade", after, ["learner", "finish"])
        graph.add_edge("finish", END)
        return graph.compile(checkpointer=self.saver)

    def path(self):
        """What the learner has chosen: the course, a juz or a dua. What they know is shared by all."""
        path = self.setting("path", COURSE)
        return COURSE if path["kind"] == "dua" and path["number"] not in lessons.dua_details() else path

    def choose(self, kind, number=None):
        with self.lock:
            path = {"kind": kind, "number": number} if kind != "course" else COURSE
            if kind == "dua":  # one that is already known can be studied again
                with self.session() as db:
                    row = db.get(Studied, (lessons.DUA, number))
                path = {**path, "again": bool(row and row.passed)}
            self.save("path", path)

    def verses(self):
        path = self.path()
        if path["kind"] == "dua":
            return [(lessons.DUA, path["number"])]
        return list(lessons.juz(path["number"]) if path["kind"] == "juz" else lessons.course())

    def waiting(self, seen):
        """Verses still to learn, in order. Skipped ones come back after all the others."""
        skipped = {tuple(v) for v in self.setting("skipped", [])}
        left = [v for v in self.verses() if not seen.get(v) or self.path().get("again")]
        return sorted(left, key=lambda v: v in skipped)

    def plan(self, state):
        """Words that are due first, then the next verses."""
        due = self.due()
        dua = self.path()["kind"] == "dua"
        reviews = DUA_REVIEWS if dua else MAX_REVIEWS
        with self.session() as db:
            seen = {(s.surah, s.verse): s.passed for s in db.scalars(select(Studied))}
            known = set(db.scalars(select(Memory.key)))
        steps = []
        for row in due[:reviews]:
            refs = lessons.places(row.key, seen) or lessons.places(row.key)
            ref = random.choice(refs)
            # Once a word is recognised, ask for it the harder way as well.
            kind = "recall" if row.known and row.right % 2 else "meaning"
            steps.append(lessons.ask_word(kind, ref, self.mixed_up(row.key)))
        for key in self.unasked()[: reviews - len(steps)]:
            ref = random.choice(lessons.places(key, seen))
            steps.append(lessons.ask_word("meaning", ref, self.mixed_up(key)))
            known.add(key)
        new_words, verses = 0, 0
        pace = self.setting("learner", {}).get("pace", PACES[0])
        for verse in self.waiting(seen):
            if (len(due) > TOO_MANY_DUE and not dua) or verses == MAX_VERSES or (verses and new_words >= pace):
                break
            taught = lessons.verse_steps(verse, known, self.mixed_up, self.can_listen())
            steps += taught
            fresh = {lessons.find(r)["key"] for r in taught[1]["refs"]}
            new_words, verses, known = new_words + len(fresh), verses + 1, known | fresh
        return {"steps": steps, "at": 0, "results": [], "skipped": [], "undo": []}

    def learner(self, state):
        return interrupt(state["at"])

    def grade(self, state):
        step, answer = state["steps"][state["at"]], state["answer"]
        if state.get("skip") == "back":
            return self.back(state)
        if state.get("skip") == "finish":  # what was answered still counts
            return {"steps": state["steps"][: state["at"]]}
        if state.get("skip"):
            return self.skip(state, step)
        before = {"steps": len(state["steps"]), "results": len(state["results"])}
        right = lessons.is_right(step, answer)
        steps, results = list(state["steps"]), list(state["results"])
        tries = step.get("tries", 1)
        if right is not None:
            key, chosen = step.get("key"), None
            if key and not right and isinstance(answer, int) and 0 <= answer < len(step["options"]):
                chosen = lessons.find(step["options"][answer])["key"]
            before["attempt"] = self.log(step["kind"], key, chosen, right)
            if tries == 1:  # only the first answer counts
                if key and step["kind"] != "gap":
                    before |= {"key": key, "memory": self.remember(key, right)}
                results.append({"verse": step.get("verse"), "key": key, "right": right})
        unsure = step["kind"] == "tarjuma" and answer is not True
        if (right is False or unsure) and tries < MAX_TRIES:
            again = {**step, "again": True, "tries": tries + 1}
            if step.get("ref"):  # in a new order, so that the place cannot be remembered
                again["options"] = random.sample(step["options"], len(step["options"]))
            steps.append(again)
        return {"steps": steps, "results": results, "at": state["at"] + 1, "undo": [*state.get("undo", []), before]}

    def back(self, state):
        """Ask the last step again, as if it had never been answered or skipped."""
        if not state.get("undo"):
            return {"at": state["at"]}
        *undo, before = state["undo"]
        with self.session.begin() as db:
            if attempt := before.get("attempt"):
                db.delete(db.get(Attempt, attempt))
            if key := before.get("key"):
                if before["memory"]:
                    db.merge(Memory(key=key, **before["memory"]))
                else:
                    db.delete(db.get(Memory, key))
        skipped = list(state.get("skipped", []))
        return {
            "steps": before.get("all") or state["steps"][: before["steps"]],
            "results": state["results"][: before["results"]],
            "skipped": skipped[:-1] if "all" in before else skipped,
            "at": state["at"] - 1,
            "undo": undo,
        }

    def skip(self, state, step):
        """No score, and nothing is remembered."""
        done, left = state["steps"][: state["at"] + 1], state["steps"][state["at"] + 1 :]
        skipped = list(state.get("skipped", []))
        before = {"steps": len(state["steps"]), "results": len(state["results"])}
        if state["skip"] == "verse" and step.get("verse"):
            before["all"] = state["steps"]
            skipped.append(step["verse"])
            left = [s for s in left if not s.get("verse") or tuple(s["verse"]) != tuple(step["verse"])]
        return {
            "steps": done + left, "skipped": skipped, "at": state["at"] + 1, "undo": [*state.get("undo", []), before],
        }

    def finish(self, state):
        results = state["results"]
        skipped = [tuple(v) for v in state.get("skipped", [])]
        verses = dict.fromkeys(tuple(s["verse"]) for s in state["steps"] if s.get("verse"))
        ended = {tuple(s["verse"]) for s in state["steps"] if s["kind"] == "tarjuma"}
        started = [v for v in verses if v not in skipped and v not in ended]  # more of it next time
        verses = {v: None for v in verses if v not in skipped and v in ended}
        with self.session.begin() as db:
            for surah, number in verses:
                marks = [r["right"] for r in results if r["verse"] and tuple(r["verse"]) == (surah, number)]
                verses[surah, number] = passed = bool(marks) and sum(marks) / len(marks) >= PASS
                before = db.get(Studied, (surah, number))  # studying it again cannot undo it
                db.merge(
                    Studied(surah=surah, verse=number, day=self.today(), passed=passed or bool(before and before.passed))
                )
        before = [tuple(v) for v in self.setting("skipped", [])]
        self.save("skipped", [v for v in dict.fromkeys(before + skipped) if not verses.get(v) and v[0] != lessons.DUA])
        score = sum(r["right"] for r in results) / len(results) if results else None
        if (verses or started) and score is not None:  # go faster or slower next time
            learner = self.setting("learner", {})
            pace = learner.get("pace", PACES[0]) + (score >= 0.9) - (score < 0.7)
            self.save("learner", {**learner, "pace": min(max(pace, PACES[0]), PACES[1])})
        missed = list(dict.fromkeys(r["key"] for r in results if r["key"] and not r["right"]))
        return {
            "summary": {
                "asked": len(results),
                "right": sum(r["right"] for r in results),
                "passed": [list(v) for v, ok in verses.items() if ok],
                "repeat": [list(v) for v, ok in verses.items() if not ok],
                "skipped": [list(v) for v in skipped],
                "started": [list(v) for v in started],
                "missed": missed,
            }
        }

    # ---------- Used by the API ----------

    def state(self, lesson):
        return self.graph.get_state({"configurable": {"thread_id": lesson}})

    def slot(self):
        """Each path keeps its own unfinished lesson."""
        path = self.path()
        return "open_lesson" if path["kind"] == "course" else f"open_lesson:{path['kind']}:{path['number']}"

    def open_lesson(self):
        lesson = self.setting(self.slot())
        state = self.state(lesson) if lesson else None
        fits = state and state.next and all(
            lessons.exists(v) for s in state.values["steps"] for v in (s.get("verse"), (s.get("ref") or [])[:2]) if v
        )
        return lesson if fits else None

    def start(self, lang):
        """Open today's lesson, or go on with an unfinished one."""
        with self.lock:
            lesson = self.open_lesson()
            if not lesson:
                lesson = str(uuid4())
                self.graph.invoke({}, {"configurable": {"thread_id": lesson}})
                self.save(self.slot(), lesson)
            return self.view(lesson, lang)

    def answer(self, lesson, number, answer, lang, skip=None):
        with self.lock:
            state = self.state(lesson)
            # A double click or a second tab must not answer the next question.
            if lesson != self.open_lesson() or state.values["at"] != number:
                raise LessonMoved
            step = state.values["steps"][number]
            feedback = None if skip else lessons.explain(step, answer, lessons.is_right(step, answer), lang)
            # Wrapped, because LangGraph treats an empty answer as no answer.
            self.graph.invoke(Command(resume={"answer": answer, "skip": skip}), {"configurable": {"thread_id": lesson}})
            return {"feedback": feedback, **self.view(lesson, lang)}

    def view(self, lesson, lang):
        values = self.state(lesson).values
        if summary := values.get("summary"):
            self.saver.delete_thread(lesson)
            self.save(self.slot(), None)
            self.next_dua(summary["passed"])
            word = lambda key: lessons.show_word(lessons.places(key)[0], lang)  # noqa: E731
            return {
                "lesson": lesson,
                "done": {
                    "asked": summary["asked"],
                    "right": summary["right"],
                    "passed": [lessons.label(v) for v in summary["passed"]],
                    "repeat": [lessons.label(v) for v in summary["repeat"]],
                    "skipped": [lessons.label(v) for v in summary.get("skipped", [])],
                    "started": [lessons.label(v) for v in summary.get("started", [])],
                    "missed": [word(k) for k in summary["missed"]],
                },
            }
        return {
            "lesson": lesson,
            "number": values["at"],
            "total": len(values["steps"]),
            "back": bool(values.get("undo")),
            "step": lessons.show(values["steps"][values["at"]], lang),
        }

    def next_dua(self, passed):
        """After a dua is learned, offer the next one that is not."""
        path = self.path()
        if path["kind"] != "dua" or [lessons.DUA, path["number"]] not in passed:
            return
        with self.session() as db:
            done = set(db.scalars(select(Studied.verse).where(Studied.surah == lessons.DUA, Studied.passed)))
        ids = list(lessons.dua_details())
        at = ids.index(path["number"])
        left = [i for i in ids[at + 1 :] + ids[:at] if i not in done]
        self.save("path", {"kind": "dua", "number": left[0] if left else path["number"]})

    def unskip(self, surah, verse):
        with self.lock:
            self.save("skipped", [v for v in self.setting("skipped", []) if tuple(v) != (surah, verse)])

    def place(self, answers):
        """Set the pace from the level check. Words answered correctly start as known."""
        with self.lock:
            keys = lessons.index()
            asked, right = Counter(), Counter()
            for a in answers:
                asked[a["kind"]] += 1
                if a["id"] == a["chosen"]:
                    right[a["kind"]] += 1
                    if a["kind"] == "word" and a["id"] in keys:
                        self.remember(a["id"], True)
            share = lambda *kinds: sum(right[k] for k in kinds) / max(1, sum(asked[k] for k in kinds))  # noqa: E731
            reads = share("letter", "read") >= 0.6
            pace = 3 if not reads else 7 if share("word") >= 0.75 else 5
            self.save("learner", {"pace": pace, "reads": reads})
            self.drop_lesson(self.slot())  # the next lesson has the new pace

    def drop_lesson(self, slot):
        if lesson := self.setting(slot):
            self.saver.delete_thread(lesson)
            self.save(slot, None)

    def reset(self):
        """Forget everything about this learner."""
        with self.lock:
            with self.session() as db:
                slots = db.scalars(select(Setting.name).where(Setting.name.like("open_lesson%"))).all()
            for slot in slots:
                self.drop_lesson(slot)
            with self.session.begin() as db:
                for table in Base.metadata.sorted_tables:
                    db.execute(table.delete())

    def progress(self, lang):
        with self.lock, self.session() as db:
            memory = db.scalars(select(Memory).where(Memory.key.in_(lessons.index()))).all()
            studied = db.scalars(select(Studied)).all()
            days = dict(db.execute(select(Attempt.day, func.count()).group_by(Attempt.day)).tuples().all())
            pairs = db.execute(
                select(Attempt.key, Attempt.chosen, func.count())
                .where(Attempt.key.in_(lessons.index()), Attempt.chosen.in_(lessons.index()))
                .group_by(Attempt.key, Attempt.chosen)
                .order_by(func.count().desc())
                .limit(4)
            ).all()
            sounds = [s for s in db.scalars(select(Sound)) if s.wrong and s.streak < LEARNED]
            sounds.sort(key=lambda s: -s.wrong / (s.wrong + s.right))
            frequency = lessons.frequency()
            passed = {(s.surah, s.verse) for s in studied if s.passed}
            course = lessons.course()
            word = lambda key: lessons.show_word(lessons.places(key)[0], lang)  # noqa: E731
            known = [m for m in memory if m.known]
            weak = sorted((m for m in memory if not m.known or m.wrong > m.right), key=lambda m: -m.wrong)
            next_verse = next(iter(self.waiting(dict.fromkeys(passed, True))), None)
            opened = {s.name for s in db.scalars(select(Setting).where(Setting.name.like("open_lesson:%"))) if s.value}
            by_juz = Counter(lessons.juz_of(v) for v in passed if v[0] != lessons.DUA)
            here = set(self.verses())
            later = sorted(m.due for m in memory if m.due > self.today())
            return {
                "learner": self.setting("learner"),
                "path": self.path(),
                "juz": [
                    {
                        "number": n, "from": lessons.label((surah, verse)), "verses": count,
                        "passed": by_juz[n], "open": f"open_lesson:juz:{n}" in opened,
                    }
                    for n, (surah, verse, count) in enumerate(lessons.juz_starts(), 1)
                ],
                "duas": [
                    {
                        "id": n, "title": dua["title"], "group": dua["group"],
                        "passed": (lessons.DUA, n) in passed, "open": f"open_lesson:dua:{n}" in opened,
                    }
                    for n, dua in lessons.dua_details().items()
                ],
                "open_lesson": self.open_lesson() is not None,
                "due": sum(m.due <= self.today() for m in memory) + len(self.unasked()),
                "next_review": later[0] if later else None,
                "next_verse": next_verse and lessons.label(next_verse),
                "words": {"known": len(known), "seen": len(memory), "course": len({w["key"] for w in lessons.words().values()})},
                "coverage": round(100 * sum(frequency[m.key] for m in known) / frequency.total(), 1),
                "days": len(days),
                "today": self.today(),
                "answers": days,  # how many questions on each day
                "studied_today": self.today() in days,
                "surahs": [
                    {
                        "id": s,
                        "name": lessons.surah_name(s),
                        "passed": sum(v[0] == s for v in passed),
                        "verses": sum(v[0] == s for v in course),
                    }
                    for s in lessons.FIRST
                ]
                + [
                    {
                        "id": None,  # verses from many surahs
                        "name": None,
                        "passed": sum(v in passed for v in lessons.VERSES),
                        "verses": len(lessons.VERSES),
                    }
                ]
                + [
                    {
                        "id": s,
                        "name": lessons.surah_name(s),
                        "passed": sum(v[0] == s for v in passed),
                        "verses": sum(v[0] == s for v in course),
                    }
                    for s in lessons.LAST
                ],
                "skipped": [
                    {"surah": s, "verse": v, "label": lessons.label((s, v))}
                    for s, v in self.setting("skipped", []) if (s, v) in here
                ],
                "sounds": [
                    {"letter": s.letter, "heard": s.heard, "right": s.right, "times": s.right + s.wrong}
                    for s in sounds[:4]
                ],
                "weak": [word(m.key) for m in weak[:8]],
                "mixed_up": [[word(a), word(b)] for a, b, _ in pairs],
            }
