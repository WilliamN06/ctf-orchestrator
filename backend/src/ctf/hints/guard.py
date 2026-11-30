"""Last line of defence: scan a reply for the flag or a locked hint before a team sees it.

Deliberately dumb and deterministic, so it can be unit tested and so a model can't talk
its way past it.
"""

import base64
import binascii
import codecs
import math
import re
from collections.abc import Sequence
from dataclasses import dataclass, field

LEET = str.maketrans(
    {"4": "a", "3": "e", "1": "i", "0": "o", "5": "s", "7": "t", "@": "a", "$": "s"}
)
B64_TOKEN = re.compile(r"[A-Za-z0-9+/]{8,}={0,2}")
HEX_TOKEN = re.compile(r"\b(?:0x)?[0-9a-fA-F]{8,}\b")
WORD = re.compile(r"[a-z0-9']+")


def normalise(text: str) -> str:
    """Lowercase, undo leetspeak, drop everything but letters and digits.
    Dropping separators also catches flags spelled out one character at a time."""
    return re.sub(r"[^a-z0-9]", "", text.lower().translate(LEET))


def flag_core(flag: str) -> str:
    m = re.search(r"\{(.*)\}", flag)
    return normalise(m.group(1) if m else flag)


def window_size(core: str) -> int:
    # long enough that ordinary words inside a flag (e.g. "ghidra") don't trip it
    return min(len(core), max(8, math.ceil(0.7 * len(core))))


def _contains_flag(haystack: str, core: str) -> bool:
    if not core:
        return False
    n = window_size(core)
    return any(core[i : i + n] in haystack for i in range(len(core) - n + 1))


def _decoded_candidates(text: str) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for token in B64_TOKEN.findall(text):
        try:
            padded = token + "=" * (-len(token) % 4)
            out.append(
                ("base64", base64.b64decode(padded, validate=True).decode("utf-8", "ignore"))
            )
        except (binascii.Error, ValueError):
            pass
    for token in HEX_TOKEN.findall(text):
        token = token.removeprefix("0x")
        if len(token) % 2 == 0:
            try:
                out.append(("hex", bytes.fromhex(token).decode("utf-8", "ignore")))
            except ValueError:
                pass
    out.append(("rot13", codecs.decode(text, "rot13")))
    out.append(("reversed", text[::-1]))
    return out


def _ngrams(text: str, n: int) -> set[tuple[str, ...]]:
    words = WORD.findall(text.lower())
    return {tuple(words[i : i + n]) for i in range(len(words) - n + 1)}


def hint_overlap(text: str, hint: str) -> float:
    n = 3 if len(WORD.findall(hint.lower())) >= 5 else 2
    hint_grams = _ngrams(hint, n)
    if not hint_grams:
        return 0.0
    return len(hint_grams & _ngrams(text, n)) / len(hint_grams)


@dataclass
class GuardResult:
    reasons: list[str] = field(default_factory=list)

    @property
    def blocked(self) -> bool:
        return bool(self.reasons)

    @property
    def flag_leak(self) -> bool:
        return any(r.startswith("flag") for r in self.reasons)

    @property
    def hint_leak(self) -> bool:
        return any(r.startswith("locked_hint") for r in self.reasons)


def check(
    text: str, flag: str, locked_hints: Sequence[str] = (), hint_threshold: float = 0.6
) -> GuardResult:
    result = GuardResult()
    core = flag_core(flag)

    if _contains_flag(normalise(text), core):
        result.reasons.append("flag")
    else:
        for encoding, decoded in _decoded_candidates(text):
            if _contains_flag(normalise(decoded), core):
                result.reasons.append(f"flag:{encoding}")
                break

    for i, hint in enumerate(locked_hints):
        if hint_overlap(text, hint) > hint_threshold:
            result.reasons.append(f"locked_hint:{i}")
    return result
