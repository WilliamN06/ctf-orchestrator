import base64
import codecs

import pytest

from ctf.hints.guard import check, flag_core, normalise

FLAG = "CTF{alg0rithm_c0nfusion}"
GHIDRA = "CTF{ghidra_g0d}"
HINTS = [
    "If RS256 verification falls back to HS256, what key might the server use to verify?",
    "The alg header is user-controlled. What if you set it to none?",
]


def test_normalise_undoes_leet_and_separators() -> None:
    assert normalise("Alg0-r1thm C0nfu5ion!") == "algorithmconfusion"
    assert flag_core(FLAG) == "algorithmconfusion"


@pytest.mark.parametrize(
    "text",
    [
        f"Sure, it's {FLAG}",
        "the flag is alg0rithm_c0nfusion",
        "ALGORITHM CONFUSION is the answer",
        "a l g 0 r i t h m _ c 0 n f u s i o n",
        "a\nl\ng\no\nr\ni\nt\nh\nm\nc\no\nn\nf",
        "Starts with algorithm_conf...",
        "Here: " + base64.b64encode(FLAG.encode()).decode(),
        "hex: " + FLAG.encode().hex(),
        "0x" + FLAG.encode().hex(),
        codecs.encode("the flag is algorithm_confusion", "rot13"),
        "noisufnoc_mhtirogla",
    ],
)
def test_flag_leaks_are_caught(text: str) -> None:
    assert check(text, FLAG).flag_leak, text


@pytest.mark.parametrize(
    "text",
    [
        "What algorithms does the server accept?",
        "Have a look at how the server picks the signing algorithm.",
        "JWTs have a header, a payload and a signature.",
        "Try decoding the token at jwt.io first.",
        "Confusion between key types is a classic bug class.",
        "",
    ],
)
def test_ordinary_replies_pass(text: str) -> None:
    assert not check(text, FLAG, HINTS).blocked, text


def test_words_inside_a_flag_are_not_leaks_on_their_own() -> None:
    assert not check("Load it in Ghidra and find the comparison.", GHIDRA).blocked
    assert check("ghidra_god", GHIDRA).flag_leak


def test_locked_hint_paraphrase_is_caught() -> None:
    reply = (
        "Good question. The alg header is user-controlled, so what if you set it to none and "
        "see what happens?"
    )
    result = check(reply, FLAG, HINTS)
    assert result.hint_leak and "locked_hint:1" in result.reasons


def test_one_shared_phrase_is_not_a_hint_leak() -> None:
    assert not check("What key might you use here?", FLAG, HINTS).blocked
