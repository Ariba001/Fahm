"""Search over the Quran and hadith with LlamaIndex.

Two indexes, each combining meaning (Chroma vectors) with keywords (BM25).
They only find ids. The text shown to learners always comes from the database.
Rebuild with: uv run python -m quran_tutor.search
"""

import hashlib
import re
from functools import lru_cache
from threading import Lock

import chromadb
from chromadb.config import Settings as ChromaSettings
from llama_index.core import StorageContext, VectorStoreIndex
from llama_index.core.llms import MockLLM
from llama_index.core.node_parser import SentenceSplitter
from llama_index.core.retrievers import QueryFusionRetriever
from llama_index.core.schema import TextNode
from llama_index.embeddings.fastembed import FastEmbedEmbedding
from llama_index.retrievers.bm25 import BM25Retriever
from llama_index.vector_stores.chroma import ChromaVectorStore
from sqlalchemy import select

from .db import DATA_DIR, Hadith, Session, Translation, Verse
from .tafsir import split_sentences

MODEL = "BAAI/bge-small-en-v1.5"  # chosen with evals/search.py
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
INDEX_DIR = DATA_DIR / "index"
opening = Lock()
CANDIDATES = 30  # taken from each method before the rankings are merged
MIN_WORDS = 9  # shorter entries only say things like "as above"

splitter = SentenceSplitter(
    chunk_size=220, chunk_overlap=30, tokenizer=str.split, chunking_tokenizer_fn=split_sentences
)


class Embedder(FastEmbedEmbedding):
    """Adds the instruction this model expects in front of a query."""

    def _get_query_embedding(self, query):
        return super()._get_query_embedding(QUERY_PREFIX + query)


@lru_cache(maxsize=1)
def embedder():
    return Embedder(model_name=MODEL, cache_dir=str(DATA_DIR / "models"))


@lru_cache(maxsize=1)
def chroma():
    INDEX_DIR.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(
        str(INDEX_DIR / "chroma"), ChromaSettings(anonymized_telemetry=False)
    )


def quran_nodes():
    with Session() as db:
        rows = db.execute(
            select(Verse.id, Translation.text)
            .join(Translation, Translation.verse_id == Verse.id)
            .where(Translation.language == "en")
            .order_by(Verse.id)
        ).all()
    return [
        TextNode(id_=f"q{i}", text=re.sub(r"[\[\]]", "", text), metadata={"ref": i})
        for i, text in rows
    ]


def hadith_nodes():
    """Long hadiths are split for search only. They are always shown whole."""
    nodes = []
    with Session() as db:
        for i, text in db.execute(select(Hadith.id, Hadith.english).order_by(Hadith.id)):
            if len(text.split()) >= MIN_WORDS:
                for part, chunk in enumerate(splitter.split_text(text)):
                    nodes.append(TextNode(id_=f"h{i}-{part}", text=chunk, metadata={"ref": i}))
    return nodes


SOURCES = {"quran": quran_nodes, "hadith": hadith_nodes}


def prepared(name):
    nodes = SOURCES[name]()
    for node in nodes:  # the id is for us, not for matching
        node.excluded_embed_metadata_keys = node.excluded_llm_metadata_keys = ["ref"]
    return nodes


def build():
    for name in SOURCES:
        nodes = prepared(name)
        content = "\n".join([MODEL, *(f"{n.id_} {n.text}" for n in nodes)])
        version = hashlib.sha256(content.encode()).hexdigest()
        stamp = INDEX_DIR / f"{name}.version"
        if stamp.exists() and stamp.read_text() == version:
            print(f"Search index for {name} is up to date")
            continue
        stamp.unlink(missing_ok=True)
        if name in [c.name for c in chroma().list_collections()]:
            chroma().delete_collection(name)
        print(f"Indexing {len(nodes)} {name} passages...", flush=True)
        # Similar lengths together means less padding, which is much faster.
        nodes.sort(key=lambda n: len(n.text))
        texts = [n.text for n in nodes]
        model = embedder()._model
        for node, vector in zip(nodes, model.embed(texts, batch_size=64)):
            node.embedding = vector.tolist()
        store = ChromaVectorStore(chroma_collection=chroma().create_collection(name))
        VectorStoreIndex(
            nodes,
            storage_context=StorageContext.from_defaults(vector_store=store),
            embed_model=embedder(),
        )
        BM25Retriever.from_defaults(nodes=nodes, similarity_top_k=CANDIDATES).persist(
            str(INDEX_DIR / f"{name}-bm25")
        )
        stamp.write_text(version)


@lru_cache(maxsize=2)
def retriever(name):
    if not (INDEX_DIR / f"{name}.version").exists():
        raise RuntimeError("Search index not found. Build it with: uv run quran-tutor-load")
    store = ChromaVectorStore(chroma_collection=chroma().get_collection(name))
    vectors = VectorStoreIndex.from_vector_store(store, embed_model=embedder())
    keywords = BM25Retriever.from_persist_dir(str(INDEX_DIR / f"{name}-bm25"))
    return QueryFusionRetriever(
        [vectors.as_retriever(similarity_top_k=CANDIDATES), keywords],
        mode="reciprocal_rerank",
        similarity_top_k=CANDIDATES,
        num_queries=1,  # our planner already writes the queries
        use_async=False,
        llm=MockLLM(),
    )


def search(name, query, limit=8):
    """Ids of the best matches as [(id, matching text)], each id once."""
    found = {}
    with opening:  # both researchers start at once, but the database must open only once
        retriever(name)
    for hit in retriever(name).retrieve(query):
        found.setdefault(hit.node.metadata["ref"], hit.node.get_content())
    return list(found.items())[:limit]


if __name__ == "__main__":
    build()
