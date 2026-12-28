"""Load Sahih al-Bukhari and Sahih Muslim in Arabic, English and Urdu.

The source keeps the standard hadith numbers, so citations match printed editions
and sunnah.com. Run alone with: uv run python -m quran_tutor.ingest_hadith
"""

import asyncio
import json

import httpx
from sqlalchemy import delete

from .db import Base, Hadith, Session, engine
from .ingest import RAW, fetch

SOURCE = "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions"
COLLECTIONS = ("bukhari", "muslim")
LANGUAGES = {"arabic": "ara", "english": "eng", "urdu": "urd"}


async def download():
    RAW.mkdir(parents=True, exist_ok=True)
    limit = asyncio.Semaphore(4)
    names = [(c, lang) for c in COLLECTIONS for lang in LANGUAGES]
    async with httpx.AsyncClient(timeout=120, follow_redirects=True) as client:
        bodies = await asyncio.gather(
            *(
                fetch(client, limit, f"hadith_{lang}_{c}.json", f"{SOURCE}/{LANGUAGES[lang]}-{c}.json")
                for c, lang in names
            )
        )
    return {name: json.loads(body) for name, body in zip(names, bodies)}


def standard_number(collection, row):
    """Muslim's 8.01 is printed as 8a. The introduction has its own numbering."""
    number = str(row.get("arabicnumber", row["hadithnumber"]))
    if collection == "muslim" and row["reference"]["book"] == 0:
        return f"Introduction {row['reference']['hadith']}"
    whole, _, part = number.partition(".")
    if len(part) == 2 and 1 <= int(part) <= 26:
        return whole + chr(ord("a") + int(part) - 1)
    return number


def build(editions):
    Base.metadata.create_all(engine)
    count = 0
    with Session.begin() as db:
        db.execute(delete(Hadith))
        for collection in COLLECTIONS:
            texts = {
                lang: {h["hadithnumber"]: h["text"].strip() for h in editions[collection, lang]["hadiths"]}
                for lang in LANGUAGES
            }
            sections = editions[collection, "english"]["metadata"]["sections"]
            for row in editions[collection, "english"]["hadiths"]:
                key = row["hadithnumber"]
                if not texts["english"][key] or not texts["arabic"].get(key):
                    continue
                count += 1
                db.add(
                    Hadith(
                        id=count,
                        collection=collection,
                        number=standard_number(collection, row),
                        book=sections.get(str(row["reference"]["book"]), ""),
                        **{lang: texts[lang].get(key, "") for lang in LANGUAGES},
                    )
                )
    print(f"Loaded {count} hadiths")


def main():
    build(asyncio.run(download()))


if __name__ == "__main__":
    main()
