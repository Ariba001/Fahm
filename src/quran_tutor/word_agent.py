"""Word Meaning agents: explain what one word means here and across the Quran.

    collect ─┬─> read_context (one per batch, in parallel) ─┬─> write ─> check ─┬─> done
             └─> research_tafsir (agent with a search tool) ┘     ^──── retry ──┘

The agents never write Quran text. They refer to usages by number, and code
turns those numbers back into verses from the database.
"""

import operator
import re
from typing import Annotated, TypedDict

from langchain.agents import create_agent
from langchain.agents.middleware import ToolCallLimitMiddleware
from langchain.agents.structured_output import ToolStrategy
from langchain_core.tools import tool
from langgraph.graph import END, START, StateGraph
from langgraph.types import Send
from pydantic import BaseModel, Field

from . import tafsir
from .db import Explanation, Session
from .llm import FAST_MODEL, STRONG_MODEL, chat, structured
from .words import load_usages

VERSION = f"1:{FAST_MODEL}:{STRONG_MODEL}"  # change the number when prompts change
LANGUAGES = {"en": "English", "ur": "Urdu", "hi": "Hindi"}
MAX_USAGES = 12
BATCH = 6
MAX_ATTEMPTS = 3


# ---------- What each agent must return ----------


class Reading(BaseModel):
    usage: int = Field(description="Usage number")
    sense: str = Field(description="What the word means in this verse, in 2 to 6 words")
    clue: str = Field(description="The part of the verse that shows it, in a few words")


class Readings(BaseModel):
    readings: list[Reading]


class TafsirFinding(BaseModel):
    """What the commentary says about the word in its verse."""

    found: bool = Field(description="False if the commentary does not discuss the word")
    says: str = Field(description="One sentence summary, or empty")
    quote: str = Field(description="A short exact quote from the search results, or empty")


class Sense(BaseModel):
    meaning: str = Field(description="Short name of this meaning")
    explanation: str = Field(description="One or two simple sentences")
    usages: list[int] = Field(description="Numbers of the usages with this meaning")


class Study(BaseModel):
    here: str = Field(description="Two or three simple sentences: the meaning in usage 1 and why")
    link: str = Field(description="One sentence: the idea that connects all the meanings")
    senses: list[Sense]


class Review(BaseModel):
    approved: bool
    problems: list[str] = Field(description="Specific errors to fix. Empty if approved")


class State(TypedDict, total=False):
    word_id: int
    language: str
    word: dict
    usages: list[dict]
    readings: Annotated[list[dict], operator.add]
    finding: dict
    draft: dict
    problems: list[str]
    attempts: int
    result: dict


# ---------- Steps ----------


def collect(state):
    word, usages = load_usages(state["word_id"], MAX_USAGES)
    return {"word": word, "usages": usages, "attempts": 0, "problems": []}


def fan_out(state):
    usages = state["usages"]
    batches = [usages[i : i + BATCH] for i in range(0, len(usages), BATCH)]
    sends = [Send("read_context", {"word": state["word"], "usages": b}) for b in batches]
    return [*sends, Send("research_tafsir", state)]


def show_usages(usages):
    return "\n".join(
        f"{u['number']}. [{u['surah']}:{u['verse']}] word-by-word: \"{u['gloss']}\". "
        f"Verse: {u['translation']}"
        for u in usages
    )


def show_word(word):
    return f"{word['text']} (dictionary form {word['lemma'] or '-'}, root {word['root'] or '-'})"


def read_context(state):
    prompt = f"""You study Quranic Arabic. For each numbered verse, say what this word means there.
Word: {show_word(state["word"])}

{show_usages(state["usages"])}

Judge each verse by its own context. The word-by-word gloss may be too literal.
Return one reading for every number."""
    result = structured(FAST_MODEL, Readings).invoke(prompt)
    return {"readings": [r.model_dump() for r in result.readings]}


def research_tafsir(state):
    here = state["usages"][0]

    @tool
    def search_tafsir(query: str) -> str:
        """Search the commentary on this verse. Use English keywords."""
        hits = tafsir.search(here["surah"], here["verse"], query)
        return "\n---\n".join(hits) or "No commentary on this verse."

    agent = create_agent(
        chat(FAST_MODEL),
        tools=[search_tafsir],
        system_prompt=(
            "You find what a classical commentary says about one word in one Quran verse. "
            "Search with the word's English meaning and close synonyms, at most twice. "
            "Then report. Quote the results exactly. If they do not discuss the word, "
            "set found to false. Never use outside knowledge."
        ),
        middleware=[ToolCallLimitMiddleware(tool_name="search_tafsir", run_limit=2)],
        response_format=ToolStrategy(TafsirFinding),
    )
    question = (
        f"Verse {here['surah']}:{here['verse']}: {here['translation']}\n"
        f"Word: {show_word(state['word'])}, glossed \"{here['gloss']}\""
    )
    answer = agent.invoke({"messages": [("user", question)]}, {"recursion_limit": 15})
    finding = answer["structured_response"].model_dump()
    # An inexact quote is not evidence, so the whole finding is dropped with it.
    if not finding["found"] or not tafsir.contains_quote(
        here["surah"], here["verse"], finding["quote"]
    ):
        finding = {"found": False, "says": "", "quote": ""}
    return {"finding": finding}


def write(state):
    readings = "\n".join(
        f"{r['usage']}. {r['sense']} (clue: {r['clue']})"
        for r in sorted(state["readings"], key=lambda r: r["usage"])
    )
    finding = state["finding"]
    commentary = (
        f"Commentary on usage 1: {finding['says']} Quote: \"{finding['quote']}\""
        if finding["found"]
        else "The commentary does not discuss this word."
    )
    fixes = ""
    if state["problems"]:
        fixes = "\nYour last draft had these problems. Fix them:\n- " + "\n- ".join(
            state["problems"]
        )
    prompt = f"""You explain Quranic words to a beginner.
Word: {show_word(state["word"])}

Verses:
{show_usages(state["usages"])}

Notes from a context reader:
{readings}

{commentary}

Write a study of the word in {LANGUAGES[state["language"]]}.
- Group the usages by meaning. Put every number from 1 to {len(state["usages"])} in exactly one group.
- Merge groups that mean the same thing, such as singular and plural. Use one group if there is one meaning.
- Usage 1 is the verse the learner is reading.
- Use only the evidence above. Do not quote Arabic verses and give no religious rulings.{fixes}"""
    model = structured(STRONG_MODEL, Study, max_tokens=2500)  # Hindi and Urdu use more tokens
    draft = model.invoke(prompt)
    return {"draft": draft.model_dump(), "attempts": state["attempts"] + 1}


def find_errors(draft, usages, word):
    """Checks that need no judgement, so code does them."""
    errors = []
    expected = {u["number"] for u in usages}
    placed = [n for sense in draft["senses"] for n in sense["usages"]]
    if unknown := sorted(set(placed) - expected):
        errors.append(f"These usage numbers do not exist: {unknown}")
    if missing := sorted(expected - set(placed)):
        errors.append(f"These usages are in no group: {missing}")
    if repeated := sorted({n for n in placed if placed.count(n) > 1}):
        errors.append(f"These usages are in more than one group: {repeated}")
    if any(not sense["usages"] for sense in draft["senses"]):
        errors.append("A group has no usages")
    prose = " ".join(
        [draft["here"], draft["link"]]
        + [f"{s['meaning']} {s['explanation']}" for s in draft["senses"]]
    )
    # Fully vowelled Arabic means the model is writing Quran text from memory.
    vowelled = re.findall(r"[\u0621-\u0652\u0670\u0671]*[\u064b-\u0650\u0652][\u0621-\u0652]*", prose)
    if len(set(vowelled) - {word["text"], word["lemma"]}) > 1:
        errors.append("Do not write vowelled Arabic text")
    return errors


def check(state):
    draft, usages = state["draft"], state["usages"]
    problems = find_errors(draft, usages, state["word"])
    final_try = state["attempts"] >= MAX_ATTEMPTS
    if problems:
        if final_try:
            raise ValueError("The explanation failed its checks three times: " + "; ".join(problems))
        return {"problems": problems}

    groups = "\n".join(
        f"- {s['meaning']}: {s['explanation']} Usages {s['usages']}" for s in draft["senses"]
    )
    prompt = f"""Review a study of a Quranic word. Be strict about facts, relaxed about style.
Word: {show_word(state["word"])}

Verses:
{show_usages(usages)}

Study:
Meaning in usage 1: {draft["here"]}
Connection: {draft["link"]}
{groups}

Reject only if a usage is in the wrong group, two groups mean the same thing,
or a statement contradicts or goes beyond the verses."""
    review = structured(STRONG_MODEL, Review).invoke(prompt)
    if not review.approved and not final_try:
        return {"problems": review.problems or ["The reviewer rejected the draft"]}
    return {"problems": [], "result": present(state, review)}


def present(state, review):
    """Swap usage numbers for real references."""
    by_number = {u["number"]: u for u in state["usages"]}
    keys = ("word_id", "surah", "verse")
    here = state["usages"][0]
    return {
        "here": state["draft"]["here"],
        "link": state["draft"]["link"],
        "senses": [
            {
                "meaning": s["meaning"],
                "explanation": s["explanation"],
                "here": here["number"] in s["usages"],
                "usages": [{k: by_number[n][k] for k in keys} for n in sorted(s["usages"])],
            }
            for s in state["draft"]["senses"]
        ],
        "tafsir": {**state["finding"], "source": "Ibn Kathir (Abridged)"}
        if state["finding"]["found"]
        else None,
        "studied": len(state["usages"]),
        "total": state["word"]["total"],
        "approved": review.approved,
        "doubts": [] if review.approved else review.problems,
    }


def next_step(state):
    return END if state.get("result") else "write"


def build_graph():
    graph = StateGraph(State)
    graph.add_node("collect", collect)
    graph.add_node("read_context", read_context)
    graph.add_node("research_tafsir", research_tafsir)
    graph.add_node("write", write)
    graph.add_node("check", check)
    graph.add_edge(START, "collect")
    graph.add_conditional_edges("collect", fan_out, ["read_context", "research_tafsir"])
    graph.add_edge(["read_context", "research_tafsir"], "write")
    graph.add_edge("write", "check")
    graph.add_conditional_edges("check", next_step, ["write", END])
    return graph.compile()


GRAPH = build_graph()


# ---------- Running ----------


def saved(word_id, language):
    with Session() as db:
        row = db.get(Explanation, (word_id, language, VERSION))
        return row and row.result


def explain(word_id, language):
    """Yield {'step': name} while working, then {'result': study}."""
    if result := saved(word_id, language):
        yield {"result": result}
        return
    yield {"step": "collect"}
    for update in GRAPH.stream({"word_id": word_id, "language": language}, stream_mode="updates"):
        for node, change in update.items():
            if result := (change or {}).get("result"):
                if result["approved"]:
                    with Session.begin() as db:
                        db.merge(
                            Explanation(
                                word_id=word_id, language=language, version=VERSION, result=result
                            )
                        )
                yield {"result": result}
            else:
                retry = node == "check"
                yield {"step": "retry" if retry else node}
