import pytest
from app.prompt_match import PromptMatcher, normalize, similarity

PROMPTS = ["Cheeky Charlie's watching a football match", "Jolly John's got a magic badge",
           "swallow sag beg", "1 2 3 4 5 6 7 8 9 10"]


def test_normalize():
    assert normalize("  Charlie's  Watching, a MATCH! ") == "charlies watching a match"


def test_similarity_matches_known_values():
    assert similarity("abc", "abc") == 100.0
    assert similarity("abc", "") == 0.0
    assert similarity("abcd", "abxd") == pytest.approx(75.0)


def test_similarity_equals_rapidfuzz():
    rf = pytest.importorskip("rapidfuzz.fuzz")
    for a, b in [("swallow sag beg", "swalo sag bag"), ("ana", "asha"), ("", "x"), ("kitten", "sitting")]:
        assert similarity(a, b) == pytest.approx(rf.ratio(a, b))


def test_match_replaces_close_hypothesis():
    m = PromptMatcher(PROMPTS, tau=80)
    r = m.match("swalow sag beg")
    assert r.matched and r.prompt == "swallow sag beg" and r.text == "swallow sag beg" and r.score >= 80


def test_below_threshold_keeps_hypothesis():
    m = PromptMatcher(PROMPTS, tau=80)
    r = m.match("completely different words here")
    assert not r.matched and r.text == "completely different words here"


def test_threshold_boundary_is_inclusive():
    m = PromptMatcher(["abcd"], tau=75)
    assert m.match("abxd").matched
    assert not PromptMatcher(["abcd"], tau=75.1).match("abxd").matched


def test_empty_prompt_set_and_empty_hypothesis():
    assert PromptMatcher([], tau=50).match("hello").prompt is None
    assert not PromptMatcher(PROMPTS, tau=80).match("").matched


def test_env_tau(monkeypatch):
    monkeypatch.setenv("PROMPT_MATCH_TAU", "55")
    assert PromptMatcher(PROMPTS).tau == 55.0
