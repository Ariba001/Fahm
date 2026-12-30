"""HTTP API and web app. Run with: uv run uvicorn quran_tutor.api:app"""

import json
import logging
import os
from collections import defaultdict
from pathlib import Path
from typing import Literal
from uuid import UUID

import numpy as np
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from . import adhkar, lessons, meanings, prophets, recitation, reflect
from .chat_agent import ask, full_source
from .db import DATA_DIR, DB_PATH, Base, Session, Surah, Translation, Verse, Word, WordMeaning, engine
from .grammar import describe
from .llm import MissingKey
from .symbols import explain_rules, guide, read_word, with_families
from .translation_check import compare
from .tutor import LessonMoved, Tutor
from .word_agent import explain
from .words import grouped_usages

Language = Literal["en", "ur", "hi"]
EXAMPLES_PER_MEANING = 5
HADITHS_PER_PAGE = 10
LONGEST_PASSAGE = 60

app = FastAPI(title="Fahm")
TUTOR = Tutor(DATA_DIR, recitation.available)

if not DB_PATH.exists():
    raise RuntimeError("Quran database not found. Build it with: uv run quran-tutor-load")
Base.metadata.create_all(engine)  # adds the explanations table to an older database
meanings.apply()


@app.get("/api/surahs")
def surahs():
    with Session() as db:
        return [
            {
                "id": s.id,
                "name": s.name,
                "arabic": s.name_arabic,
                "meaning": s.meaning,
                "place": s.revelation_place,
                "verses": s.verse_count,
                "bismillah": s.has_bismillah,
            }
            for s in db.scalars(select(Surah).order_by(Surah.id))
        ]


@app.get("/api/surahs/{surah_id}")
def surah(surah_id: int, lang: Language = "en"):
    with Session() as db:
        verses = db.execute(
            select(Verse, Translation)
            .join(Translation, Translation.verse_id == Verse.id)
            .where(Verse.surah_id == surah_id, Translation.language == lang)
            .order_by(Verse.number)
        ).all()
        if not verses:
            raise HTTPException(404, "Surah not found")
        words = defaultdict(list)
        rows = db.execute(
            select(Word, WordMeaning.text)
            .join(Verse, Verse.id == Word.verse_id)
            .outerjoin(
                WordMeaning, (WordMeaning.word_id == Word.id) & (WordMeaning.language == lang)
            )
            .where(Verse.surah_id == surah_id)
            .order_by(Word.verse_id, Word.position)
        )
        for word, meaning in rows:
            words[word.verse_id].append(
                {
                    "id": word.id,
                    "position": word.position,
                    "parts": with_families(word.tajweed),
                    "meaning": meaning,
                }
            )
        return {
            "source": verses[0][1].source,
            "verses": [
                {
                    "number": v.number,
                    "juz": v.juz,
                    "page": v.page,
                    "audio": v.audio_url,
                    "segments": v.segments,
                    "translation": t.text,
                    "words": words[v.id],
                }
                for v, t in verses
            ],
        }


def occurrences(db, word):
    if not word.lemma:
        return {"total": 0, "groups": []}
    groups = grouped_usages(db, word)
    return {
        "total": sum(len(items) for _, items in groups),
        "groups": [
            {
                "meaning": key,
                "here": i == 0,
                "count": len(items),
                "examples": [
                    {
                        "word_id": w.id,
                        "surah": v.surah_id,
                        "verse": v.number,
                        "parts": with_families(w.tajweed),
                    }
                    for w, v, _ in items[:EXAMPLES_PER_MEANING]
                ],
            }
            for i, (key, items) in enumerate(groups)
        ],
    }


@app.get("/api/words/{word_id}")
def word(word_id: int):
    with Session() as db:
        w = db.get(Word, word_id)
        if not w:
            raise HTTPException(404, "Word not found")
        verse = db.get(Verse, w.verse_id)
        meanings = db.scalars(select(WordMeaning).where(WordMeaning.word_id == word_id))
        return {
            "id": w.id,
            "surah": verse.surah_id,
            "verse": verse.number,
            "position": w.position,
            "parts": with_families(w.tajweed),
            "transliteration": w.transliteration,
            "audio": w.audio_url,
            "meanings": {m.language: m.text for m in meanings},
            "root": " ".join(w.root) if w.root else None,
            "lemma": w.lemma,
            "grammar": describe(w.grammar),
            "rules": explain_rules(w.tajweed),
            **read_word(w.text),
            "occurrences": occurrences(db, w),
        }


@app.post("/api/words/{word_id}/explain")
def explain_word(word_id: int, lang: Language = "en"):
    """Run the Word Meaning agents. Streams one JSON object per line."""
    with Session() as db:
        if not db.get(Word, word_id):
            raise HTTPException(404, "Word not found")

    return stream(explain(word_id, lang), f"Word Meaning agents, word {word_id}")


class Question(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    thread: UUID  # one conversation


@app.post("/api/chat")
def chat(question: Question):
    """Ask the Quran and hadith agents. Streams one JSON object per line."""
    return stream(ask(question.message.strip(), str(question.thread)), "Chat agents")


def stream(events, name):
    def lines():
        try:
            for event in events:
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except MissingKey as error:
            yield json.dumps({"error": str(error)}) + "\n"
        except Exception:
            logging.exception("%s failed", name)
            message = "The answer could not be completed. Wait a minute and try again."
            yield json.dumps({"error": message}) + "\n"

    return StreamingResponse(lines(), media_type="application/x-ndjson")


class CheckAnswer(BaseModel):
    kind: Literal["letter", "read", "word"]
    id: str = Field(max_length=40)
    chosen: str | None = Field(max_length=40)


class CheckAnswers(BaseModel):
    answers: list[CheckAnswer] = Field(max_length=sum(lessons.CHECK.values()))


class StepAnswer(BaseModel):
    lesson: str = Field(max_length=40)
    number: int
    answer: bool | int | list[int] | None = None
    skip: Literal["step", "verse", "back", "finish"] | None = None


@app.get("/api/tutor")
def tutor(lang: Language = "en"):
    return {**TUTOR.progress(lang), "checks_translation": bool(os.getenv("GROQ_API_KEY"))}


@app.get("/api/tutor/check")
def level_check(lang: Language = "en"):
    return lessons.level_check(lang)


@app.post("/api/tutor/check")
def save_level(body: CheckAnswers, lang: Language = "en"):
    TUTOR.place([a.model_dump() for a in body.answers])
    return TUTOR.progress(lang)


class LearningPath(BaseModel):
    kind: Literal["course", "juz", "dua"]
    number: int | None = None


@app.post("/api/tutor/reset")
def reset_progress(lang: Language = "en"):
    TUTOR.reset()
    return TUTOR.progress(lang)


@app.post("/api/tutor/path")
def choose_path(body: LearningPath, lang: Language = "en"):
    """Follow the course, a juz or a dua. Nothing learned so far is lost."""
    known = {"course": [None], "juz": range(1, 31), "dua": lessons.dua_details()}
    if body.number not in known[body.kind]:
        raise HTTPException(404, "There is no such juz or dua")
    TUTOR.choose(body.kind, body.number)
    return TUTOR.progress(lang)


@app.post("/api/tutor/lesson")
def lesson(lang: Language = "en"):
    """Start a lesson, or go on with the unfinished one."""
    return TUTOR.start(lang)


@app.post("/api/tutor/answer")
def answer_step(body: StepAnswer, lang: Language = "en"):
    try:
        return TUTOR.answer(body.lesson, body.number, body.answer, lang, body.skip)
    except LessonMoved:
        raise HTTPException(409, "This step was already answered") from None


class OwnTranslation(BaseModel):
    surah: int
    verse: int
    text: str = Field(min_length=1, max_length=1500)


@app.post("/api/tutor/translation")
def check_translation(body: OwnTranslation, lang: Language = "en"):
    """Compare the learner's own translation with the verse. Nothing is saved or scored."""
    if body.surah == lessons.DUA or not lessons.exists((body.surah, body.verse)):
        raise HTTPException(404, "There is no such verse")
    if not body.text.strip():
        raise HTTPException(422, "Nothing was written")
    try:
        return compare((body.surah, body.verse), body.text.strip(), lang)
    except Exception:
        logging.exception("The translation check failed")
        raise HTTPException(503, "The translation could not be checked") from None


@app.post("/api/tutor/unskip/{surah_id}/{number}")
def unskip(surah_id: int, number: int, lang: Language = "en"):
    """Study a skipped verse next."""
    TUTOR.unskip(surah_id, number)
    return TUTOR.progress(lang)


@app.get("/api/recite")
def can_listen():
    return {"available": recitation.available()}


@app.post("/api/recite/warm", status_code=204)
def warm():
    """Load the speech model while the learner is still reciting."""
    if recitation.available():
        recitation.ear.ready()


@app.post("/api/recite/{surah_id}/{number}")
async def recite(surah_id: int, number: int, request: Request, word: int | None = None):
    """The body is the recording: 16 kHz, one channel, 16-bit samples. It is not saved."""
    with Session() as db:
        words = db.scalar(
            select(func.count(Word.id)).join(Verse).where(Verse.surah_id == surah_id, Verse.number == number)
        )
    if not words or (word is not None and not 1 <= word <= words):
        raise HTTPException(404, "No such verse or word")
    if not recitation.available():
        raise HTTPException(503, "The speech model is not installed")
    sound = bytearray()
    async for chunk in request.stream():
        sound += chunk
        if len(sound) > recitation.MAX_SECONDS * recitation.RATE * 2:
            raise HTTPException(413, "The recording is too long")
    if len(sound) < recitation.RATE // 2 or len(sound) % 2:
        raise HTTPException(422, "The recording is too short")
    wave = np.frombuffer(bytes(sound), dtype="<i2").astype("float32") / 32768
    try:
        tried, problems = await run_in_threadpool(recitation.check, surah_id, number, wave, word, words)
    except LookupError:
        raise HTTPException(404, "This verse cannot be checked") from None
    if problems is not None:
        await run_in_threadpool(TUTOR.recited, tried, problems)
    return {"problems": problems}


@app.get("/api/prophets")
def all_prophets():
    return prophets.overview()


def known_prophet(prophet_id: str):
    if prophet_id not in prophets.PROPHETS:
        raise HTTPException(404, "Prophet not found")
    return prophet_id


@app.get("/api/prophets/{prophet_id}")
def prophet(prophet_id: str):
    return prophets.details(known_prophet(prophet_id))


@app.get("/api/prophets/{prophet_id}/hadiths")
def prophet_hadiths(prophet_id: str, lang: Language = "en", start: int = Query(0, ge=0)):
    ids = prophets.hadiths()[known_prophet(prophet_id)]
    page = ids[start : start + HADITHS_PER_PAGE]
    return {
        "total": len(ids),
        "hadiths": [full_source({"kind": "hadith", "id": i}, lang) for i in page],
    }


@app.get("/api/passages/{surah_id}/{first}/{last}")
def passage(surah_id: int, first: int, last: int, lang: Language = "en"):
    if not 0 <= last - first < LONGEST_PASSAGE:
        raise HTTPException(422, "Passage is too long")
    verses = prophets.passage(surah_id, first, last, lang)
    if not verses:
        raise HTTPException(404, "Passage not found")
    return verses


@app.get("/api/opening")
def opening():
    """The first two pages of the Quran, for the book on the home page: {surah: [verse, ...]}"""
    with Session() as db:
        rows = db.execute(
            select(Verse.surah_id, Verse.number, Word.text)
            .join(Word, Word.verse_id == Verse.id)
            .where((Verse.surah_id == 1) | ((Verse.surah_id == 2) & (Verse.number <= 5)))
            .order_by(Verse.id, Word.position)
        ).all()
    pages = {1: defaultdict(list), 2: defaultdict(list)}
    for surah_id, number, text in rows:
        pages[surah_id][number].append(text)
    return {str(s): [" ".join(words) for words in verses.values()] for s, verses in pages.items()}


@app.get("/api/adhkar")
def all_adhkar():
    return adhkar.collection()


@app.get("/api/reflect")
def reflections():
    return reflect.references()


@app.get("/api/reflect/hadith/{place}")
def reflect_hadith(place: int, lang: Language = "en"):
    if not 0 <= place < len(reflect.HADITHS):
        raise HTTPException(404, "Hadith not found")
    return full_source({"kind": "hadith", "id": reflect.hadith_ids()[place]}, lang)


@app.get("/api/reflect/word/{place}")
def reflect_word(place: int, lang: Language = "en"):
    if not 0 <= place < len(reflect.WORDS):
        raise HTTPException(404, "Word not found")
    return reflect.word(place, lang)


@app.get("/api/signs")
def signs():
    return guide()


app.mount("/", StaticFiles(directory=Path(__file__).parent / "web", html=True))
