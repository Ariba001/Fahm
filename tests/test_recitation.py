import numpy as np
import pytest

from quran_tutor import recitation as r

LAM_YALID = [(u, w) for w, word in enumerate(("قُل", "هُوَ", "رَحَد")) for u in word]


def say(sounds, moments=4):
    """A clear recording of these sounds, as the model would report it."""
    rows = [u for s in sounds for u in [s] * moments + [None]]
    heard = np.full((len(rows) + 2, len(r.CLASSES)), 1e-4)
    silence = np.full(len(rows) + 2, 0.01)
    silence[[0, -1]] = 1
    for i, sound in enumerate(rows, 1):
        if sound:
            heard[i, r.INDEX[sound]] = 0.98
        else:
            silence[i] = 1
    return np.log(heard), np.log(silence)


def test_a_right_recitation_has_no_problems():
    assert r.compare(*say([u for u, _ in LAM_YALID]), LAM_YALID) == []


def test_a_long_or_short_sound_is_not_a_mistake():
    for moments in (1, 12):
        assert r.compare(*say([u for u, _ in LAM_YALID], moments), LAM_YALID) == []


@pytest.mark.parametrize(("at", "said"), [(0, "ك"), (1, "َ"), (9, "ه"), (11, "ت")])
def test_a_swapped_sound_is_named(at, said):
    sounds = [u for u, _ in LAM_YALID]
    expected, word = LAM_YALID[at]
    sounds[at] = said
    assert r.compare(*say(sounds), LAM_YALID) == [
        {"word": word, "expected": expected, "heard": said, "sure": True}
    ]


def test_a_skipped_word_is_found():
    said = [u for u, w in LAM_YALID if w != 1]
    assert r.compare(*say(said), LAM_YALID) == [{"word": 1, "missing": True}]


def test_something_else_is_not_corrected():
    assert r.compare(*say(list("بِسمِ")), LAM_YALID) is None
    assert r.compare(*say([None] * 12), LAM_YALID) is None
    assert r.compare(*say(["ق"], 1), LAM_YALID) is None


def test_every_confused_sound_can_be_heard():
    assert set(r.CONFUSED) <= set(r.CLASSES)
    assert all(c in r.CONFUSED[x] for c, others in r.CONFUSED.items() for x in others)


def test_sounds_belong_to_their_words():
    pytest.importorskip("quran_transcript")

    def words(surah, verse):
        found = {}
        for sound, word in r.by_word(r.verse_text(surah, verse)):
            found[word] = found.get(word, "") + sound
        return list(found.values())

    assert words(1, 1) == ["بِسمِ", "لَهِ", "رَحمَنِ", "رَحِم"]
    assert words(113, 2) == ["مِن", "شَرِ", "مَ", "خَلَق"]  # من and شر are joined
    assert words(105, 4) == ["تَرمِهِم", "بِحِجَرَتِ", "مِن", "سِجِل"]
