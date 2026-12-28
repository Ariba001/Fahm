"""Find where a word is used and how it is translated there."""

import re
from collections import defaultdict

from sqlalchemy import select

from .db import Session, Translation, Verse, Word, WordMeaning

FILLER = set(
    "a an the and but then so of to in for by from with is are was were "
    "my your his her its our their".split()
)


def meaning_key(text):
    """Group glosses that differ only in filler: '(is) a nation' and 'the nation'."""
    text = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", text.lower())
    text = re.sub(r"[^\w\s'’-]", " ", text)
    kept = [w for w in text.split() if w not in FILLER]
    return " ".join(kept) or text.strip()


def grouped_usages(db, word):
    """Every use of this word's dictionary form as (meaning, [(word, verse, gloss)]).

    The meaning used at this word comes first, then the most common ones.
    Grouping always uses the English glosses so results match in every language.
    """
    query = (
        select(Word, Verse, WordMeaning.text)
        .join(Verse, Verse.id == Word.verse_id)
        .join(WordMeaning, WordMeaning.word_id == Word.id)
        .where(WordMeaning.language == "en")
        .order_by(Verse.surah_id, Verse.number, Word.position)
    )
    if word.lemma:
        query = query.where(Word.lemma == word.lemma, Word.root == word.root)
    else:
        query = query.where(Word.id == word.id)
    groups = defaultdict(list)
    for w, v, gloss in db.execute(query):
        groups[meaning_key(gloss)].append((w, v, gloss))
    here = next(k for k, items in groups.items() if any(w.id == word.id for w, _, _ in items))
    return sorted(groups.items(), key=lambda g: (g[0] != here, -len(g[1])))


def load_usages(word_id, limit):
    """The word plus a varied sample of its usages. The word itself is number 1."""
    with Session() as db:
        word = db.get(Word, word_id)
        groups = [items for _, items in grouped_usages(db, word)]
        # Take one usage from each meaning in turn, so rare meanings are included.
        chosen = [next(item for item in groups[0] if item[0].id == word_id)]
        seen_verses = {chosen[0][1].id}
        for turn in range(max(map(len, groups))):
            for items in groups:
                if turn < len(items) and items[turn][1].id not in seen_verses:
                    if len(chosen) < limit:
                        chosen.append(items[turn])
                        seen_verses.add(items[turn][1].id)
        usages = []
        for number, (w, verse, gloss) in enumerate(chosen, 1):
            translation = db.get(Translation, (verse.id, "en")).text
            usages.append(
                {
                    "number": number,
                    "word_id": w.id,
                    "surah": verse.surah_id,
                    "verse": verse.number,
                    "gloss": gloss,
                    "translation": excerpt(translation, meaning_key(gloss)),
                }
            )
        return {
            "text": word.text,
            "lemma": word.lemma,
            "root": word.root,
            "total": sum(map(len, groups)),
        }, usages


def excerpt(text, phrase, size=260):
    """Shorten a long verse, keeping the part around the word if it can be found."""
    if len(text) <= size:
        return text
    stem = max(phrase.split(), key=len, default="")[:5]
    at = text.lower().find(stem) if stem else -1
    start = max(0, at - size // 2) if at >= 0 else 0
    cut = text[start : start + size]
    if start:
        cut = "…" + cut.split(" ", 1)[-1]
    if start + size < len(text):
        cut = cut.rsplit(" ", 1)[0] + "…"
    return cut
