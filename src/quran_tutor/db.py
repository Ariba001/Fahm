"""Database schema. This is the only source of Quran text in the application."""

import os
from pathlib import Path

from sqlalchemy import JSON, ForeignKey, Index, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

DATA_DIR = Path(os.getenv("QURAN_DATA_DIR", Path(__file__).resolve().parents[2] / "data"))
DB_PATH = DATA_DIR / "quran.db"

engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})
Session = sessionmaker(bind=engine)


class Base(DeclarativeBase):
    pass


class Surah(Base):
    __tablename__ = "surahs"
    id: Mapped[int] = mapped_column(primary_key=True)
    name_arabic: Mapped[str]
    name: Mapped[str]
    meaning: Mapped[str]
    revelation_place: Mapped[str]
    verse_count: Mapped[int]
    has_bismillah: Mapped[bool]


class Verse(Base):
    __tablename__ = "verses"
    id: Mapped[int] = mapped_column(primary_key=True)
    surah_id: Mapped[int] = mapped_column(ForeignKey("surahs.id"), index=True)
    number: Mapped[int]
    text: Mapped[str]  # verbatim Tanzil text
    juz: Mapped[int]
    page: Mapped[int]
    audio_url: Mapped[str]
    segments: Mapped[list] = mapped_column(JSON)  # [[word position, start ms, end ms], ...]


class Word(Base):
    __tablename__ = "words"
    id: Mapped[int] = mapped_column(primary_key=True)
    verse_id: Mapped[int] = mapped_column(ForeignKey("verses.id"), index=True)
    position: Mapped[int]
    text: Mapped[str]
    tajweed: Mapped[list] = mapped_column(JSON)  # [[text, rule or null], ...]
    transliteration: Mapped[str | None]
    audio_url: Mapped[str | None]
    root: Mapped[str | None] = mapped_column(index=True)
    lemma: Mapped[str | None] = mapped_column(index=True)
    grammar: Mapped[list] = mapped_column(JSON)  # [{text, tags}, ...]


class WordMeaning(Base):
    """One row per word per language, so a new language is only new rows."""

    __tablename__ = "word_meanings"
    word_id: Mapped[int] = mapped_column(ForeignKey("words.id"), primary_key=True)
    language: Mapped[str] = mapped_column(primary_key=True)
    text: Mapped[str]


class Translation(Base):
    __tablename__ = "translations"
    verse_id: Mapped[int] = mapped_column(ForeignKey("verses.id"), primary_key=True)
    language: Mapped[str] = mapped_column(primary_key=True)
    text: Mapped[str]
    source: Mapped[str]


class Tafsir(Base):
    """One commentary passage. It often covers several verses at once."""

    __tablename__ = "tafsir"
    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[str]
    surah_id: Mapped[int] = mapped_column(ForeignKey("surahs.id"), index=True)
    first_verse: Mapped[int]
    last_verse: Mapped[int]
    text: Mapped[str]


class Hadith(Base):
    __tablename__ = "hadiths"
    id: Mapped[int] = mapped_column(primary_key=True)
    collection: Mapped[str] = mapped_column(index=True)  # "bukhari" or "muslim"
    number: Mapped[str]  # the standard number, such as "8a"
    book: Mapped[str]
    arabic: Mapped[str]
    english: Mapped[str]
    urdu: Mapped[str]


class Explanation(Base):
    """Saved output of the Word Meaning agents. Kept when the source data is rebuilt."""

    __tablename__ = "explanations"
    word_id: Mapped[int] = mapped_column(primary_key=True)
    language: Mapped[str] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(primary_key=True)
    result: Mapped[dict] = mapped_column(JSON)


Index("ix_verse_ref", Verse.surah_id, Verse.number, unique=True)
