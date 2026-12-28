"""Download the source data and build data/quran.db.

Raw responses are cached in data/raw, so a second run needs no network.
Run with: uv run quran-tutor-load
"""

import asyncio
import html
import json
import re
import unicodedata
from collections import defaultdict
from html.parser import HTMLParser

import httpx

from . import meanings
from .db import (
    DATA_DIR,
    DB_PATH,
    Base,
    Session,
    Surah,
    Tafsir,
    Translation,
    Verse,
    Word,
    WordMeaning,
    engine,
)
from .symbols import TAJWEED, printed, read_word

RAW = DATA_DIR / "raw"
API = "https://api.quran.com/api/v4"
TANZIL = (
    "https://tanzil.net/pub/download/index.php?marks=true&sajdah=true&rub=true"
    "&tatweel=true&quranType=uthmani&outType=txt-2&agree=true"
)
MORPHOLOGY = (
    "https://raw.githubusercontent.com/mustafa0x/quran-morphology/master/quran-morphology.txt"
)
RECITER = 7  # Mishary Alafasy
TRANSLATIONS = {  # language: (quran.com resource id, name)
    "en": (20, "Saheeh International"),
    "ur": (234, "Fatah Muhammad Jalandhari"),
    "hi": (122, "Maulana Azizul Haque al-Umari"),
}
TAFSIR = (169, "Ibn Kathir (Abridged)")
KEEP = {"explanations", "hadiths"}  # not rebuilt here
PAGE_SIZE = 50
VERSE_AUDIO = "https://verses.quran.com/"
# Numbered by word. The addresses in the API also count pause signs, so they play a later word.
WORD_AUDIO = "https://audio.qurancdn.com/wbw/{:03}_{:03}_{:03}.mp3"


async def fetch(client, limit, name, url, params=None):
    path = RAW / name
    if path.exists():
        return path.read_text("utf-8")
    async with limit:
        for attempt in range(5):
            try:
                response = await client.get(url, params=params)
                response.raise_for_status()
                break
            except httpx.HTTPError:
                if attempt == 4:
                    raise
                await asyncio.sleep(2**attempt)
    tmp = path.with_suffix(".part")
    tmp.write_text(response.text, "utf-8")
    tmp.rename(path)
    return response.text


async def download():
    RAW.mkdir(parents=True, exist_ok=True)
    limit = asyncio.Semaphore(4)
    async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
        tanzil, morphology, chapters = await asyncio.gather(
            fetch(client, limit, "tanzil.txt", TANZIL),
            fetch(client, limit, "morphology.txt", MORPHOLOGY),
            fetch(client, limit, "chapters.json", f"{API}/chapters", {"language": "en"}),
        )
        chapters = json.loads(chapters)["chapters"]
        jobs = []
        for lang, (resource, _) in TRANSLATIONS.items():
            for chapter in chapters:
                for page in range(1, (chapter["verses_count"] - 1) // PAGE_SIZE + 2):
                    params = {
                        "language": lang,
                        "words": "true",
                        "word_fields": "text_uthmani,text_uthmani_tajweed",
                        "translations": resource,
                        "audio": RECITER,
                        "per_page": PAGE_SIZE,
                        "page": page,
                    }
                    name = f"{lang}_{chapter['id']:03}_{page}.json"
                    url = f"{API}/verses/by_chapter/{chapter['id']}"
                    jobs.append((lang, fetch(client, limit, name, url, params)))
        tafsir_jobs = [
            fetch(
                client,
                limit,
                f"tafsir_{chapter['id']:03}_{page}.json",
                f"{API}/tafsirs/{TAFSIR[0]}/by_chapter/{chapter['id']}",
                {"per_page": PAGE_SIZE, "page": page},
            )
            for chapter in chapters
            for page in range(1, (chapter["verses_count"] - 1) // PAGE_SIZE + 2)
        ]
        print(f"Fetching {len(jobs) + len(tafsir_jobs)} pages (cached pages are skipped)...")
        bodies = await asyncio.gather(*(job for _, job in jobs))
        tafsir = [
            row
            for body in await asyncio.gather(*tafsir_jobs)
            for row in json.loads(body)["tafsirs"]
        ]
    verses = defaultdict(dict)  # verse key -> language -> verse
    for (lang, _), body in zip(jobs, bodies):
        for verse in json.loads(body)["verses"]:
            verses[verse["verse_key"]][lang] = verse
    return tanzil, morphology, chapters, verses, tafsir


def parse_tanzil(raw):
    rows = (line.split("|", 2) for line in raw.splitlines() if re.match(r"\d+\|\d+\|", line))
    return {f"{s}:{v}": text for s, v, text in rows}


def parse_morphology(raw):
    """Return {(surah, verse, word): [segment, ...]}."""
    words = defaultdict(list)
    for line in raw.splitlines():
        location, text, part, features = line.split("\t")
        surah, verse, word, _ = map(int, location.split(":"))
        tags = features.split("|")
        named = dict(t.split(":", 1) for t in tags if ":" in t)
        words[surah, verse, word].append(
            {
                "text": text,
                "part": part,
                "tags": [t for t in tags if ":" not in t],
                "root": named.get("ROOT"),
                "lemma": named.get("LEM"),
            }
        )
    return words


class TajweedParser(HTMLParser):
    """Collect [text, rule] pairs. For nested tags the outermost real rule wins."""

    def __init__(self):
        super().__init__()
        self.stack, self.parts = [], []

    def handle_starttag(self, tag, attrs):
        self.stack.append(dict(attrs).get("class"))

    def handle_endtag(self, tag):
        self.stack.pop()

    def handle_data(self, data):
        rule = next((r for r in self.stack if r in TAJWEED), None)
        self.parts.append([data.replace("\u200c", ""), rule])


def sound_units(parts):
    """Split [text, rule] parts into units: a letter or small vowel letter plus its marks.

    A ya or tatweel that only carries a small alif is one unit with it, because
    the two sources spell that seat differently.
    """
    units = []  # [text, rule, key]
    seat = ""
    for text, rule in parts:
        for ch in text:
            if ch == "\u0640":
                seat += ch
            elif ch == "\u0670":
                if not seat and units and units[-1][2] == "ى":
                    units[-1][1:] = [units[-1][1] or rule, ch]
                    units[-1][0] += ch
                else:
                    units.append([seat + ch, rule, ch])
                seat = ""
            elif skeleton(ch) or ch in "\u06e5\u06e6\u0671":
                units.append([seat + ch, rule, skeleton(ch) or ch])
                seat = ""
            elif units:
                units[-1][0] += seat + ch
                seat = ""
            else:
                seat += ch
    return units


def colour_word(text, markup):
    """Tanzil's spelling with tajweed rules from the coloured source.

    Returns ([[text, rule or null], ...], whether the rules could be applied).
    """
    parser = TajweedParser()
    parser.feed(markup)
    parser.close()
    # Signs sit on the last letter, so close the gap Tanzil leaves before them.
    text = re.sub(r" (?=[\u06d6-\u06dc])", "", printed(text))
    units = sound_units([[text, None]])
    rules = sound_units(parser.parts)
    if [u[2] for u in units] != [r[2] for r in rules]:
        return [[text, None]], False
    parts = []
    for (chars, _, _), (_, rule, _) in zip(units, rules):
        if parts and (parts[-1][1] == rule or unicodedata.category(chars[0]) == "Mn"):
            parts[-1][0] += chars
            parts[-1][1] = parts[-1][1] or rule
        else:
            parts.append([chars, rule])
    return parts, True


def skeleton(text):
    """Bare letters, for comparing two spellings of the same word."""
    text = unicodedata.normalize("NFD", text).replace("\u066e", "ى").replace("ي", "ى")
    return "".join(c for c in text if "\u0621" <= c <= "\u064a" and c != "\u0640")


def split_words(text, api_words):
    """Split a Tanzil verse into words, keeping detached signs with their word."""
    words, prefix = [], ""
    for token in text.split():
        if skeleton(token):
            words.append(prefix + token)
            prefix = ""
        elif token == "\u06de":  # section sign belongs to the word after it
            prefix = token + " "
        else:
            words[-1] += " " + token
    if len(words) - len(api_words) == 4:  # Tanzil puts the bismillah in verse 1
        words = words[4:]
    # In four verses the API counts a joined pair such as "ba'da ma" as one word.
    for i, api_word in enumerate(api_words):
        if len(words) > len(api_words) and len(skeleton(api_word)) > len(skeleton(words[i])):
            words[i : i + 2] = [" ".join(words[i : i + 2])]
    return words


def clean_translation(text):
    text = re.sub(r"<sup[^>]*>.*?</sup>", "", text)
    return html.unescape(re.sub(r"<[^>]+>", "", text)).strip()


def tafsir_passages(rows):
    """Merge rows into passages. A verse with no text belongs to the passage before it."""
    passages = []
    for row in rows:
        surah, verse = map(int, row["verse_key"].split(":"))
        # Arabic quotations are dropped: Quran text is only ever shown from Tanzil.
        text = re.sub(r'<(\w+) class="arabic[^>]*>.*?</\1>', " ", row["text"] or "", flags=re.S)
        text = html.unescape(re.sub(r"<[^>]+>", " ", text))
        text = " ".join(re.sub(r"[\u0600-\u06ff]+", " ", text).split())
        if text:
            passages.append(
                Tafsir(
                    source=TAFSIR[1],
                    surah_id=surah,
                    first_verse=verse,
                    last_verse=verse,
                    text=text,
                )
            )
        elif passages and passages[-1].surah_id == surah:
            passages[-1].last_verse = verse
    return passages


def build(tanzil, morphology, chapters, verses, tafsir):
    texts = parse_tanzil(tanzil)
    morph = parse_morphology(morphology)
    if len(texts) != 6236 or len(verses) != 6236:
        raise SystemExit(f"Expected 6236 verses, got {len(texts)} (Tanzil), {len(verses)} (API)")

    plain = []  # words whose coloured text has different letters from Tanzil
    sources = [t for t in Base.metadata.sorted_tables if t.name not in KEEP]
    Base.metadata.drop_all(engine, tables=sources)
    Base.metadata.create_all(engine)
    with Session.begin() as db:
        for c in chapters:
            db.add(
                Surah(
                    id=c["id"],
                    name_arabic=c["name_arabic"],
                    name=c["name_simple"],
                    meaning=c["translated_name"]["name"],
                    revelation_place=c["revelation_place"],
                    verse_count=c["verses_count"],
                    has_bismillah=c["bismillah_pre"],
                )
            )
        db.flush()
        db.add_all(tafsir_passages(tafsir))
        for key, by_lang in verses.items():
            surah, number = map(int, key.split(":"))
            v = by_lang["en"]
            audio = v["audio"]["url"]
            db.add(
                Verse(
                    id=v["id"],
                    surah_id=surah,
                    number=number,
                    text=texts[key],
                    juz=v["juz_number"],
                    page=v["page_number"],
                    audio_url=str(httpx.URL(VERSE_AUDIO).join(audio)),
                    segments=[s[-3:] for s in v["audio"]["segments"] if len(s) >= 3],
                )
            )
            for lang, verse in by_lang.items():
                db.add(
                    Translation(
                        verse_id=v["id"],
                        language=lang,
                        text=clean_translation(verse["translations"][0]["text"]),
                        source=TRANSLATIONS[lang][1],
                    )
                )
                for w in verse["words"]:
                    if w["char_type_name"] == "word" and w["translation"]["text"]:
                        db.add(
                            WordMeaning(
                                word_id=w["id"], language=lang, text=w["translation"]["text"]
                            )
                        )
            api_words = [w for w in v["words"] if w["char_type_name"] == "word"]
            tokens = split_words(texts[key], [w["text_uthmani"] for w in api_words])
            if len(tokens) != len(api_words):
                raise SystemExit(f"{key}: {len(tokens)} Tanzil words, {len(api_words)} API words")
            for w, text in zip(api_words, tokens):
                read_word(text)  # raises on any symbol we cannot explain
                tajweed, coloured = colour_word(text, w["text_uthmani_tajweed"])
                if not coloured:
                    plain.append(f"{key}:{w['position']}")
                segments = morph.get((surah, number, w["position"]), [])
                stem = next((s for s in segments if s["root"]), None) or next(
                    (s for s in segments if s["lemma"] and "PREF" not in s["tags"]), None
                )
                db.add(
                    Word(
                        id=w["id"],
                        verse_id=v["id"],
                        position=w["position"],
                        text=text,
                        tajweed=tajweed,
                        transliteration=w["transliteration"]["text"],
                        audio_url=WORD_AUDIO.format(surah, number, w["position"]),
                        root=stem and stem["root"],
                        lemma=stem and stem["lemma"],
                        grammar=[{k: s[k] for k in ("text", "part", "tags")} for s in segments],
                    )
                )
    with engine.begin() as connection:
        connection.exec_driver_sql("PRAGMA user_version = 0")  # the corrections are not in yet
    print(f"{meanings.apply()} word meanings corrected")
    print(f"{len(plain)} words shown without tajweed colours: {', '.join(plain[:20])}")
    print(f"Built {DB_PATH}")


def main():
    from . import ingest_hadith, search

    build(*asyncio.run(download()))
    ingest_hadith.main()
    search.build()


if __name__ == "__main__":
    main()
