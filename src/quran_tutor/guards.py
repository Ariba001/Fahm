"""Checks on model output that need no judgement, shared by the agents."""

import re

from pydantic import BaseModel, Field


class Review(BaseModel):
    approved: bool
    problems: list[str] = Field(description="Specific errors to fix. Empty if approved")


VOWELS = re.compile(r"[\u064b-\u0650\u0652\u0670]")


def vowelled_arabic(text):
    """True if neighbouring words are fully vowelled, as only scripture is.

    In model output that means Quran or hadith text written from memory. Single
    marks are normal in Urdu (براہِ راست) and in everyday Arabic (يُعَدّ).
    """
    full = [len(VOWELS.findall(word)) >= 2 for word in text.split()]
    return any(a and b for a, b in zip(full, full[1:]))


def plain(text):
    return " ".join(re.sub(r"[^\w\s]", " ", text.lower()).split())


def invented_quotes(text, sources):
    """Quoted passages of four or more words that are not in the sources."""
    known = [plain(s) for s in sources]
    quotes = re.findall(r"[“\"«]([^”\"»]+)[”\"»]", text)
    return [q for q in quotes if len(q.split()) >= 4 and not any(plain(q) in k for k in known)]
