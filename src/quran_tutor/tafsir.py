"""Retrieval over the tafsir (commentary) with LlamaIndex."""

import re
from functools import lru_cache

from llama_index.core import Document
from llama_index.core.node_parser import SentenceSplitter
from llama_index.retrievers.bm25 import BM25Retriever
from sqlalchemy import select

from .db import Session, Tafsir


def split_sentences(text):
    return re.split(r"(?<=[.!?]) (?=[A-Z(\"“])", text)


# Sizes are in words. Plain functions replace NLTK, which needs extra downloads.
splitter = SentenceSplitter(
    chunk_size=130,
    chunk_overlap=15,
    tokenizer=str.split,
    chunking_tokenizer_fn=split_sentences,
)


def passage(surah, verse):
    with Session() as db:
        text = db.scalar(
            select(Tafsir.text).where(
                Tafsir.surah_id == surah,
                Tafsir.first_verse <= verse,
                Tafsir.last_verse >= verse,
            )
        )
    return text or ""


@lru_cache(maxsize=256)
def _nodes(surah, verse):
    text = passage(surah, verse)
    return splitter.get_nodes_from_documents([Document(text=text)]) if text else []


def search(surah, verse, query, limit=2):
    """The parts of the commentary on this verse that best match the query."""
    nodes = _nodes(surah, verse)
    if len(nodes) > limit:
        retriever = BM25Retriever.from_defaults(nodes=nodes, similarity_top_k=limit)
        nodes = [hit.node for hit in retriever.retrieve(query)]
    return [node.get_content() for node in nodes]


def contains_quote(surah, verse, quote):
    """True if the quote appears word for word in the commentary on this verse."""
    quote = " ".join(quote.split()).strip(" .\"“”")
    return len(quote.split()) >= 4 and quote.lower() in passage(surah, verse).lower()
