# Fahm

Learn to read, pronounce and understand the Quran, word by word.
*Fahm* (فهم) means understanding. The Python package keeps its first name, `quran_tutor`.

## What works now

- A home page with a mushaf that opens onto the list of surahs
- All 114 surahs in a word-by-word or plain reading view
- Meanings and translations in English, Urdu and Hindi
- Every surah has a page with its whole Urdu translation. While its Urdu audio plays, the Hindi is shown under each verse
- Tap a word to open a card with its letters, vowel marks, tajweed rules, stop sign, root and grammar
- See how the same word is translated in other surahs. For example, *ummah* is
  "period" in 12:45 and "nation" or "religion" elsewhere
- **Explain this word:** a team of AI agents studies the word and explains its meanings
- **Ask:** a chatbot that answers from the Quran, Sahih al-Bukhari and Sahih Muslim,
  always with its sources, in English, Urdu, Hindi or Arabic
- **Learn:** a tutor that teaches the Quran with its meaning, remembers which words you know
  and brings each one back before you forget it, in English, Urdu or Hindi. Follow the course, any juz or
  any dua: they share one memory, and each keeps its own unfinished lesson.
  A streak, a daily goal and a calendar of the last five weeks show how regularly you study
- **Recite:** listens to your recitation and shows which letters, vowels or words were different,
  with a tip for making the right sound
- **Prophets:** the stories of the 25 prophets named in the Quran. Every event lists the
  passages that tell it, with the hadiths that speak of him. No AI is involved
- **Reflect:** the book on the home page opens onto cards to slide through instead of a feed: verses,
  hadiths of Bukhari and Muslim, duas, words, names of Allah and stories. They move on by themselves until
  you pause them. The references are in `reflect.toml`
- **Adhkar:** 25 duas and azkar in Arabic, Roman, English, Urdu and Hindi, each with its source
- **Namaz:** how to pray, step by step, with the meaning of everything recited in English, Urdu and Hindi.
  The steps are in `web/namaz.js`, and the tests compare the Arabic with the Quran, Bukhari and Muslim
- **Names:** the 99 names of Allah with their meanings in English, Urdu and Hindi, and their sound.
  The nasheed plays from YouTube. The list is in `web/names.js`
- **Books:** the Quran, tafsir and hadith books behind the references, to read online or as PDFs.
  Only links are kept, in `web/books.js`
- Recitation by Mishary Alafasy with each word highlighted as it is read, the Urdu translation read by
  Shamshad Ali Khan (from EveryAyah), or each verse in Arabic and then in Urdu. While listening you can
  pause, go back 5 seconds, or move to the previous or next verse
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
- **Other languages:** every answer is written and checked in English, where the models make the
  fewest mistakes, and then translated. `chat_terms.tsv` gives the Hindi and Urdu words for Islamic
  terms and prophets' names. A teacher should read it.
- **A paragraph the reviewer rejects** is left out, or the answer is written again.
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

## The tutor

```
plan ─> learner (waits for an answer) ─> grade ─┬─> finish
             ^── next step, again, or back ─────┘
```

- **Course:** 261 verses: Al-Fatihah and the last ten surahs, then 97 well-known verses chosen
  for their common words (Ayat al-Kursi among them), then surahs 104 back to 93. The words
  taught make up about three quarters of the Quran's text, counting every form of a word.
- **Meanings:** a word with clearly different meanings is learned once for each, such as ما
  "what" and "not". The list is `SENSES` in `lessons.py`.
- **A lesson:** words due for review, then one to three verses. For each verse: listen, learn
  the new words, answer questions, put the meaning in order, then compare the translation.
  A learner can go back, which undoes the last answer, or finish early and keep the results so far.
- **Memory:** [FSRS](https://github.com/open-spaced-repetition/py-fsrs) chooses the day each
  word comes back. Words a learner mixes up are offered together as options.
- **Skipping:** a question or a whole verse can be skipped without a score. Skipped verses are
  listed on the progress page and come back after all the others.
- **Pace:** a level check sets it, then each lesson's score moves it up or down. A verse with
  a low score is taught again.
- **LangGraph** pauses at every step with `interrupt` and saves the lesson, so it can go on
  after a restart, even in another language.
- **Your own translation:** with a Groq key, a learner can write what a verse means and see which
  words they left out or changed. The text is sent to Groq. The model returns only word numbers,
  and code shows those words from the database. It never changes a score.
- **No other AI is used.** Code asks the questions and keeps the scores.

Progress for one learner is kept in `data/progress.db` and `data/lessons.db`. Delete both to
start again.

## Word meanings

The source's Hindi had English in 6,907 words and its Urdu had 280 gaps. `meanings.tsv` holds
the corrections, and every page uses them. Each line has a note: `translated` (filled in from
the other language), `corrected` (the source was wrong), or `check` (a teacher should read it).
The app loads the file again whenever it changes. No scholar has reviewed it yet.

```
uv run python -m quran_tutor.meanings    # lists the meanings to check
```

## The version for GitHub Pages

`docs/` is the app without a server: reading, word pages, prophets, adhkar, namaz, names, books and the tutor. Progress is
kept in each visitor's browser and can be saved to a file. "Explain this word", the translation
check and the recitation listener need the full app.

```
uv run python -m quran_tutor.export_site    # rebuild docs/ after any change to the app
```

Quran.com does not allow its texts in a public repository. So `docs/` holds only the Tanzil
text, grammar, references and our corrections, and the browser loads translations, word
meanings and tajweed colours when they are shown. It asks `CONTENT_API` in `export_site.py`.

`backend/` is that address: a small Cloudflare Worker that asks Quran Foundation with our
account. It answers only our site, sends only the fields the site shows, and keeps answers for
five days (their limit is one week). To put it online:

```
cd backend
npx wrangler login
npx wrangler deploy                          # prints the address, for CONTENT_API
npx wrangler secret put QF_CLIENT_ID         # asks for the value, which is not saved here
npx wrangler secret put QF_CLIENT_SECRET
```

### The chat on the site

`backend/chat.js` follows the same steps as the chat above, with the same prompts and checks, on
Cloudflare's free plan. No computer of ours has to be on.

- **Search** uses keywords only (SQLite FTS5 in Cloudflare D1), because the full index does not
  fit there. On the topics of `evals/` it finds a right source in the top 5 for 18 of 20 Quran
  topics and 14 of 15 hadith topics, against 19 and 14 in the full app.
- **Translations:** the models read Pickthall and Yusuf Ali, which are old enough to keep online.
  Learners see the exact texts, which the page loads as usual.
- **Computing time:** each question runs in a Durable Object, because a free Worker stops after
  10 ms and a question needs up to 40.
- **Free questions** use our Groq key: `FREE_EACH` a day for each visitor and `FREE_TOTAL` for
  everyone, set in `wrangler.toml`. After that, a visitor can add a free Groq key of their own. It
  stays in their browser and is passed on to Groq, never saved.
- **Privacy:** questions are not saved. Visitors are counted under a scrambled name that changes
  every day.

```
uv run python -m quran_tutor.export_chat     # makes shared.js and chat.sql from the app
cd backend
npx wrangler deploy                          # creates the database the first time
npx wrangler d1 execute fahm-chat --remote --file chat.sql
npx wrangler secret put GROQ_API_KEY         # a free key from console.groq.com
```

Run `export_chat` again after any change to the prompts in `chat_agent.py`.

## Listening to recitation

Speech-to-text guesses the word that was meant, so it hides pronunciation mistakes. This uses
[Quran Muaalem](https://huggingface.co/obadx/muaalem-model-v3_2), a model that writes down
single sounds, and `quran-transcript`, which turns a verse into the sounds it needs under the
rules of tajweed. For each sound we compare how likely the right one is with the sounds people
confuse it with (ح and ه, ص and س, a and i), and speak up only when the evidence is strong.

```
uv sync --extra recitation
uv run python -m quran_tutor.recitation    # downloads the model, 2.4 GB
```

It works on a graphics card (1.6 GB of memory) or on the processor alone. Recordings stay on
the computer and are not saved. Without the model, the rest of the app works as before.

| Check | Result |
|---|---|
| Mistakes planted in four expert reciters' audio (7,552) | 97% caught and named |
| False complaints on their 218 complete recordings | none |
| Real swapped sounds in [QuranMB](https://huggingface.co/datasets/IqraEval/QuranMB.v2) (1,011) | 62% caught |
| False complaints there | about two in every five recordings |

So it helps with practice and misses some mistakes. **It does not check** how long a sound is
held, nasal sounds, a single skipped letter, or fine tajweed. It does not replace a teacher:

> This Quranic Teacher is an artificial-intelligence model that may make mistakes. It is
> intended for assistance only and must not be relied upon. It is not a replacement for a
> proficient, authorized teacher, because the Quran is only received through oral transmission
> (mushafahah).

The model's [license](https://huggingface.co/obadx/muaalem-model-v3_2/blob/main/LICENSE) asks
for this notice, forbids advertisements, and requires free access for those who cannot pay.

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
| `meanings.py`, `meanings.tsv` | Corrections to the word meanings |
| `translation_check.py` | Compares a learner's own translation with the verse |
| `lessons.py` | The course, the juz and the duas, their questions and the level check |
| `dua_words.tsv` | The meaning of every word in the duas |
| `recitation.py` | Compares a recording with the sounds of a verse |
| `tutor.py` | The learner's memory, the lesson graph and progress |
| `prophets.py`, `prophets.toml` | The prophets' stories and where they are told |
| `reflect.py`, `reflect.toml` | The references of the Reflect page |
| `adhkar.py`, `adhkar.toml` | The duas and azkar. Quran duas take their Arabic from the database |
| `guards.py` | Checks on model output |
| `llm.py` | Model settings |
| `export_site.py`, `site/` | Builds the version for GitHub Pages |
| `backend/worker.js` | Gives the GitHub Pages version its verses, and counts free questions |
| `backend/chat.js`, `export_chat.py` | The chat of the GitHub Pages version, and its data |
| `api.py` | FastAPI endpoints and the web app |
| `web/` | Interface in plain HTML, CSS and JavaScript |

**Quran text is never generated.** Every word comes from the Tanzil text, and the tests
check that the words rebuild it exactly. The load fails if a verse does not line up or
contains a sign the app cannot explain.

## Next

A teacher's review of the word meanings, surahs 78 to 92 in the course, then the length of
sounds and nasal sounds in recitation.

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
