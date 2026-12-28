# Quran Tutor

Learn to read, pronounce and understand the Quran, word by word.

## What works now

- All 114 surahs in a word-by-word or plain reading view
- Meanings and translations in English, Urdu and Hindi
- Tap a word to see its letters, vowel marks, tajweed rules, stop sign, root and grammar
- See how the same word is translated in other surahs. For example, *ummah* is
  "period" in 12:45 and "nation" or "religion" elsewhere
- Recitation by Mishary Alafasy with each word highlighted as it is read
- A guide to every sign used in the text

## Run it

Needs [uv](https://docs.astral.sh/uv/).

```bash
uv sync
uv run quran-tutor-load                      # once: downloads the data and builds data/quran.db
uv run uvicorn quran_tutor.api:app           # then open http://localhost:8000
uv run pytest
```

Fonts and audio load from the internet.

## How it is built

| File | Purpose |
|---|---|
| `ingest.py` | Downloads the sources, compares them, builds the database |
| `db.py` | Tables. Languages are rows, so adding one needs no new columns |
| `symbols.py` | Fixed rules for letters, marks, stop signs and tajweed |
| `grammar.py` | Readable labels for grammar tags |
| `api.py` | FastAPI endpoints and the web app |
| `web/` | Interface in plain HTML, CSS and JavaScript |

**Quran text is never generated.** Every word comes from the Tanzil text, and the tests
check that the words rebuild it exactly. The load fails if a verse does not line up or
contains a sign the app cannot explain.

## Next

LangGraph agents for word meanings, Quran and hadith questions, and recitation practice,
using LangChain for tools and LlamaIndex for retrieval.

## Sources

- Arabic text: [Tanzil Project](https://tanzil.net), CC BY 3.0, used unmodified
- Word meanings, translations, tajweed rules and audio: [Quran.com](https://quran.com)
- Roots and grammar: [Quranic Arabic Corpus](https://corpus.quran.com), in the
  [mustafa0x/quran-morphology](https://github.com/mustafa0x/quran-morphology) version

Data is downloaded, not included here. Check each source's terms before publishing or
commercial use, especially for the translations.
