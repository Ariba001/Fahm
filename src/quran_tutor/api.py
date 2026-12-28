"""HTTP API and web app. Run with: uv run uvicorn quran_tutor.api:app"""

import re
from collections import defaultdict
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select

from .db import DB_PATH, Session, Surah, Translation, Verse, Word, WordMeaning
from .grammar import describe
from .symbols import TAJWEED, explain_rules, guide, read_word

Language = Literal["en", "ur", "hi"]
EXAMPLES_PER_MEANING = 5
FILLER = set(
    "a an the and but then so of to in for by from with is are was were "
    "my your his her its our their".split()
)

app = FastAPI(title="Quran Tutor")

if not DB_PATH.exists():
    raise RuntimeError("Quran database not found. Build it with: uv run quran-tutor-load")


def with_families(tajweed):
    return [[text, TAJWEED[rule][0] if rule in TAJWEED else None] for text, rule in tajweed]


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


def meaning_key(text):
    """Group glosses that differ only in filler: '(is) a nation' and 'the nation'."""
    text = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", text.lower())
    text = re.sub(r"[^\w\s'’-]", " ", text)
    kept = [w for w in text.split() if w not in FILLER]
    return " ".join(kept) or text.strip()


def occurrences(db, word):
    """Every use of this word's dictionary form, grouped by how it is translated.

    Grouping always uses the English glosses so results match in every language.
    """
    if not word.lemma:
        return {"total": 0, "groups": []}
    rows = db.execute(
        select(Word, Verse, WordMeaning.text)
        .join(Verse, Verse.id == Word.verse_id)
        .join(WordMeaning, WordMeaning.word_id == Word.id)
        .where(Word.lemma == word.lemma, Word.root == word.root, WordMeaning.language == "en")
        .order_by(Verse.surah_id, Verse.number, Word.position)
    ).all()
    groups = defaultdict(list)
    for w, v, gloss in rows:
        groups[meaning_key(gloss)].append((w, v))
    here = next(key for key, items in groups.items() if any(w.id == word.id for w, _ in items))
    ordered = sorted(groups.items(), key=lambda g: (g[0] != here, -len(g[1])))
    return {
        "total": len(rows),
        "groups": [
            {
                "meaning": key,
                "here": key == here,
                "count": len(items),
                "examples": [
                    {
                        "word_id": w.id,
                        "surah": v.surah_id,
                        "verse": v.number,
                        "parts": with_families(w.tajweed),
                    }
                    for w, v in items[:EXAMPLES_PER_MEANING]
                ],
            }
            for key, items in ordered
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


@app.get("/api/signs")
def signs():
    return guide()


app.mount("/", StaticFiles(directory=Path(__file__).parent / "web", html=True))
