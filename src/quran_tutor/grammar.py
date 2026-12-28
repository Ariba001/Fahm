"""Readable labels for the Quranic Arabic Corpus grammar tags."""

PARTS = {"N": "Noun", "V": "Verb", "P": "Particle"}
KINDS = {
    "PN": "Name", "ADJ": "Adjective", "PRON": "Pronoun", "DEM": "Demonstrative (this/that)",
    "REL": "Relative (who/which)", "ACT_PCPL": "Active participle (doer)",
    "PASS_PCPL": "Passive participle", "VN": "Verbal noun", "NEG": "Negation", "DET": "The (al-)",
    "CONJ": "And / then", "INTG": "Question word", "COND": "If / condition", "VOC": "Calling (O…)",
    "T": "Time word", "LOC": "Place word", "EMPH": "Emphasis", "FUT": "Future (will)",
    "CERT": "Certainty", "INL": "Opening letters",
}
DETAILS = {
    "PERF": "past", "IMPF": "present / future", "IMPV": "command", "PASS": "passive",
    "NOM": "nominative", "ACC": "accusative", "GEN": "genitive", "INDEF": "indefinite",
}
PERSON = {"1": "1st person", "2": "2nd person", "3": "3rd person"}
GENDER = {"M": "masculine", "F": "feminine"}
NUMBER = {"S": "singular", "D": "dual", "P": "plural"}


def describe(segments):
    result = []
    for segment in segments:
        tags = segment["tags"]
        label = next((KINDS[t] for t in tags if t in KINDS), PARTS[segment["part"]])
        details = [DETAILS[t] for t in tags if t in DETAILS]
        agreement = next((t for t in tags if _is_agreement(t)), "")
        for table in (PERSON, GENDER, NUMBER):
            details += [table[c] for c in agreement if c in table]
        result.append({"text": segment["text"], "label": label, "details": ", ".join(details)})
    return result


def _is_agreement(tag):
    return 0 < len(tag) <= 3 and tag not in ("P",) and all(c in "123MFSDP" for c in tag)
