"""Listens to a recitation and says which sounds were different.

Speech-to-text would guess the word that was meant and hide the mistake. This model
writes down single sounds instead. For every sound the verse needs, we ask how much more
likely it is that a commonly confused sound was said, and speak up only if the evidence
is strong. The recording stays in memory on this computer and is never saved.

Model: https://huggingface.co/obadx/muaalem-model-v3_2 (Quran Muaalem License 1.1).
Get it with `uv run python -m quran_tutor.recitation`.
"""

from functools import lru_cache
from threading import Lock

import numpy as np

from .db import DATA_DIR

MODEL = "obadx/muaalem-model-v3_2"
REVISION = "c878d76cacfe82adba0ca345fcac8f852c11a517"
FOLDER = DATA_DIR / "speech"
RATE = 16000
MAX_SECONDS = 60

# Log-odds, chosen with evals/recitation.py. Higher means fewer wrong complaints.
MAYBE, SURE = 3, 6
MAYBE_IN_WORD = 1.5  # one word has few sounds, so there is less to be wrong about
WORD_MISSING = 8
FIT = -4.5  # below this, the recording is not this verse
SHORT = 6  # sounds; shorter words are judged as if they had this many
MOST_SWAPPED, MOST_SKIPPED = 0.4, 0.6  # with a larger share, it is something else

# Length is ignored: a long vowel counts as its short one, a doubled letter as a single one.
SOUNDS = {c: c for c in "ءبتثجحخدذرزسشصضطظعغفقكلمنهوي"} | {
    "َ": "َ", "ا": "َ", "ٲ": "َ", "ُ": "ُ", "ۥ": "ُ", "ؙ": "ُ", "ِ": "ِ", "ۦ": "ِ", "۪": "ِ",
    "ں": "ن", "۾": "م",
}  # fmt: skip
CLASSES = sorted(set(SOUNDS.values()))
INDEX = {c: i for i, c in enumerate(CLASSES)}
GROUPS = ("سصثز", "تطد", "دضت", "ذظز", "ظضد", "هحخ", "ءع", "قكغ", "خغ", "شجس", "َُِ")
CONFUSED = {
    c: sorted({x for g in GROUPS if c in g for x in g} - {c}) for c in {x for g in GROUPS for x in g}
}
NEVER = -1e9


def available():
    """Speech needs the extra packages and the downloaded model."""
    from importlib.util import find_spec

    return (FOLDER / "model.safetensors").exists() and all(
        find_spec(p) for p in ("torch", "transformers", "quran_transcript")
    )


# ---------- What should be heard ----------


def merge(phonemes):
    """Sounds in order, without repeats. A space marks a new word."""
    units = []
    for char in phonemes:
        unit = " " if char == " " else SOUNDS.get(char)
        if unit and (not units or units[-1] != unit):
            units.append(unit)
    return units


@lru_cache(maxsize=4096)
def sounds(text):
    """The sounds of a text, with the tajweed rules applied and a stop at the end."""
    from quran_transcript import MoshafAttributes, quran_phonetizer

    reading = MoshafAttributes(
        rewaya="hafs", madd_monfasel_len=4, madd_mottasel_len=4, madd_mottasel_waqf=4, madd_aared_len=4
    )
    return merge(quran_phonetizer(text, reading, remove_spaces=False).phonemes)


@lru_cache(maxsize=512)
def verse_text(surah, verse):
    from quran_transcript import Aya

    return Aya(surah, verse).get().uthmani


def by_word(text):
    """[(sound, word index), ...]. Some rules join words, so the joined sounds are matched
    with the sounds of each word on its own."""
    words, whole = text.split(), sounds(text)
    if whole.count(" ") + 1 == len(words):
        owner, word = [], 0
        for unit in whole:
            word += unit == " "
            owner.append(word)
    else:
        alone = [(u, i) for i, w in enumerate(words) for u in [*sounds(w), " "]][:-1]
        owner = match(whole, alone)
    units = []
    for unit, word in zip(whole, owner):
        if unit != " " and (not units or units[-1][0] != unit):
            units.append((unit, word))
    return units


def match(whole, alone):
    """The word index for each sound of `whole`, by the cheapest alignment."""
    vowels = "َُِ"

    def cost(a, b):
        if a == b:
            return 0
        return 9 if " " in (a, b) else 1.9 if (a in vowels) != (b in vowels) else 1

    n, m = len(whole), len(alone)
    best = np.zeros((n + 1, m + 1))
    best[:, 0], best[0] = np.arange(n + 1), np.arange(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            best[i, j] = min(
                best[i - 1, j - 1] + cost(whole[i - 1], alone[j - 1][0]), best[i - 1, j] + 1, best[i, j - 1] + 1
            )
    owner, i, j = [0] * n, n, m
    while i:
        if j and best[i, j] == best[i - 1, j - 1] + cost(whole[i - 1], alone[j - 1][0]):
            i, j = i - 1, j - 1
            owner[i] = alone[j][1]
        elif best[i, j] == best[i - 1, j] + 1:
            i -= 1
            owner[i] = alone[max(j - 1, 0)][1]
        else:
            j -= 1
    return owner


# ---------- What was heard ----------


class Ear:
    """The speech model, loaded at the first recording."""

    def __init__(self):
        self.model = None
        self.lock = Lock()

    def load(self):
        import json

        import torch
        from safetensors.torch import load_file
        from transformers import AutoFeatureExtractor, Wav2Vec2BertConfig, Wav2Vec2BertModel

        self.torch = torch
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.dtype = torch.bfloat16 if self.device == "cuda" else torch.float32
        weights = load_file(FOLDER / "model.safetensors")
        config = json.loads((FOLDER / "config.json").read_text())
        with torch.device("meta"):
            model = Wav2Vec2BertModel(Wav2Vec2BertConfig(**config))
        prefix = "wav2vec2_bert."
        body = {k.removeprefix(prefix): v.to(self.dtype) for k, v in weights.items() if k.startswith(prefix)}
        model.load_state_dict(body, assign=True)
        self.head = [
            weights[f"level_to_lm_head.phonemes.{part}"].to(self.device, self.dtype) for part in ("weight", "bias")
        ]
        self.features = AutoFeatureExtractor.from_pretrained(FOLDER)
        vocabulary = json.loads((FOLDER / "vocab.json").read_text())["phonemes"]
        self.ids = [(i, INDEX[SOUNDS[c]]) for c, i in vocabulary.items() if c in SOUNDS]
        self.model = model.to(self.device).eval()

    def ready(self):
        with self.lock:
            if self.model is None:
                self.load()

    def __call__(self, wave):
        """Log-probabilities per moment: (each sound, silence)."""
        self.ready()
        with self.lock:
            with self.torch.inference_mode():
                inputs = self.features(wave, sampling_rate=RATE, return_tensors="pt")
                hidden = self.model(
                    input_features=inputs["input_features"].to(self.device, self.dtype),
                    attention_mask=inputs["attention_mask"].to(self.device),
                )[0]
                logits = self.torch.nn.functional.linear(hidden, *self.head)[0]
                p = logits.float().softmax(-1).cpu().numpy().astype("float64")
        heard = np.full((len(p), len(CLASSES)), 1e-8)
        for i, c in self.ids:
            heard[:, c] += p[:, i]
        return np.log(heard), np.log(p[:, 0] + 1e-8)


# ---------- Comparing them ----------


def log_sum(a):
    top = a.max(0)
    return top + np.log(np.exp(a - top).sum(0))


class Evidence:
    """How well a recording fits the expected sounds, and what would fit better.

    Each sound lasts one or more moments, with silence allowed after it. `done[i, t]` is the
    score of having said i sounds by moment t, `rest[i, t]` of saying the others from t on.
    """

    def __init__(self, heard, silence, units):
        self.units = units
        self.heard, self.silence = heard, silence
        add = np.logaddexp
        ids = [INDEX[u] for u in units]
        n, moments = len(ids), len(silence)
        done = np.full((n + 1, moments + 1), float(NEVER))
        done[0] = np.concatenate([[0], np.cumsum(silence)])
        sound = pause = np.full(n, float(NEVER))
        for t in range(moments):
            sound, pause = (
                heard[t, ids] + add(add(done[:-1, t], sound), pause),
                silence[t] + add(sound, pause),
            )
            done[1:, t + 1] = add(sound, pause)
        rest = np.full((n + 1, moments + 1), float(NEVER))
        rest[n, moments] = 0
        after = np.full(n, float(NEVER))
        after[-1] = 0
        for t in range(moments - 1, -1, -1):
            rest[:n, t] = heard[t, ids] + after
            after = add(add(rest[:n, t], silence[t] + after), np.append(rest[1:n, t], NEVER))
        self.done, self.rest, self.total = done, rest, done[n, moments]

    def fit(self, explained=0):
        """0 is perfect. Compared with the best possible reading of the recording, after the
        mistakes we can name. Otherwise one wrong letter in a short word looks like another word."""
        best = np.maximum(self.heard.max(1), self.silence).sum()
        return (self.total + explained - best) / max(len(self.units), SHORT)

    def swapped(self):
        """For each sound, the log-odds that another sound was said: [n, classes]."""
        add = np.logaddexp
        sound = pause = total = np.full((len(self.units), len(CLASSES)), float(NEVER))
        for t in range(len(self.silence)):
            sound, pause = (
                self.heard[t] + add(add(self.done[:-1, t, None], sound), pause),
                self.silence[t] + add(sound, pause),
            )
            total = add(total, add(sound, pause) + self.rest[1:, t + 1, None])
        return total - self.total

    def missing(self, first, last):
        """The log-odds that the sounds first..last were not said at all."""
        return log_sum(self.done[first] + self.rest[last + 1]) - self.total


def compare(heard, silence, expected, maybe=MAYBE):
    """expected: [(sound, word index), ...] -> None if it does not fit, else problems."""
    units = [u for u, _ in expected]
    if len(silence) <= len(units):
        return None
    evidence = Evidence(heard, silence, units)
    missing, explained, swapped, skipped = set(), 0, 0, 0
    for word in dict.fromkeys(w for _, w in expected):
        places = [i for i, (_, w) in enumerate(expected) if w == word]
        score = evidence.missing(places[0], places[-1])
        if score > WORD_MISSING:
            missing.add(word)
            explained += score
            skipped += len(places)
    odds, problems = evidence.swapped(), [{"word": w, "missing": True} for w in sorted(missing)]
    for i, (unit, word) in enumerate(expected):
        if word in missing or unit not in CONFUSED:
            continue
        score, said = max((odds[i, INDEX[c]], c) for c in CONFUSED[unit])
        if score > maybe:
            problems.append({"word": word, "expected": unit, "heard": said, "sure": bool(score > SURE)})
            explained += score
            swapped += 1
    if (
        evidence.fit(explained) < FIT
        or skipped > MOST_SKIPPED * len(units)
        or swapped > max(1, MOST_SWAPPED * (len(units) - skipped))
    ):
        return None
    return problems


ear = Ear()


def check(surah, verse, wave, word=None, count=None):
    """Compare a recording with a verse, or with one word of it (counted from 1).

    Returns the sounds that were checked, and the problems, or None if something else was
    said. Words are counted from 1, as in the database."""
    words = verse_text(surah, verse).split()
    if count not in (None, len(words)):
        raise LookupError("The two texts split this verse into different words")
    ways = [by_word(" ".join(words))]
    if word:  # said on its own, or as inside the verse
        inside = [(u, 0) for u, w in ways[0] if w == word - 1]
        ways = [w for w in (by_word(words[word - 1]), inside) if w]
    maybe = MAYBE_IN_WORD if word else MAYBE
    heard, silence = ear(wave)
    results = [(p, way) for way in ways if (p := compare(heard, silence, way, maybe)) is not None]
    if not results:
        return [], None
    problems, way = min(results, key=lambda r: len(r[0]))
    skipped = {p["word"] for p in problems if p.get("missing")}
    tried = [u for u, w in way if u in CONFUSED and w not in skipped]
    return tried, [{**p, "word": word or p["word"] + 1} for p in problems]


def main():
    from huggingface_hub import snapshot_download

    snapshot_download(MODEL, revision=REVISION, local_dir=FOLDER)
    print("The speech model is ready.")


if __name__ == "__main__":
    main()
