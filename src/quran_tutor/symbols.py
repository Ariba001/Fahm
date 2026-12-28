"""Rules that identify every letter, mark and stop sign in the Uthmani text.

These are fixed facts of Quran orthography, so plain code handles them.
Language models only ever explain the result, they never detect symbols.
"""

import unicodedata

# letter: (name, sound used for reading, how to say it)
LETTERS = {
    "ا": ("Alif", "", "Stretches an “a” sound"),
    "ب": ("Ba", "b", "Like b in “book”"),
    "ت": ("Ta", "t", "Soft t, tongue behind the top teeth"),
    "ث": ("Tha", "th", "Like th in “think”"),
    "ج": ("Jeem", "j", "Like j in “jam”"),
    "ح": ("Ḥa", "ḥ", "Breathy h from the middle of the throat"),
    "خ": ("Kha", "kh", "Like ch in Scottish “loch”; heavy"),
    "د": ("Dal", "d", "Soft d, tongue behind the top teeth"),
    "ذ": ("Dhal", "dh", "Like th in “this”"),
    "ر": ("Ra", "r", "Lightly rolled r"),
    "ز": ("Zay", "z", "Like z in “zoo”"),
    "س": ("Seen", "s", "Like s in “sun”"),
    "ش": ("Sheen", "sh", "Like sh in “ship”"),
    "ص": ("Ṣad", "ṣ", "Heavy s, back of the tongue raised"),
    "ض": ("Ḍad", "ḍ", "Heavy d, side of the tongue against the molars"),
    "ط": ("Ṭa", "ṭ", "Heavy t, back of the tongue raised"),
    "ظ": ("Ẓa", "ẓ", "Heavy “dh”, tongue tip at the top teeth"),
    "ع": ("ʿAyn", "ʿ", "Squeezed from the middle of the throat"),
    "غ": ("Ghayn", "gh", "Like a gargled r; heavy"),
    "ف": ("Fa", "f", "Like f in “fan”"),
    "ق": ("Qaf", "q", "Deep k from the back of the tongue; heavy"),
    "ك": ("Kaf", "k", "Like k in “kite”"),
    "ل": ("Lam", "l", "Like l in “lamp”"),
    "م": ("Meem", "m", "Like m in “moon”"),
    "ن": ("Noon", "n", "Like n in “noon”"),
    "ه": ("Ha", "h", "Light h, as in “hat”"),
    "و": ("Waw", "w", "Like w in “way”"),
    "ي": ("Ya", "y", "Like y in “yes”"),
    "ى": ("Alif maqṣurah", "", "Written like ya; usually read as a long “a”"),
    "ة": ("Ta marbuṭah", "t", "Read t when continuing, h when you stop"),
    "ء": ("Hamza", "ʾ", "A short catch in the throat, as in “uh-oh”"),
    "أ": ("Hamza on alif", "ʾ", "A short catch in the throat"),
    "إ": ("Hamza under alif", "ʾ", "A short catch in the throat, read with “i”"),
    "آ": ("Alif with madd", "ʾā", "Hamza followed by a long “a”"),
    "ؤ": ("Hamza on waw", "ʾ", "A short catch in the throat; the waw is only a seat"),
    "ئ": ("Hamza on ya", "ʾ", "A short catch in the throat; the ya is only a seat"),
    "ٱ": ("Hamzat waṣl", "", "Read only if you start here; silent when continuing"),
}

VOWELS = {
    "\u064e": ("Fatha", "a", "Short “a”"),
    "\u0650": ("Kasra", "i", "Short “i”"),
    "\u064f": ("Damma", "u", "Short “u”"),
    "\u064b": ("Fathatan", "an", "“an” sound"),
    "\u064d": ("Kasratan", "in", "“in” sound"),
    "\u064c": ("Dammatan", "un", "“un” sound"),
}

MARKS = {
    "\u0651": ("Shadda", "Double the letter"),
    "\u0652": ("Sukun", "No vowel; stop on the letter's own sound"),
    "\u0653": ("Maddah", "Stretch longer than normal"),
    "\u0654": ("Hamza above", "A short catch in the throat"),
    "\u0670": ("Small alif", "Long “a”, held for 2 counts"),
    "\u06e5": ("Small waw", "Long “u” when continuing"),
    "\u06e6": ("Small ya", "Long “i” when continuing"),
    "\u06e7": ("Small high ya", "A ya that is read though not in the base spelling"),
    "\u06e8": ("Small high noon", "A noon that is read though not in the base spelling"),
    "\u06df": ("Small circle", "This letter is not pronounced"),
    "\u06e0": ("Small oval", "Silent when continuing, read when you stop"),
    "\u06e3": ("Small low seen", "Ṣad here; may also be read as seen"),
    "\u06ea": ("Imalah sign", "Tilt the “a” towards “e” (only in 11:41)"),
    "\u06eb": ("Ishmam sign", "Round the lips silently (only in 12:11)"),
    "\u06ec": ("Tashil sign", "Soften the second hamza (only in 41:44)"),
}
IQLAB = ("Small meem (iqlab)", "The n sound turns into a hummed m before ب")
SAKTAH = ("Small seen (saktah)", "Pause briefly without taking a breath")
SEEN = ("Small seen", "Read the ṣad as seen (س)")

# sign: (name, action, label, instruction)
STOPS = {
    "\u06d8": ("Lazim", "stop", "Must stop", "You must stop here"),
    "\u06d9": ("La", "go", "Don't stop", "Do not stop here"),
    "\u06da": ("Jaʾiz", "either", "Your choice", "You may stop or continue"),
    "\u06d7": ("Qala", "stop", "Better to stop", "You may continue, but stopping is better"),
    "\u06d6": ("Ṣala", "go", "Better to go on", "You may stop, but continuing is better"),
    "\u06db": ("Muʿanaqah", "either", "Stop at one", "Stop at one of the two signs, not at both"),
}
PLACES = {
    "\u06de": ("Rubʿ al-ḥizb", "Start of a new quarter section"),
    "\u06e9": ("Sajdah", "Place of prostration"),
}

# rule: (family, name, instruction). Families share one colour in the reader.
TAJWEED = {
    "madda_normal": ("stretch", "Natural madd", "Stretch for 2 counts"),
    "madda_permissible": ("stretch", "Madd when stopping", "Stretch 2, 4 or 6 counts if you stop here"),
    "madda_obligatory_mottasel": ("stretch", "Connected madd", "Stretch for 4 or 5 counts"),
    "madda_obligatory_monfasel": ("stretch", "Separated madd", "Stretch for 4 or 5 counts"),
    "madda_necessary": ("stretch", "Necessary madd", "Stretch for 6 counts"),
    "ghunnah": ("nasal", "Ghunnah", "Hum through the nose for 2 counts"),
    "ikhafa": ("nasal", "Ikhfa", "Hide the n and hum for 2 counts"),
    "ikhafa_shafawi": ("nasal", "Ikhfa shafawi", "Hum the m lightly before ب"),
    "iqlab": ("nasal", "Iqlab", "Turn the n into a hummed m before ب"),
    "idgham_ghunnah": ("nasal", "Idgham with ghunnah", "Merge the n into the next letter and hum"),
    "idgham_shafawi": ("nasal", "Idgham shafawi", "Merge the two m sounds and hum"),
    "qalaqah": ("bounce", "Qalqalah", "Give the letter a slight bounce"),
    "idgham_wo_ghunnah": ("silent", "Idgham without ghunnah", "Merge the n into the next letter, no hum"),
    "idgham_mutajanisayn": ("silent", "Idgham mutajanisayn", "Merge into the next letter; both share an origin"),
    "idgham_mutaqaribayn": ("silent", "Idgham mutaqaribayn", "Merge into the next letter; their origins are close"),
    "laam_shamsiyah": ("silent", "Sun lam", "Skip the l and double the next letter"),
    "ham_wasl": ("silent", "Hamzat waṣl", "Silent when continuing"),
    "slnt": ("silent", "Silent letter", "Written but not pronounced"),
}

TANWEEN = "\u064b\u064c\u064d"
SMALL_MEEMS = "\u06e2\u06ed"
OPEN_TANWEEN = dict(zip(TANWEEN, "\u08f0\u08f1\u08f2"))
SINGLE_VOWEL = dict(zip(TANWEEN, "\u064e\u064f\u0650"))
IGNORED = " \u0640\u200f\u200c"


def is_iqlab(before, meem):
    """Tanzil reuses small meems to style tanween. Only these pairs mean iqlab."""
    if before in "\u064b\u064c":
        return meem == "\u06e2"
    if before == "\u064d":
        return meem == "\u06ed"
    return True


def printed(text):
    """Convert Tanzil's encoding to the signs printed in a Madinah mushaf.

    - Sukun is the small open head of khah, so it cannot be mistaken for the
      circle that marks a silent letter.
    - Tanween whose n merges into the next letter is drawn staggered ("open").
    - Before ب, tanween is drawn as one vowel plus a small meem.
    """
    result = ""
    for ch in text:
        before = result[-1:]
        if ch in SMALL_MEEMS and before and before in TANWEEN:
            table = SINGLE_VOWEL if is_iqlab(before, ch) else OPEN_TANWEEN
            result = result[:-1] + table[before]
            if table is OPEN_TANWEEN:
                continue
        result += "\u06e1" if ch == "\u0652" else ch
    return result


def _mark(ch, name, how):
    return {"char": printed(ch), "name": name, "how": how}


def _stop(ch):
    name, action, label, how = STOPS[ch]
    return {"char": ch, "name": name, "action": action, "label": label, "how": how}


def read_word(text):
    """Break a word into letters with their marks, plus any signs around it."""
    letters, stops, places = [], [], []
    previous = ""
    carrier = False  # a tatweel that may be carrying a hamza
    for ch in text:
        if ch in IGNORED:
            carrier = ch == "\u0640" or (carrier and ch != " ")
            continue
        if ch in STOPS:
            stops.append(_stop(ch))
        elif ch in PLACES:
            places.append(_mark(ch, *PLACES[ch]))
        elif ch in LETTERS:
            letters.append({"letter": ch, "marks": [], "raw": ch})
        elif ch == "\u0654" and carrier:
            letters.append({"letter": "ء", "marks": [], "raw": "ء"})
        elif ch in VOWELS:
            name, _, how = VOWELS[ch]
            letters[-1]["marks"].append({**_mark(ch, name, how), "vowel": ch})
        elif ch in SMALL_MEEMS:
            if is_iqlab(previous, ch):
                letters[-1]["marks"].append(_mark(ch, *IQLAB))
            else:
                vowel = letters[-1]["marks"][-1]
                vowel["name"] = f"Open {vowel['name'].lower()}"
                vowel["how"] += "; its n hides in or merges with the next letter"
        elif ch == "\u06dc":
            on_sad = letters[-1]["letter"] == "ص"
            letters[-1]["marks"].append(_mark(ch, *(SEEN if on_sad else SAKTAH)))
        elif ch in MARKS:
            letters[-1]["marks"].append(_mark(ch, *MARKS[ch]))
        else:
            raise ValueError(f"Unknown symbol U+{ord(ch):04X} {unicodedata.name(ch, '')}")
        if letters and (unicodedata.category(ch) == "Mn" and ch not in STOPS or ch in "\u06e5\u06e6"):
            if letters[-1]["raw"] != "ء" or ch != "\u0654":
                letters[-1]["raw"] += ch
        previous = ch
        carrier = False

    for i, item in enumerate(letters):
        name, _, how = LETTERS[item["letter"]]
        before = letters[i - 1] if i else None
        after = letters[i + 1] if i + 1 < len(letters) else None
        item["name"] = name
        item["how"] = _bare_letter(item, before, after) or how
        item["say"] = _say(item)
        item["display"] = printed(item.pop("raw"))
    return {"letters": letters, "stops": stops, "places": places}


def _bare_letter(item, before, after):
    """A letter with no mark is not read as a plain consonant. Say what it does."""
    if item["marks"] or not before:
        return None
    letter = item["letter"]
    before_marks = {m["char"] for m in before["marks"]}
    after_marks = {m["char"] for m in after["marks"]} if after else set()
    if letter in "اى" and before_marks & set(TANWEEN):
        return "Silent when continuing; a long “a” if you stop"
    if letter in "يى" and "\u0650" in before_marks:
        return "Long “i”: stretches the kasra before it"
    if letter == "و" and "\u064f" in before_marks:
        return "Long “u”: stretches the damma before it"
    if letter in "اى":
        return "Long “a”: stretches the fatha before it"
    if "\u0651" in after_marks:
        return "Not read; it merges into the next letter"
    if letter == "ن":
        return "Hidden or merged into the next letter"
    return None


def _say(item):
    chars = {m["char"] for m in item["marks"]}
    if "\u06df" in chars:
        return ""
    sound = LETTERS[item["letter"]][1]
    if not item["marks"]:
        return ""
    if "\u0651" in chars:
        sound += sound
    vowel = next((VOWELS[m["vowel"]][1] for m in item["marks"] if "vowel" in m), "")
    if vowel == "a" and "\u0670" in chars:
        vowel = "ā"
    return sound + vowel


def with_families(tajweed):
    """Replace each tajweed rule by its colour family, for display."""
    return [[text, TAJWEED[rule][0] if rule in TAJWEED else None] for text, rule in tajweed]


def explain_rules(tajweed):
    seen = {}
    for text, rule in tajweed:
        if rule in TAJWEED and rule not in seen:
            family, name, how = TAJWEED[rule]
            seen[rule] = {"text": text, "family": family, "name": name, "how": how}
    return list(seen.values())


def guide():
    """Everything shown on the Signs page."""
    return {
        "stops": [_stop(c) for c in STOPS],
        "vowels": [_mark(c, n, h) for c, (n, _, h) in VOWELS.items()],
        "marks": [_mark(c, n, h) for c, (n, h) in MARKS.items()]
        + [_mark("\u06e2", *IQLAB), _mark("\u06dc", *SAKTAH)],
        "places": [_mark(c, n, h) for c, (n, h) in PLACES.items()],
        "tajweed": [dict(family=f, name=n, how=h) for f, n, h in TAJWEED.values()],
        "letters": [dict(char=c, name=n, say=s, how=h) for c, (n, s, h) in LETTERS.items()],
    }
