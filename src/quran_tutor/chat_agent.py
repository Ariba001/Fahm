"""Chat agents: answer questions from the Quran, Bukhari and Muslim, with sources.

    plan ─┬─> quran_researcher  ─┬─> write ─> verify ─> answer
          ├─> hadith_researcher ─┘     ^── retry ─┘
          └─> reply directly (a reference to show, or an unrelated question)

Agents only pick sources by number. The verses and hadiths a learner sees are
read from the database, never from a model.
"""

import logging
import re
import sqlite3
from pathlib import Path
from typing import Annotated, Literal, TypedDict

from groq import BadRequestError
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Send
from pydantic import BaseModel, Field
from sqlalchemy import select

from .db import DATA_DIR, Hadith, Session, Surah, Translation, Verse, Word
from .guards import Review, invented_quotes, vowelled_arabic
from .llm import FAST_MODEL, STRONG_MODEL, structured
from .search import search
from .symbols import with_families

COLLECTIONS = {"bukhari": "Sahih al-Bukhari", "muslim": "Sahih Muslim"}
LANGUAGES = {"en": "English", "ur": "Urdu", "hi": "Hindi", "ar": "Arabic"}
MAX_DRAFTS = 2
ENOUGH_PARAGRAPHS = 2  # with this many good ones, a wrong paragraph is left out without a new draft
REMEMBERED_TURNS = 3
MAX_VERSES_SHOWN = 10
CANDIDATES = {"quran": 18, "hadith": 6}  # hadiths are longer
KEEP = {"quran": 4, "hadith": 4}
# A broad question, such as the life of a prophet, needs a source for every episode.
OVERVIEW_CANDIDATES = {"quran": 16, "hadith": 10}
MAX_MENTIONS = 60  # verses naming the person, added to what the searches find
OVERVIEW_KEEP = {"quran": 12, "hadith": 4}
MAX_TOPICS, OVERVIEW_TOPICS = 3, 8
# The English translations use these spellings, so the searches must too.
NAMES = {
    "ibrahim": "Abraham", "ismail": "Ishmael", "ishaq": "Isaac", "yaqub": "Jacob",
    "yusuf": "Joseph", "musa": "Moses", "harun": "Aaron", "isa": "Jesus", "maryam": "Mary",
    "nuh": "Noah", "lut": "Lot", "dawud": "David", "sulaiman": "Solomon", "sulayman": "Solomon",
    "yunus": "Jonah", "ayyub": "Job", "zakariya": "Zechariah", "yahya": "John",
    "ilyas": "Elias", "jibril": "Gabriel", "firaun": "Pharaoh",
}
SHORT = 120  # a verse with fewer characters rarely makes sense alone
NEARBY = 4  # so it is read with this many verses before and after it
EXCERPT = 700  # characters of each source given to the models

NOT_FOUND = {
    "en": "I could not find a clear answer to this in the Quran, Sahih al-Bukhari or Sahih Muslim. Try asking in other words.",
    "ur": "مجھے قرآن، صحیح بخاری یا صحیح مسلم میں اس کا واضح جواب نہیں ملا۔ براہ کرم سوال دوسرے الفاظ میں پوچھیں۔",
    "hi": "मुझे क़ुरआन, सहीह बुख़ारी या सहीह मुस्लिम में इसका स्पष्ट उत्तर नहीं मिला। कृपया दूसरे शब्दों में पूछें।",
    "ar": "لم أجد جوابا واضحا في القرآن أو صحيح البخاري أو صحيح مسلم. حاول طرح السؤال بصيغة أخرى.",
}
OFF_TOPIC = {
    "en": "I can only help with questions about the Quran and hadith.",
    "ur": "میں صرف قرآن اور حدیث سے متعلق سوالات میں مدد کر سکتا ہوں۔",
    "hi": "मैं केवल क़ुरआन और हदीस से जुड़े सवालों में मदद कर सकता हूँ।",
    "ar": "يمكنني المساعدة فقط في الأسئلة المتعلقة بالقرآن والحديث.",
}
SOURCES_ONLY = {
    "en": "I could not write an answer that passed my checks, but these sources are related to your question.",
    "ur": "میں ایسا جواب نہیں لکھ سکا جو جانچ پر پورا اترے، لیکن یہ حوالے آپ کے سوال سے متعلق ہیں۔",
    "hi": "मैं ऐसा उत्तर नहीं लिख सका जो जाँच में सही उतरे, लेकिन ये स्रोत आपके सवाल से जुड़े हैं।",
    "ar": "لم أتمكن من كتابة جواب يجتاز المراجعة، لكن هذه المصادر متعلقة بسؤالك.",
}
SCHOLAR = {
    "en": "For a ruling on your own situation, please ask a qualified scholar.",
    "ur": "اپنے ذاتی معاملے میں شرعی حکم کے لیے کسی مستند عالم سے رجوع کریں۔",
    "hi": "अपने निजी मामले में शरई हुक्म के लिए किसी योग्य आलिम से पूछें।",
    "ar": "للحصول على حكم في حالتك الخاصة، يرجى سؤال عالم مؤهل.",
}


# ---------- What each agent must return ----------


class Plan(BaseModel):
    language: Literal["en", "ur", "hi", "ar"] = Field(description="Language of the question")
    question: str = Field(description="The question in English, complete without the chat history")
    about_islam: bool = Field(description="False if unrelated to Islam, the Quran or hadith")
    overview: bool = Field(
        description="True if the user wants a whole life, story or broad subject, not one point"
    )
    person: str = Field(
        description="English name of the prophet or person the question is about, such as "
        "Moses. Empty if none"
    )
    topics: list[str] = Field(
        description="Short search phrases, always in English: 3, or 6 to 8 for an overview"
    )
    use_quran: bool
    use_hadith: bool
    personal_ruling: bool = Field(
        description="True if the user asks what is allowed or required in their own case"
    )


class Selection(BaseModel):
    relevant: list[int] = Field(description="Numbers of the useful passages, best first")


class Paragraph(BaseModel):
    text: str
    sources: list[int] = Field(description="Numbers of the sources that support this paragraph")


class Answer(BaseModel):
    enough: bool = Field(description="False if the sources do not answer the question")
    paragraphs: list[Paragraph]


class AnswerReview(Review):
    wrong: list[int] = Field(description="Numbers of the paragraphs with an error")


class Translated(BaseModel):
    paragraphs: list[str]


def load_terms():
    """{language: [[start of an English word, the word Muslims use], ...]}"""
    lines = Path(__file__).with_name("chat_terms.tsv").read_text("utf-8").splitlines()
    rows = [line.split("\t") for line in lines[1:]]
    return {"hi": [[r[0], r[1]] for r in rows], "ur": [[r[0], r[2]] for r in rows]}


TERMS = load_terms()


def add_or_reset(old, new):
    """Parallel researchers add to the list. None empties it for the next question."""
    return [] if new is None else (old or []) + new


class State(TypedDict, total=False):
    message: str
    history: list[dict]
    plan: dict
    found: Annotated[list[dict], add_or_reset]
    draft: dict | None
    drafts: int
    problems: list[str]
    result: dict | None


# ---------- Prompts, also used by the online chat (see export_chat.py) ----------

PLAN_PROMPT = """You plan research for a Quran and hadith learning assistant.

Earlier in this chat:
{history}

New question: {message}

Use both the Quran and hadith unless the user clearly wants only one.

Write the question itself in English, and 3 search phrases in English, even when the question is in another language.
- They are matched against English translations, so use words a verse or hadith would contain.
- Make each one different: the subject, a synonym, and a closely related command or act.
- Say what is taught or done, in 3 to 6 words, and never only name the subject. Write "do not take
  the property of orphans" and "feed the orphan", not "orphans".
- Never add words like Quran, hadith, Islam, Islamic or guidance.
Example: a question about neighbours gives "kindness to the neighbour",
"harming his neighbour", "near neighbour and distant neighbour".

If the user asks about a person's life or story, or a whole broad subject, set overview to
true and write 6 to 8 phrases instead, each for a different episode or side of it, from
beginning to end. Never write two phrases for the same episode, and include the less
famous ones. Use the words the verses themselves use. Put the person's name in each. Example: the story of Moses gives "Moses
cast into the river as a baby", "Moses kills a man and flees to Midian", "Moses and the
fire at the mount", "Moses and the magicians of Pharaoh", "Moses and the sea parted",
"Moses and the calf his people worshipped", "Moses and the servant given knowledge".

A question about the user's own situation, such as "is my fast valid?", is a personal ruling."""

OVERVIEW_PROMPT = """
The user wants the whole story. Choose verses or hadiths in which something happens: an event,
a trial, a conversation. Take one passage for each different event, including events that
are not in this list: {episodes}.
Skip passages that only praise, or only mention the name among others."""

SELECT_PROMPT = """{instructions}

Question: {question}

Passages:
{listing}

Choose passages that teach about the subject of the question. Skip those that only happen to
mention its words. Return the numbers of the passages that directly help answer the question, at most {keep}.
Return an empty list if none do."""

WRITE_PROMPT = """You answer a learner's question from the Quran and authentic hadith.

Question: {question}

Sources:
{sources}

Write {length} in English, in simple words.
- Verses marked (nearby) come just before or after a chosen verse. Read them together to see
  who is speaking and what is happening, then cite the exact verses that say it. They may be
  about someone else: use one only if it is clearly about the subject of the question.
- Use only these sources, and give each paragraph the numbers of the sources behind it.
- Every name, number and detail must be in the sources you cite. Never add what you know from
  elsewhere. If a source leaves something open, such as which son or which king, leave it open.
- Do not write surah names, or verse or hadith numbers. The app shows them beside your text.
- Explain in your own words. The app shows the full texts, so do not quote them.
- Say what the sources say. Do not issue rulings, and mention it if they leave something open.
- If the sources do not answer the question, set enough to false and leave paragraphs empty.{fixes}"""

REVIEW_PROMPT = """Check an answer against its sources. Be strict about facts, relaxed about style.

Question: {question}

Sources:
{sources}

Answer:
{paragraphs}

Reject only if a claim is not supported by the sources it cites, a source is
misrepresented (such as naming the wrong speaker), a name or detail was added that the
cited sources do not contain, or the answer does not address the question.
In wrong, give the numbers of the paragraphs that have such an error. Leave it empty if none do."""

TRANSLATE_PROMPT = """Translate this text into simple, natural {language}, for a Muslim who is learning the Quran.
It answers this question: {message}

{paragraphs}

- Return every paragraph, in the same order and without its number. Add nothing and leave nothing out.
- Use the words Muslims use in {language}, such as Allah for God.
- Give prophets the names they have in {language}, such as Yahya for John and Isa for Jesus.
- Translate the meaning, not word by word, and never leave an English word.{terms}"""

RESEARCH = {
    "quran": "You select Quran verses. Prefer verses that are clear without extra context.",
    "hadith": "You select hadiths. Prefer one good narration over several that repeat it.",
}
LENGTHS = {
    "answer": "1 to 4 short paragraphs",
    "overview": "6 to 10 short paragraphs, one for each different episode the sources tell, in order,",
}


# ---------- Direct lookups, no model needed ----------

VERSE_REF = re.compile(r"(?<![\d:])(\d{1,3}):(\d{1,3})(?:\s*-\s*(\d{1,3}))?(?![\d:])")
HADITH_REF = re.compile(r"\b(bukhari|muslim)\b[\s,#:]*(?:hadith|no\.?|number)?\s*(\d{1,4}[a-z]?)\b", re.I)


def named_sources(message):
    """Sources the user asked for by number, such as 2:255 or Bukhari 1."""
    found = []
    with Session() as db:
        for surah, first, last in VERSE_REF.findall(message):
            last = min(int(last or first), int(first) + MAX_VERSES_SHOWN - 1)
            ids = db.scalars(
                select(Verse.id)
                .where(Verse.surah_id == int(surah), Verse.number.between(int(first), last))
                .order_by(Verse.number)
            )
            found += [{"kind": "quran", "id": i} for i in ids]
        for collection, number in HADITH_REF.findall(message):
            number = number.lower()
            hadith = db.scalar(
                select(Hadith.id)
                .where(
                    Hadith.collection == collection.lower(),
                    Hadith.number.in_([number, f"{number}a"]),
                )
                .order_by(Hadith.id)
            )
            if hadith:
                found.append({"kind": "hadith", "id": hadith})
    return found


def only_references(message):
    rest = HADITH_REF.sub(" ", VERSE_REF.sub(" ", message)).lower()
    words = set(re.findall(r"[^\W\d_]+", rest))
    return not words - set("show me open read please the verse verses ayah surah quran hadith and".split())


# ---------- Steps ----------


def plan(state):
    message = state["message"]
    fresh = {"found": None, "draft": None, "drafts": 0, "problems": [], "result": None}
    named = named_sources(message)
    if (VERSE_REF.search(message) or HADITH_REF.search(message)) and only_references(message):
        text = [] if named else ["I could not find that reference. Check the number and try again."]
        return {**fresh, "result": reply("en", text, named)}

    history = "\n".join(
        f"User: {t['question']}\nAssistant: {t['answer']}" for t in state.get("history", [])
    )
    prompt = PLAN_PROMPT.format(history=history or "(nothing)", message=message)
    planned = structured(STRONG_MODEL, Plan).invoke(prompt).model_dump()
    if not planned["about_islam"]:
        text = OFF_TOPIC[planned["language"]]
        return {**fresh, "plan": planned, "result": reply(planned["language"], [text], [])}
    planned["named"] = named
    planned["topics"] = search_phrases(planned["topics"], planned["overview"])
    if not planned["use_quran"] and not planned["use_hadith"]:
        planned["use_quran"] = planned["use_hadith"] = True
    return {**fresh, "plan": planned}


def translated_names(text):
    return re.sub(r"[A-Za-z]+", lambda m: NAMES.get(m[0].lower(), m[0]), text)


def mentions(person):
    """Verses that name a person, one from each group of neighbours, across the Quran."""
    if not (person := translated_names(person).strip()):
        return []
    with Session() as db:
        rows = db.execute(
            select(Verse.id, Translation.text)
            .join(Translation, Translation.verse_id == Verse.id)
            .where(Translation.language == "en", Translation.text.contains(person))
            .order_by(Verse.id)
        ).all()
    named = [(i, text) for i, text in rows if re.search(rf"\b{re.escape(person)}\b", text)]
    gap = 1
    while True:  # widen the groups until the list is short enough
        kept = []
        for i, text in named:
            if not kept or i - kept[-1][0] > gap:
                kept.append((i, text))
        if len(kept) <= MAX_MENTIONS:
            return kept
        gap += 1


def search_phrases(topics, overview=False):
    """The indexes are in English, so a phrase in another script would find nothing useful."""
    phrases = [translated_names(t) for t in topics if t.strip() and t.isascii()]
    return phrases[: OVERVIEW_TOPICS if overview else MAX_TOPICS]


def searched(planned):
    """The question is searched too, because the model's phrases change from one time to the next."""
    question = search_phrases([planned["question"]])
    return planned["topics"] if planned["overview"] and planned["topics"] else question + planned["topics"]


def fan_out(state):
    if state.get("result"):
        return "remember"
    planned = state["plan"]
    sends = []
    if planned["use_quran"]:
        sends.append(Send("quran_researcher", {"plan": planned}))
    if planned["use_hadith"]:
        sends.append(Send("hadith_researcher", {"plan": planned}))
    return sends


def research(kind, planned, instructions):
    """Search every topic, then let the model keep only what helps."""
    overview = planned["overview"]
    limit = (OVERVIEW_CANDIDATES if overview else CANDIDATES)[kind]
    keep = (OVERVIEW_KEEP if overview else KEEP)[kind]
    rankings = [search(kind, topic, limit=limit) for topic in searched(planned)]
    passages = {}
    for rank in range(limit):  # take turns so that every topic is represented
        for ranking in rankings:
            if rank < len(ranking) and len(passages) < limit:
                passages.setdefault(*ranking[rank])
    if overview and kind == "quran":
        for i, text in mentions(planned["person"]):
            if len(text) < SHORT:
                text = " / ".join(source_text({"kind": "quran", "id": n}) for n in around(i))
            passages.setdefault(i, text)
    candidates = [{"kind": kind, "id": i, "text": t[:EXCERPT]} for i, t in passages.items()]
    if not candidates:
        return []
    listing = "\n".join(f"[{n}] {c['text']}" for n, c in enumerate(candidates, 1))
    if overview:
        episodes = "; ".join(planned["topics"])
        instructions += OVERVIEW_PROMPT.format(episodes=episodes)
    prompt = SELECT_PROMPT.format(
        instructions=instructions, question=planned["question"], listing=listing, keep=keep
    )
    try:
        picked = structured(FAST_MODEL, Selection).invoke(prompt).relevant
    except BadRequestError:  # an unreadable reply, even after a retry
        logging.warning("The %s researcher gave no usable reply", kind)
        return []  # the other researcher can still answer
    picked = [n for n in dict.fromkeys(picked) if 1 <= n <= len(candidates)][:keep]
    if kind == "quran":
        return [{**c, "text": source_text(c)[:EXCERPT]} for c in (candidates[n - 1] for n in picked)]
    return [candidates[n - 1] for n in picked]


def quran_researcher(state):
    instructions = RESEARCH["quran"]
    return {"found": research("quran", state["plan"], instructions)}


def hadith_researcher(state):
    instructions = RESEARCH["hadith"]
    return {"found": research("hadith", state["plan"], instructions)}


def numbered(state):
    """All sources for this answer in a fixed order: named, then Quran, then hadith."""
    named = [
        {**s, "text": source_text(s)[:EXCERPT]} for s in state["plan"]["named"]
    ]
    found = sorted(state["found"], key=lambda s: s["kind"] != "quran")
    unique = {(s["kind"], s["id"]): s for s in reversed(named + found)}  # first one wins
    ordered = []
    for source in dict.fromkeys((s["kind"], s["id"]) for s in named + found):
        short = source[0] == "quran" and len(unique[source]["text"]) < SHORT
        nearby = around(source[1]) if short else []
        for i in nearby or [source[1]]:
            key = (source[0], i)
            if key in ordered or (key != source and key in unique):
                continue
            ordered.append(key)
            if key not in unique:
                text = source_text({"kind": "quran", "id": i})[:EXCERPT]
                unique[key] = {"kind": "quran", "id": i, "text": text, "nearby": True}
    return dict(enumerate((unique[key] for key in ordered), 1))


def around(verse_id):
    """Ids of a verse and its neighbours in the same surah."""
    with Session() as db:
        surah = db.get(Verse, verse_id).surah_id
        return list(
            db.scalars(
                select(Verse.id)
                .where(
                    Verse.surah_id == surah,
                    Verse.id.between(verse_id - NEARBY, verse_id + NEARBY),
                )
                .order_by(Verse.id)
            )
        )


def list_sources(sources):
    return "\n".join(
        f"[{n}] {full_label(s)}{' (nearby)' if s.get('nearby') else ''}: {s['text']}"
        for n, s in sources.items()
    )


def write(state):
    planned, sources = state["plan"], numbered(state)
    if not sources:
        return {"result": not_found(planned)}
    fixes = ""
    if state["problems"]:
        fixes = "\nYour last draft had these problems. Fix them:\n- " + "\n- ".join(state["problems"])
    length = LENGTHS["answer"]
    if planned["overview"]:
        length = LENGTHS["overview"]
    prompt = WRITE_PROMPT.format(
        question=planned["question"], sources=list_sources(sources), length=length,
        fixes=fixes,
    )
    draft = structured(STRONG_MODEL, Answer, max_tokens=3000).invoke(prompt).model_dump()
    if not draft["enough"] or not draft["paragraphs"]:
        return {"result": not_found(planned)}
    return {"draft": draft, "drafts": state["drafts"] + 1}


def find_errors(draft, sources):
    errors = []
    for i, paragraph in enumerate(draft["paragraphs"], 1):
        text, cited = paragraph["text"], paragraph["sources"]
        if not cited:
            errors.append(f"Paragraph {i} has no source")
        if unknown := [n for n in cited if n not in sources]:
            errors.append(f"Paragraph {i} cites sources that do not exist: {unknown}")
        texts = [source_text(sources[n]) for n in cited if n in sources]
        if invented_quotes(text, texts):
            errors.append(f"Paragraph {i} has a quotation that is not in its sources. Paraphrase it")
        labels = " ".join(label(sources[n]) for n in cited if n in sources)
        if any(f"{s}:{v}" not in labels for s, v, _ in VERSE_REF.findall(text)):
            errors.append(f"Paragraph {i} mentions a verse number that is not one of its sources")
    if vowelled_arabic(" ".join(p["text"] for p in draft["paragraphs"])):
        errors.append("Do not write vowelled Arabic text")
    return errors


def verify(state):
    draft, planned, sources = state["draft"], state["plan"], numbered(state)
    language, final = planned["language"], state["drafts"] >= MAX_DRAFTS
    if problems := find_errors(draft, sources):
        if final:
            return {"result": sources_only(language, sources)}
        return {"problems": problems}
    paragraphs = "\n".join(
        f"{i}. {p['text']} (sources {p['sources']})" for i, p in enumerate(draft["paragraphs"], 1)
    )
    cited = {n for p in draft["paragraphs"] for n in p["sources"]}
    in_context = {n: s for n, s in sources.items() if cited & {n - 1, n, n + 1}}
    prompt = REVIEW_PROMPT.format(
        question=planned["question"], sources=list_sources(in_context), paragraphs=paragraphs
    )
    review = structured(STRONG_MODEL, AnswerReview).invoke(prompt)
    doubts = [] if review.approved else review.problems or ["The reviewer rejected the draft"]
    good = [p for i, p in enumerate(draft["paragraphs"], 1) if i not in review.wrong]
    if doubts and len(good) < len(draft["paragraphs"]):  # the reviewer said where the errors are
        if len(good) >= ENOUGH_PARAGRAPHS or (final and good):
            draft, doubts = {**draft, "paragraphs": good}, []
        elif final:
            return {"result": sources_only(language, sources)}
    if doubts and not final:
        return {"problems": doubts}
    return {"problems": [], "result": translated(finished(planned, draft, sources, doubts), planned, state["message"])}


def sources_only(language, sources):
    return reply(language, [SOURCES_ONLY[language]], [s for s in sources.values() if not s.get("nearby")])


def translated(result, planned, message):
    """Answers are written and checked in English, where the models make the fewest mistakes."""
    language = planned["language"]
    if language == "en":
        return result
    texts = [p["text"] for p in result["paragraphs"]]
    english = " ".join(texts)
    terms = [
        f"{start} = {word}" for start, word in TERMS.get(language, [])
        if re.search(rf"\b{start}", english, 0 if start[0].isupper() else re.I)
    ]
    prompt = TRANSLATE_PROMPT.format(
        language=LANGUAGES[language], message=message,
        paragraphs="\n".join(f"{i}. {t}" for i, t in enumerate(texts, 1)),
        terms="\n- Use these words where they fit: " + "; ".join(terms) + "." if terms else "",
    )
    try:
        new = structured(STRONG_MODEL, Translated, max_tokens=3000).invoke(prompt).paragraphs
    except BadRequestError:
        new = []
    if len(new) != len(texts) or not all(t.strip() for t in new) or vowelled_arabic(" ".join(new)):
        logging.warning("The translation into %s could not be used", LANGUAGES[language])
        return {**result, "language": "en", "advice": advice({**planned, "language": "en"})}
    return {**result, "paragraphs": [{**p, "text": t} for p, t in zip(result["paragraphs"], new)]}


def finished(planned, draft, sources, doubts):
    """Keep only cited sources and number them in the order they appear."""
    order = list(dict.fromkeys(n for p in draft["paragraphs"] for n in p["sources"]))
    language = planned["language"]
    result = reply(language, [], [sources[n] for n in order])
    result["paragraphs"] = [
        {"text": p["text"], "sources": [order.index(n) + 1 for n in dict.fromkeys(p["sources"])]}
        for p in draft["paragraphs"]
    ]
    result["written_by_ai"] = True
    result["doubts"] = doubts
    result["advice"] = advice(planned)
    return result


def not_found(planned):
    language = planned["language"]
    return {**reply(language, [NOT_FOUND[language]], []), "advice": advice(planned)}


def advice(planned):
    return SCHOLAR[planned["language"]] if planned["personal_ruling"] else None


def reply(language, texts, sources):
    return {
        "language": language,
        "paragraphs": [{"text": t, "sources": []} for t in texts],
        "sources": [{"kind": s["kind"], "id": s["id"]} for s in sources],
        "written_by_ai": False,
        "doubts": [],
        "advice": None,
    }


def remember(state):
    result = state["result"]
    answer = " ".join(p["text"] for p in result["paragraphs"]) or "(showed the requested text)"
    turn = {"question": state["message"], "answer": answer[:400]}
    return {"history": (state.get("history", []) + [turn])[-REMEMBERED_TURNS:]}


# ---------- Reading sources from the database ----------


def label(source):
    with Session() as db:
        if source["kind"] == "quran":
            verse = db.get(Verse, source["id"])
            return f"Quran {verse.surah_id}:{verse.number}"
        hadith = db.get(Hadith, source["id"])
        return f"{COLLECTIONS[hadith.collection]} {hadith.number}"


def full_label(source):
    """With the name of the surah, so that a model does not guess it."""
    if source["kind"] != "quran":
        return label(source)
    with Session() as db:
        return f"{label(source)}, {db.get(Surah, db.get(Verse, source['id']).surah_id).name}"


def source_text(source):
    with Session() as db:
        if source["kind"] == "quran":
            return db.get(Translation, (source["id"], "en")).text
        return db.get(Hadith, source["id"]).english


def full_source(source, language):
    """Everything the app shows for one source."""
    with Session() as db:
        if source["kind"] == "quran":
            verse = db.get(Verse, source["id"])
            translation = db.get(Translation, (verse.id, language)) or db.get(
                Translation, (verse.id, "en")
            )
            words = db.scalars(
                select(Word.tajweed).where(Word.verse_id == verse.id).order_by(Word.position)
            )
            return {
                "kind": "quran",
                "label": f"{db.get(Surah, verse.surah_id).name} {verse.surah_id}:{verse.number}",
                "surah": verse.surah_id,
                "verse": verse.number,
                "words": [with_families(w) for w in words],
                "text": translation.text,
                "text_language": translation.language,
                "credit": translation.source,
            }
        hadith = db.get(Hadith, source["id"])
        urdu = language == "ur" and hadith.urdu
        return {
            "kind": "hadith",
            "label": f"{COLLECTIONS[hadith.collection]} {hadith.number}",
            "book": hadith.book,
            "arabic": hadith.arabic,
            "text": hadith.urdu if urdu else hadith.english,
            "text_language": "ur" if urdu else "en",
            "url": None
            if hadith.number.startswith("Introduction")
            else f"https://sunnah.com/{hadith.collection}:{hadith.number.split('.')[0]}",
        }


# ---------- Graph ----------


def after_write(state):
    return "remember" if state.get("result") else "verify"


def after_verify(state):
    return "remember" if state.get("result") else "write"


def build_graph(checkpointer=None):
    graph = StateGraph(State)
    for node in (plan, quran_researcher, hadith_researcher, write, verify, remember):
        graph.add_node(node.__name__, node)
    graph.add_edge(START, "plan")
    graph.add_conditional_edges(
        "plan", fan_out, ["quran_researcher", "hadith_researcher", "remember"]
    )
    graph.add_edge("quran_researcher", "write")
    graph.add_edge("hadith_researcher", "write")
    graph.add_conditional_edges("write", after_write, ["verify", "remember"])
    graph.add_conditional_edges("verify", after_verify, ["write", "remember"])
    graph.add_edge("remember", END)
    return graph.compile(checkpointer=checkpointer)


def open_graph(path=DATA_DIR / "chats.db"):
    """Conversations are saved, so follow-up questions work after a restart."""
    return build_graph(SqliteSaver(sqlite3.connect(path, check_same_thread=False)))


GRAPH = open_graph()


def ask(message, thread):
    """Yield {'step': name} while working, then {'result': answer}."""
    config = {"configurable": {"thread_id": thread}}
    for update in GRAPH.stream({"message": message}, config, stream_mode="updates"):
        for node, change in update.items():
            if result := (change or {}).get("result"):
                sources = [full_source(s, result["language"]) for s in result["sources"]]
                yield {"result": {**result, "sources": sources}}
            elif node == "plan":
                planned = change["plan"]
                wanted = [k for k in ("quran", "hadith") if planned[f"use_{k}"]]
                yield {"step": "plan", "topics": planned["topics"], "searching": wanted}
            elif node != "remember":
                yield {"step": "retry" if node == "verify" else node}
