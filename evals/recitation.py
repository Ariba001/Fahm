"""Does the listener catch mistakes, and does it stay quiet when there are none?

    uv run --extra recitation python evals/recitation.py

Uses the reciter's audio for the 55 lesson verses. A mistake is planted by changing what is
expected: if the verse says ه and we expect ح, then the reader has "said ه instead of ح".
"""

import io
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import httpx
import numpy as np
import soundfile
import soxr
from sqlalchemy import select

from quran_tutor import recitation as r
from quran_tutor.db import Session, Verse
from quran_tutor.lessons import SURAHS


def fetch(verse):
    audio = httpx.get(verse.audio_url, timeout=30, follow_redirects=True).raise_for_status().content
    wave, rate = soundfile.read(io.BytesIO(audio), dtype="float32", always_2d=True)
    return soxr.resample(wave.mean(1), rate, r.RATE)


def judge(job):
    name, heard, silence, text, others = job
    expected = r.by_word(text)
    units = [u for u, _ in expected]
    rows = []
    for i, unit in enumerate(units):
        for said in r.CONFUSED.get(unit, []):
            if said in units[max(0, i - 1) : i + 2]:
                continue
            wrong = [*expected[:i], (said, expected[i][1]), *expected[i + 1 :]]
            problems = r.compare(heard, silence, wrong) or []
            rows.append(any(p.get("expected") == said and p["heard"] == unit for p in problems))
    # A skipped word: expect one more word than was said.
    skipped = []
    extra = [(u, 99) for u in r.sounds("كِتَٰبُ")]
    for word in range(1, len(text.split())):
        at = next(i for i, (_, w) in enumerate(expected) if w == word)
        problems = r.compare(heard, silence, [*expected[:at], *extra, *expected[at:]]) or []
        skipped.append({"word": 99, "missing": True} in problems)
    return {
        "name": name,
        "sounds": len(units),
        "right": r.compare(heard, silence, expected),
        "planted": rows,
        "skipped": skipped,
        "other": [r.compare(heard, silence, r.by_word(t)) is None for t in others],
    }


def main():
    with Session() as db:
        verses = db.scalars(select(Verse).where(Verse.surah_id.in_(SURAHS))).all()
    with ThreadPoolExecutor(8) as pool:
        waves = list(pool.map(fetch, verses))
    texts = [r.verse_text(v.surah_id, v.number) for v in verses]
    jobs = [
        (f"{v.surah_id}:{v.number}", *r.ear(w), t, [x for x in texts if x != t][:: 9])
        for v, w, t in zip(verses, waves, texts)
    ]
    report(jobs)


def report(jobs):
    with ProcessPoolExecutor(8) as pool:
        results = list(pool.map(judge, jobs, chunksize=2))
    total = sum(x["sounds"] for x in results)
    planted = [p for x in results for p in x["planted"]]
    skipped = [p for x in results for p in x["skipped"]]
    complaints = [(x["name"], p) for x in results for p in x["right"] or []]
    refused = [x["name"] for x in results if x["right"] is None]
    other = [o for x in results for o in x["other"]]
    print(f"Planted mistakes caught and named: {np.mean(planted):.1%} of {len(planted)}")
    print(f"Skipped words caught: {np.mean(skipped):.1%} of {len(skipped)}")
    print(f"Wrong complaints: {len(complaints)} in {total} correct sounds {complaints[:12]}")
    print(f"Right verse refused: {refused}")
    print(f"Wrong verse refused: {np.mean(other):.1%} of {len(other)}")


if __name__ == "__main__":
    main()
