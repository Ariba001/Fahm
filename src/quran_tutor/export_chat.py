"""Prepares the online chat, which runs on Cloudflare: backend/shared.js and backend/chat.sql.

shared.js holds the prompts, messages and reply formats of chat_agent.py, so both chats follow
the same instructions. chat.sql fills the search database. It is not in the repository.

Quran.com's translations may not be stored online, so the online chat searches and reads two
old translations: Pickthall (1930) and Yusuf Ali (1934). Learners still see the usual one.

Run with: uv run python -m quran_tutor.export_chat
"""

import asyncio
import json
import re

import httpx
from langchain_core.utils.function_calling import convert_to_openai_function
from sqlalchemy import select

from . import chat_agent as chat
from .db import Hadith, Session, Surah, Verse
from .export_site import HERE, hadith_keys
from .ingest import RAW, fetch
from .search import MIN_WORDS

BACKEND = HERE.parents[1] / "backend"
SOURCE = "https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions"
EDITIONS = {"pickthall": "eng-mohammedmarmadu", "yusufali": "eng-yusufaliorig"}
# Pickthall's names, in the spelling the rest of the app uses.
SPELLINGS = {
    "Zachariah": "Zechariah", "Shu'eyb": "Shuʿayb", "Idris": "Idrees", "Iblis": "Iblees",
    "Dhu'l-Kifl": "Dhul-Kifl", "Dhu'l-Qarneyn": "Dhul-Qarnayn",
}
LARGEST = 90_000  # bytes in one statement. Cloudflare allows 100,000


async def download():
    limit = asyncio.Semaphore(2)
    async with httpx.AsyncClient(timeout=120, follow_redirects=True) as client:
        bodies = await asyncio.gather(
            *(fetch(client, limit, f"quran_{n}.json", f"{SOURCE}/{e}.json") for n, e in EDITIONS.items())
        )
    return [{(v["chapter"], v["verse"]): v["text"].strip() for v in json.loads(b)["quran"]} for b in bodies]


def shared():
    schemas = {}
    for model in (chat.Plan, chat.Selection, chat.Answer, chat.AnswerReview, chat.Translated):
        made = convert_to_openai_function(model, strict=True)
        schemas[model.__name__] = {"name": made["name"], "strict": True, "schema": made["parameters"]}
    names = """COLLECTIONS LANGUAGES MAX_DRAFTS REMEMBERED_TURNS MAX_VERSES_SHOWN CANDIDATES KEEP
        OVERVIEW_CANDIDATES OVERVIEW_KEEP MAX_MENTIONS MAX_TOPICS OVERVIEW_TOPICS NAMES SHORT NEARBY EXCERPT
        NOT_FOUND OFF_TOPIC SOURCES_ONLY SCHOLAR PLAN_PROMPT OVERVIEW_PROMPT SELECT_PROMPT WRITE_PROMPT
        REVIEW_PROMPT TRANSLATE_PROMPT TERMS ENOUGH_PARAGRAPHS RESEARCH LENGTHS""".split()
    with Session() as db:
        surahs = list(db.scalars(select(Surah.name).order_by(Surah.id)))
    values = {**{n: getattr(chat, n) for n in names}, "SURAHS": surahs, "SCHEMAS": schemas}
    text = json.dumps(values, ensure_ascii=False, indent=1)
    return f"/* Made by export_chat.py from chat_agent.py. Do not edit it here. */\nexport default {text};\n"


def quoted(value):
    return str(value) if isinstance(value, int) else "'" + value.replace("'", "''") + "'"


def inserts(table, rows):
    """Many rows in each statement, below the size limit."""
    start, batch, size = f"INSERT INTO {table} VALUES\n", [], 0
    for row in rows:
        line = f"({','.join(map(quoted, row))})"
        length = len(line.encode()) + 2
        if batch and size + length > LARGEST:
            yield start + ",\n".join(batch) + ";\n"
            batch, size = [], 0
        batch.append(line)
        size += length
    if batch:
        yield start + ",\n".join(batch) + ";\n"


def respell(text):
    for theirs, ours in SPELLINGS.items():
        text = re.sub(rf"\b{re.escape(theirs)}\b", ours, text)
    return text


def database(pickthall, yusuf_ali):
    keys = hadith_keys()
    with Session() as db:
        verses = db.execute(select(Verse.id, Verse.surah_id, Verse.number).order_by(Verse.id)).all()
        hadiths = db.scalars(select(Hadith).order_by(Hadith.id)).all()
    quran = [(i, s, v, respell(pickthall[s, v])) for i, s, v in verses]
    yield """DROP TABLE IF EXISTS quran;
DROP TABLE IF EXISTS hadiths;
DROP TABLE IF EXISTS quran_search;
DROP TABLE IF EXISTS hadith_search;
CREATE TABLE IF NOT EXISTS used (day TEXT, who TEXT, count INTEGER, PRIMARY KEY (day, who)) WITHOUT ROWID;
CREATE TABLE quran (id INTEGER PRIMARY KEY, surah INTEGER, verse INTEGER, text TEXT);
CREATE TABLE hadiths (id INTEGER PRIMARY KEY, collection TEXT, key TEXT, number TEXT, book TEXT, text TEXT);
CREATE VIRTUAL TABLE quran_search USING fts5(text, content='', tokenize='porter unicode61');
CREATE VIRTUAL TABLE hadith_search USING fts5(text, content='', tokenize='porter unicode61');
"""
    yield from inserts("quran", quran)
    yield from inserts(
        "hadiths",
        ((h.id, h.collection, str(keys[h.collection, h.number, h.english]), h.number, h.book, h.english) for h in hadiths),
    )
    # The search tables hold only the index, so they need the row ids by name.
    yield from inserts("quran_search(rowid, text)", ((i, f"{text} {yusuf_ali[s, v]}") for i, s, v, text in quran))
    yield from inserts(
        "hadith_search(rowid, text)", ((h.id, h.english) for h in hadiths if len(h.english.split()) >= MIN_WORDS)
    )
    yield "CREATE INDEX hadith_numbers ON hadiths (collection, number);\n"


def main():
    (BACKEND / "shared.js").write_text(shared(), "utf-8")
    pickthall, yusuf_ali = asyncio.run(download())
    with (BACKEND / "chat.sql").open("w", encoding="utf-8") as file:
        file.writelines(database(pickthall, yusuf_ali))
    print(f"Built {BACKEND}/chat.sql, {(BACKEND / 'chat.sql').stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
