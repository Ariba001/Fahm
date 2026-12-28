# Quran Tutor

Learn to read, pronounce and understand the Quran, word by word.

## What works now

- All 114 surahs in a word-by-word or plain reading view
- Meanings and translations in English, Urdu and Hindi
- Tap a word to see its letters, vowel marks, tajweed rules, stop sign, root and grammar
- See how the same word is translated in other surahs. For example, *ummah* is
  "period" in 12:45 and "nation" or "religion" elsewhere
- **Explain this word:** a team of AI agents studies the word and explains its meanings
- **Ask:** a chatbot that answers from the Quran, Sahih al-Bukhari and Sahih Muslim,
  always with its sources, in English, Urdu, Hindi or Arabic
- **Prophets:** the stories of the 25 prophets named in the Quran. Every event lists the
  passages that tell it, with the hadiths that speak of him. No AI is involved
- Recitation by Mishary Alafasy with each word highlighted as it is read
- A guide to every sign used in the text

## Run it

Needs [uv](https://docs.astral.sh/uv/).

```bash
uv sync
uv run quran-tutor-load                      # once: downloads the data, builds the database and search index
uv run uvicorn quran_tutor.api:app           # then open http://localhost:8000
uv run pytest
```

Fonts and audio load from the internet.

For AI explanations and answers, copy `.env.example` to `.env` and add a key from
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

## Chat agents

```
plan ─┬─> Quran researcher  ─┬─> writer ─> reviewer ─┬─> answer
      ├─> hadith researcher ─┘     ^───── retry ─────┘
      └─> direct reply: a reference such as 2:255, or an unrelated question
```

- **Search** combines meaning (Chroma vectors) and keywords (BM25) with LlamaIndex. The
  embedding model runs locally, so searching is free.
- **The planner** turns a question in any language into short English topics, because full
  sentences search badly.
- **Texts come from the database.** Models only return source numbers.
- **Code rejects** missing or unknown sources, invented quotations and vowelled Arabic. A
  reviewer model then checks the meaning. If two drafts fail, only the sources are shown.
- **Conversations are saved** with a LangGraph checkpointer, so follow-ups work.
- Personal rulings are referred to a scholar.

Search quality, from `uv run python evals/search.py` (a right source in the top 5):

| Method | Quran, 20 topics | Hadith, 15 topics |
|---|---|---|
| Meaning only | 17 | 9 |
| Keywords only | 16 | 13 |
| **Combined** | **19** | **14** |

The topic lists are small and hand-picked, so treat these as a way to compare methods.

The tests run the agents against a local stand-in for the Groq API (`tests/fake_groq.py`),
so they need no key.

## Prophets' stories

This page shows only exact texts, so nothing depends on a model.

- `prophets.toml` holds the events and their verse references, checked by reading each passage.
- Every other verse that names a prophet is found from the grammar data. The tests compare
  the totals with the commonly known counts, such as 136 for Musa.
- Hadiths are matched by name in the English text. Names shared with narrators, such as
  Ibrahim and Musa, were checked by hand and listed one by one.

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
| `ingest_hadith.py` | Loads Bukhari and Muslim with their standard numbers |
| `search.py` | Quran and hadith search indexes |
| `chat_agent.py` | The LangGraph chat workflow |
| `prophets.py`, `prophets.toml` | The prophets' stories and where they are told |
| `guards.py` | Checks on model output |
| `llm.py` | Model settings |
| `api.py` | FastAPI endpoints and the web app |
| `web/` | Interface in plain HTML, CSS and JavaScript |

**Quran text is never generated.** Every word comes from the Tanzil text, and the tests
check that the words rebuild it exactly. The load fails if a verse does not line up or
contains a sign the app cannot explain.

## Next

Recitation practice, then lessons and quizzes based on progress.

## Sources

- Arabic text: [Tanzil Project](https://tanzil.net), CC BY 3.0, used unmodified
- Word meanings, translations, tafsir, tajweed rules and audio: [Quran.com](https://quran.com)
- Roots and grammar: [Quranic Arabic Corpus](https://corpus.quran.com), in the
  [mustafa0x/quran-morphology](https://github.com/mustafa0x/quran-morphology) version

- Hadith: [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api), public domain.
  Its Arabic and English were compared with
  [hadith-json](https://github.com/AhmedBaset/hadith-json), which follows sunnah.com

Data is downloaded, not included here. Check each source's terms before publishing or
commercial use, especially for the translations.
