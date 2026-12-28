# Quran Tutor

Learn to read, pronounce and understand the Quran, word by word.

## What works now

- All 114 surahs in a word-by-word or plain reading view
- Meanings and translations in English, Urdu and Hindi
- Tap a word to see its letters, vowel marks, tajweed rules, stop sign, root and grammar
- See how the same word is translated in other surahs. For example, *ummah* is
  "period" in 12:45 and "nation" or "religion" elsewhere
- **Explain this word:** a team of AI agents studies the word and explains its meanings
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

For AI explanations, copy `.env.example` to `.env` and add a key from
[console.groq.com](https://console.groq.com). Everything else works without one.

## Word Meaning agents

```
collect ─┬─> context readers (parallel) ─┬─> writer ─> reviewer ─┬─> answer
         └─> tafsir researcher ──────────┘     ^────── retry ─────┘
```

| Step | What it does | Built with |
|---|---|---|
| Collect | Picks up to 12 varied uses of the word | SQL |
| Context readers | Decide what the word means in each verse | LangGraph `Send`, structured output |
| Tafsir researcher | Searches Ibn Kathir and quotes it | LangChain `create_agent`, LlamaIndex BM25 |
| Writer | Groups the uses by meaning, in English, Urdu or Hindi | LangChain structured output |
| Reviewer | Code checks first, then a second model call. Up to 3 drafts | LangGraph loop |

- Agents refer to verses by number, and code turns the numbers into real references.
- A tafsir quote is shown only if it appears word for word in the source.
- Approved explanations are saved, so each word is only paid for once.
- If the reviewer still has doubts, the learner sees them.

The tests run the agents against a local stand-in for the Groq API (`tests/fake_groq.py`),
so they need no key.

## How it is built

| File | Purpose |
|---|---|
| `ingest.py` | Downloads the sources, compares them, builds the database |
| `db.py` | Tables. Languages are rows, so adding one needs no new columns |
| `symbols.py` | Fixed rules for letters, marks, stop signs and tajweed |
| `grammar.py` | Readable labels for grammar tags |
| `words.py` | Finds every use of a word and picks a varied sample |
| `tafsir.py` | Searches the commentary with LlamaIndex |
| `word_agent.py` | The LangGraph workflow |
| `llm.py` | Model settings |
| `api.py` | FastAPI endpoints and the web app |
| `web/` | Interface in plain HTML, CSS and JavaScript |

**Quran text is never generated.** Every word comes from the Tanzil text, and the tests
check that the words rebuild it exactly. The load fails if a verse does not line up or
contains a sign the app cannot explain.

## Next

A chatbot that answers from the Quran and hadith with sources, then recitation practice.

## Sources

- Arabic text: [Tanzil Project](https://tanzil.net), CC BY 3.0, used unmodified
- Word meanings, translations, tafsir, tajweed rules and audio: [Quran.com](https://quran.com)
- Roots and grammar: [Quranic Arabic Corpus](https://corpus.quran.com), in the
  [mustafa0x/quran-morphology](https://github.com/mustafa0x/quran-morphology) version

Data is downloaded, not included here. Check each source's terms before publishing or
commercial use, especially for the translations.
