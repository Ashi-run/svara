import pytest

pytest.importorskip("symspellpy"); pytest.importorskip("cmudict")
from app.text_correct import TextCorrector, phone_distance


@pytest.fixture(scope="module")
def c():
    return TextCorrector()


def test_fixes_target_example(c):
    r = c.correct("I am waking on a project")
    assert r.text == "I am working on a project" and r.edits[0].original == "waking" and r.edits[0].phone_dist == 0.5


def test_keeps_attested_phrases(c):
    for s in ["I am waking up early", "She is walking to school", "The cat sat on the mat", "I am going to the park"]:
        assert not c.correct(s).changed, s


def test_never_touches_short_or_nonsense_input(c):
    for s in ["ata", "swallow sag beg", "one 2 3 4 5 6 7 8 9 10"]:
        assert c.correct(s).text == s


def test_minimal_pair_prompt_lists_need_protection(c):
    # Practice word lists are real words in odd contexts; the app protects all practice-prompt words.
    s = "a she a kip a sore a chop"
    assert TextCorrector(protect=s.split()).correct(s).text == s


def test_names_and_protected_words_untouched(c):
    assert c.correct("I saw Sam sitting on a bus").text == "I saw Sam sitting on a bus"
    c2 = TextCorrector(protect=["waking"])
    assert c2.correct("I am waking on a project").text == "I am waking on a project"


def test_transposition_typo_is_corrected(c):
    assert c.correct("I am wroking on a project").text == "I am working on a project"


def test_preserves_case_and_punctuation(c):
    assert c.correct("I am waking on a project.").text == "I am working on a project."
    assert c.correct("Waking on a project is hard").text == "Waking on a project is hard"  # first word: no context


def test_phone_distance():
    assert phone_distance(["W", "EY", "K"], ["W", "ER", "K"]) == 0.5
    assert phone_distance(["K", "AE", "T"], ["T", "AE", "T"]) == 0.5
    assert phone_distance(["K", "AE", "T"], ["S", "AE", "T"]) == 1.0
