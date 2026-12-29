"""Checks on docs/, the version for GitHub Pages. Rebuild it with python -m quran_tutor.export_site"""

import json
import random
import shutil
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fsrs import Card, Rating
from sqlalchemy import select

from quran_tutor.db import DATA_DIR, DB_PATH, Session, Translation, Verse, Word

if not DB_PATH.exists():
    pytest.skip("database not built", allow_module_level=True)

from quran_tutor import export_site, lessons, meanings
from quran_tutor.symbols import explain_rules, read_word
from quran_tutor.tutor import SCHEDULER

DOCS = export_site.OUT


def load(name):
    return json.loads((DOCS / "data" / f"{name}.json").read_text("utf-8"))


def test_the_site_is_up_to_date():
    for source in (Path(export_site.HERE) / "site").iterdir():
        if source.name != "about.html":  # it gets the navigation of the app
            assert (DOCS / source.name).read_bytes() == source.read_bytes()
    assert (DOCS / "about.html").read_text("utf-8") == export_site.about()
    assert (DOCS / "index.html").read_text("utf-8") == export_site.page()
    for name in export_site.FILES:
        assert (DOCS / name).read_bytes() == (export_site.HERE / "web" / name).read_bytes()
    assert load("course") == json.loads(json.dumps(export_site.course()))
    assert load("duas") == json.loads(json.dumps(export_site.duas()))


def test_only_texts_that_may_be_published_are_there():
    """Quran.com does not allow its translations, meanings or colours in a public repository."""
    ours = {(ref, language): text for ref, language, text, _ in meanings.load()}
    count = 0
    for surah in range(1, 115):
        for v, verse in enumerate(load(f"quran/{surah}"), 1):
            for p, word in enumerate(verse, 1):
                count += 1
                assert set(word) <= {"text", "grammar", "root", "lemma", "entry", "group", "fixes"}
                for language, text in word.get("fixes", {}).items():
                    assert ours[(surah, v, p), language] == text
    assert count == 77_429
    everything = "".join(f.read_text("utf-8") for f in DOCS.rglob("*") if f.suffix in (".json", ".js", ".html"))
    with Session() as db:
        for text in db.scalars(select(Translation.text).where(Translation.verse_id.in_(range(1, 6237, 50)))):
            assert len(text) < 25 or text not in everything
    assert "gsk_" not in everything and "<rule" not in json.dumps(load("info"))


def coloured_source():
    found = {}
    for path in (DATA_DIR / "raw").glob("en_*.json"):
        for verse in json.loads(path.read_text("utf-8"))["verses"]:
            words = [w for w in verse["words"] if w["char_type_name"] == "word"]
            for position, word in enumerate(words, 1):
                found[verse["verse_key"], position] = word["text_uthmani_tajweed"]
    return found


@pytest.mark.skipif(not shutil.which("node"), reason="Node.js is not installed")
def test_the_browser_gives_the_same_answers(tmp_path):
    markup = coloured_source()
    with Session() as db:
        rows = db.execute(select(Word, Verse.surah_id, Verse.number).join(Verse, Verse.id == Word.verse_id)).all()
    words = [
        {
            "text": w.text, "markup": markup[f"{s}:{v}", w.position], "coloured": w.tajweed,
            "letters": read_word(w.text), "rules": explain_rules(w.tajweed),
        }
        for w, s, v in rows
    ]
    reviews = []
    for _ in range(200):
        card, now, history = Card(), datetime(2026, 1, 1, tzinfo=UTC), []
        for _ in range(12):
            right = random.random() < 0.8
            card, _ = SCHEDULER.review_card(card, Rating.Good if right else Rating.Again, now)
            history.append([now.timestamp() * 1000, right, card.due.timestamp() * 1000])
            now += timedelta(hours=random.choice([1, 20, 24, 30, 70, 200, 900]))
        reviews.append(history)
    (tmp_path / "expected.json").write_text(json.dumps({"words": words, "reviews": reviews}), "utf-8")
    script = Path(__file__).with_name("site_check.mjs")
    done = subprocess.run(
        ["node", script, DOCS, tmp_path / "expected.json"], capture_output=True, text=True, timeout=120
    )
    assert done.returncode == 0, done.stderr[-2000:]
    assert done.stdout.startswith("77429 words")


def test_course_numbers_match_the_app():
    course = load("course")
    refs = [(n // 1_000_000, n // 1000 % 1000, n % 1000) for n, *_ in course["words"]]
    assert refs == list(lessons.words())


@pytest.mark.skipif(not shutil.which("node"), reason="Node.js is not installed")
def test_every_book_can_be_read_and_has_its_links():
    script = "import(process.argv[1]).then((m) => console.log(JSON.stringify(m.BOOKS)))"
    done = subprocess.run(["node", "-e", script, DOCS / "books.js"], capture_output=True, text=True, timeout=60, check=True)
    books = [book for group in json.loads(done.stdout) for book in group["books"]]
    links = [link for b in books for link in b["read"] + [li for _, _, pdfs in b.get("pdfs", []) for li in pdfs]]
    assert all(b["name"] and b["arabic"] and b["use"] and b["read"] for b in books)
    assert all(text and address.startswith("https://") for text, address in links)
    assert len({address for _, address in links}) == len(links)


@pytest.mark.skipif(not shutil.which("node"), reason="Node.js is not installed")
def test_names_of_allah_use_the_words_of_the_quran():
    script = "import(process.argv[1]).then((m) => console.log(JSON.stringify(m.NAMES.map((n) => [n, n[5] ? m.soundsOf(n[5]) : []]))))"
    done = subprocess.run(["node", "-e", script, DOCS / "names.js"], capture_output=True, text=True, timeout=60, check=True)
    names = json.loads(done.stdout)
    assert len(names) == len({n[0] for n, _ in names}) == len({n[1] for n, _ in names}) == 99
    for name, sounds in names:
        assert len(name) in (5, 7) and all(text.strip() for text in name), name
        if len(name) == 7:
            surah, verse, words = name[5].split(":")
            first, _, last = words.partition("-")
            places = range(int(first), int(last or first) + 1)
            assert name[6] == " ".join(load(f"quran/{surah}")[int(verse) - 1][p - 1]["text"] for p in places), name
            assert [s[-15:] for s in sounds] == [f"{int(surah):03}_{int(verse):03}_{p:03}.mp3" for p in places]
