"""Rule-based grader for the AI Memory Date Test. No model calls.
Python port of grade() in bench/modelswap-v2/lib.mts of
https://github.com/terracore-kr/ai-memory-date-test (MIT)."""
import json
import re

MONTHS = ["january", "february", "march", "april", "may", "june", "july",
          "august", "september", "october", "november", "december"]
NUMWORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven",
            "eight", "nine", "ten", "eleven", "twelve"]


def _norm(s: str) -> str:
    return " " + re.sub(r"[^a-z0-9]+", " ", s.lower()).strip() + " "


def _phrase(p: str) -> str:
    return " " + re.sub(r"[^a-z0-9]+", " ", p.lower()).strip() + " "


def has_date(answer: str, iso: str) -> bool:
    y, m, d = (int(x) for x in iso.split("-"))
    if iso in answer:
        return True
    a = re.sub(r"(\d+)(st|nd|rd|th)\b", r"\1", answer.lower())
    mon = f"(?:{MONTHS[m - 1]}|{MONTHS[m - 1][:3]})\\.?"
    if re.search(rf"\b{mon}\s+0?{d}\b(?!\d)", a) or re.search(rf"\b0?{d}\s+(?:of\s+)?{mon}(?![a-z])", a):
        return True
    return re.search(rf"\b0?{m}/0?{d}/(?:{y}|{str(y)[2:]})\b", a) is not None


def first_number(answer: str):
    m = re.search(r" (\d+|" + "|".join(NUMWORDS) + r") ", _norm(answer))
    if not m:
        return None
    return int(m.group(1)) if m.group(1).isdigit() else NUMWORDS.index(m.group(1))


def grade(key, answer: str) -> bool:
    """key: the question's `key` field (JSON string or dict). Returns True if correct."""
    if isinstance(key, str):
        key = json.loads(key)
    n = _norm(answer)
    kind = key["kind"]
    if kind == "date":
        return has_date(answer, key["date"])
    if kind == "number":
        return first_number(answer) == key["number"]
    if kind == "yesno":
        w = n.strip().split(" ")[0] if n.strip() else ""
        return w in ("yes", "no") and (w == "yes") == key["yes"]
    bad_list = key.get("mustNot") or []
    if kind == "unknown":
        return _phrase("unknown") in n and not any(_phrase(b) in n for b in bad_list)
    if not all(any(_phrase(a) in n for a in alts) for alts in key["must"]):
        return False
    bad = [b for b in bad_list if _phrase(b) in n]
    if not bad:
        return True
    first_must = min(n.find(_phrase(a)) for alts in key["must"] for a in alts if _phrase(a) in n)
    first_bad = min(n.find(_phrase(b)) for b in bad)
    return first_must < first_bad
