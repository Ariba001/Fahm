from concurrent.futures import ThreadPoolExecutor

import pytest

from quran_tutor.search import INDEX_DIR

if not (INDEX_DIR / "hadith.version").exists():
    pytest.skip("search index not built", allow_module_level=True)

from quran_tutor.chat_agent import label
from quran_tutor.search import search


def test_two_researchers_can_start_together():
    """First use opens the database, and both agents do that at the same moment."""
    with ThreadPoolExecutor(2) as pool:
        quran = pool.submit(search, "quran", "patience and steadfastness")
        hadith = pool.submit(search, "hadith", "deeds are judged by intentions")
        assert len(quran.result()) == len(hadith.result()) == 8


def test_finds_known_sources():
    first = lambda kind, topic: [label({"kind": kind, "id": i}) for i, _ in search(kind, topic, 5)]
    assert "Quran 2:256" in first("quran", "no compulsion in religion")
    assert "Sahih al-Bukhari 39" in first("hadith", "religion is easy")
