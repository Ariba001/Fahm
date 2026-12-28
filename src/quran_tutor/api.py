"""HTTP API and web app. Run with: uv run uvicorn quran_tutor.api:app"""

import json
import logging
from collections import defaultdict
from pathlib import Path
from typing import Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import select

from . import prophets
from .chat_agent import ask, full_source
from .db import DB_PATH, Base, Session, Surah, Translation, Verse, Word, WordMeaning, engine
from .grammar import describe
from .llm import MissingKey
from .symbols import explain_rules, guide, read_word, with_families
from .word_agent import explain
from .words import grouped_usages

Language = Literal["en", "ur", "hi"]
EXAMPLES_PER_MEANING = 5
HADITHS_PER_PAGE = 10
LONGEST_PASSAGE = 60

app = FastAPI(title="Quran Tutor")

if not DB_PATH.exists():
    raise RuntimeError("Quran database not found. Build it with: uv run quran-tutor-load")
Base.metadata.create_all(engine)  # adds the explanations table to an older database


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


@app.get("/api/signs")
def signs():
    return guide()


app.mount("/", StaticFiles(directory=Path(__file__).parent / "web", html=True))
