import pytest

from quran_tutor.symbols import printed, read_word


def marks(text, index):
    return [m["name"] for m in read_word(text)["letters"][index]["marks"]]


def test_reads_letters_and_vowels():
    letters = read_word("قُلْ")["letters"]
    assert [x["name"] for x in letters] == ["Qaf", "Lam"]
    assert [x["say"] for x in letters] == ["qu", "l"]


def test_shadda_doubles_the_letter():
    assert read_word("رَبِّ")["letters"][1]["say"] == "bbi"


@pytest.mark.parametrize("sign,action", [("ۘ", "stop"), ("ۙ", "go"), ("ۚ", "either")])
def test_stop_signs(sign, action):
    word = read_word("قُلْ " + sign)
    assert [s["action"] for s in word["stops"]] == [action]
    assert len(word["letters"]) == 2


def test_small_meem_is_iqlab_only_in_its_real_pairs():
    assert "Small meem (iqlab)" in marks("سَمِيعٌۢ", -1)
    assert "Small meem (iqlab)" not in marks("سَمِيعٌۭ", -1)
    assert "Small meem (iqlab)" in marks("كِتَـٰبٍۭ", -1)
    assert "Small meem (iqlab)" not in marks("كِتَـٰبٍۢ", -1)
    assert "Small meem (iqlab)" in marks("مِنۢ", -1)


def test_small_seen_depends_on_its_letter():
    assert marks("وَيَبْصُۜطُ", 3)[-1] == "Small seen"
    assert marks("بَلْ ۜ", 1)[-1] == "Small seen (saktah)"


def test_long_vowels():
    how = [x["how"] for x in read_word("نُوحِيهَا")["letters"]]
    assert how[1].startswith("Long “u”")
    assert how[3].startswith("Long “i”")
    assert how[5].startswith("Long “a”")


def test_unknown_symbol_is_rejected():
    with pytest.raises(ValueError):
        read_word("قx")


def test_printed_signs_are_distinct():
    assert printed("\u0644\u0652") == "\u0644\u06e1"  # sukun
    assert printed("\u0627\u06df") == "\u0627\u06df"  # silent circle is untouched
    assert printed("\u0639\u064c\u06ed") == "\u0639\u08f1"  # open tanween, no meem shown
    assert printed("\u0639\u064c\u06e2") == "\u0639\u064f\u06e2"  # iqlab keeps the meem


def test_must_stop_and_better_to_stop_read_differently():
    labels = [read_word("قُلْ " + sign)["stops"][0]["label"] for sign in "ۘۗ"]
    assert labels == ["Must stop", "Better to stop"]
