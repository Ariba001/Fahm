"""How often search finds the right source. Run with: uv run python evals/search.py

Each topic lists sources that clearly match it. The lists are not complete, so
recall is a lower bound. Use the scores to compare changes, not as an absolute grade.
"""

import json
from pathlib import Path

from sqlalchemy import select

from quran_tutor.db import Hadith, Session, Verse
from quran_tutor.search import CANDIDATES, retriever, search


def references(kind):
    with Session() as db:
        if kind == "quran":
            rows = db.execute(select(Verse.id, Verse.surah_id, Verse.number))
            return {i: f"{s}:{v}" for i, s, v in rows}
        rows = db.execute(select(Hadith.id, Hadith.collection, Hadith.number))
        return {i: f"{c} {n}" for i, c, n in rows}


def ids(nodes):
    return list(dict.fromkeys(n.node.metadata["ref"] for n in nodes))


def main():
    for kind in ("quran", "hadith"):
        topics = json.loads((Path(__file__).parent / f"{kind}_topics.json").read_text())
        names = references(kind)
        assert not (bad := {r for refs in topics.values() for r in refs} - set(names.values())), bad
        vectors, keywords = retriever(kind)._retrievers
        methods = {
            "meaning only": lambda q: ids(vectors.retrieve(q)),
            "keywords only": lambda q: ids(keywords.retrieve(q)),
            "combined": lambda q: [i for i, _ in search(kind, q, CANDIDATES)],
        }
        print(f"\n{kind}: {len(topics)} topics")
        for method, find in methods.items():
            hits = rank = 0
            missed = []
            for topic, expected in topics.items():
                found = [names[i] for i in find(topic)]
                places = [k for k, name in enumerate(found) if name in expected]
                hits += bool(places) and places[0] < 5
                rank += 1 / (places[0] + 1) if places else 0
                if not places or places[0] >= 5:
                    missed.append(topic)
            n = len(topics)
            print(f"  {method:14} right source in top 5: {hits}/{n}   MRR {rank / n:.2f}   missed: {missed}")


if __name__ == "__main__":
    main()
