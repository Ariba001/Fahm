"""Chat models. Two are used so that each has its own Groq rate limit."""

import os
from pathlib import Path

from dotenv import load_dotenv
from langchain_groq import ChatGroq

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

FAST_MODEL = os.getenv("FAST_MODEL", "openai/gpt-oss-20b")  # reading and research
STRONG_MODEL = os.getenv("STRONG_MODEL", "openai/gpt-oss-120b")  # writing and reviewing


class MissingKey(RuntimeError):
    pass


def chat(model, max_tokens=1200):
    if not os.getenv("GROQ_API_KEY"):
        raise MissingKey("Add GROQ_API_KEY to the .env file, then restart the server.")
    return ChatGroq(
        model=model,
        temperature=0,
        max_tokens=max_tokens,
        reasoning_effort="low",
        max_retries=5,  # waits for as long as Groq asks when rate limited
    )


def structured(model, schema, max_tokens=1200):
    return chat(model, max_tokens).with_structured_output(schema, method="json_schema", strict=True)
