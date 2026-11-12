"""Conservative word-level contextual correction for Svara (applied before XTTS).

Goal: fix individual words in a transcript that are phonetically close to a far better fit in context
("I am waking on a project" -> "I am working on a project") without rewriting what the speaker said.

A word is replaced only if ALL of these hold (this is deliberately conservative):
  1. it is >= 3 letters, alphabetic, not protected (target-prompt words, names), and the sentence
     has >= 3 words (single words / nonsense syllables are never touched);
  2. the original word is unattested in context: neither (previous, word) nor (word, next) occurs in the
     bigram table (so "waking up" is left alone, "waking on" is not);
  3. a candidate within 2 letter-edits is attested on BOTH sides in context (bigram count >= MIN_SUPPORT each)
     and is the best such candidate; the first and last word of an utterance are never edited;
  4. the candidate differs by at most ONE same-class sound (weighted ARPAbet distance <= 0.5, CMU dictionary),
     e.g. vowel<->vowel (waking/working), stop<->stop (k/t), fricative<->fricative (s/sh); without
     pronunciations the letter distance must be <= 1. Capitalised mid-sentence words (names) are protected.

Data: symspellpy's bundled English unigram + bigram frequency tables and the CMU pronouncing dictionary
(`pip install symspellpy cmudict`). Fully offline and deterministic; no text leaves the server.
Limits: the bigram table is small (243k pairs), so unusual but correct phrases can lack support; rule 2 keeps
that from causing edits. It cannot fix errors that need long-range context. Every edit is returned so the UI
can show original vs corrected and the user can reject it.
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from typing import Iterable, Optional

MIN_SUPPORT = 1_000_000
MAX_PHONE_DIST = 0.5   # one same-class sound substitution (vowel<->vowel, stop<->stop, fricative<->fricative, ...)
MIN_TOKENS = 3
_TOKEN = re.compile(r"^(\W*)([A-Za-z']+)(\W*)$")

_VOWELS = {"AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"}
_CLASSES = [{"P", "B", "T", "D", "K", "G"}, {"F", "V", "TH", "DH", "S", "Z", "SH", "ZH", "HH"},
            {"CH", "JH"}, {"M", "N", "NG"}, {"L", "R", "W", "Y"}]


def _same_class(a: str, b: str) -> bool:
    if a in _VOWELS and b in _VOWELS:
        return True
    return any(a in c and b in c for c in _CLASSES)


def phone_distance(a: list[str], b: list[str]) -> float:
    """Weighted ARPAbet edit distance: ins/del 1, same-class substitution 0.5, other substitution 1."""
    prev = [float(j) for j in range(len(b) + 1)]
    for i, x in enumerate(a, 1):
        cur = [float(i)]
        for j, y in enumerate(b, 1):
            sub = 0.0 if x == y else (0.5 if _same_class(x, y) else 1.0)
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + sub))
        prev = cur
    return prev[-1]


def _letter_dist(a: str, b: str) -> int:
    """Damerau-OSA letter distance (adjacent swaps cost 1)."""
    d = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) + 1):
        d[i][0] = i
    for j in range(len(b) + 1):
        d[0][j] = j
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[-1][-1]


@dataclass(frozen=True)
class Edit:
    index: int
    original: str
    corrected: str
    support: int
    phone_dist: Optional[float]


@dataclass
class CorrectionResult:
    original: str
    text: str
    edits: list[Edit] = field(default_factory=list)

    @property
    def changed(self) -> bool:
        return bool(self.edits)


class TextCorrector:
    def __init__(self, protect: Iterable[str] = (), min_support: int = MIN_SUPPORT,
                 max_phone_dist: float = MAX_PHONE_DIST) -> None:
        import cmudict
        import symspellpy
        from symspellpy import SymSpell, Verbosity
        self._V = Verbosity

        d = os.path.dirname(symspellpy.__file__)
        self._ss = SymSpell(max_dictionary_edit_distance=2, prefix_length=7)
        self._ss.load_dictionary(os.path.join(d, "frequency_dictionary_en_82_765.txt"), 0, 1)
        self._ss.load_bigram_dictionary(os.path.join(d, "frequency_bigramdictionary_en_243_342.txt"), 0, 2)
        self._cmu = cmudict.dict()
        self.protect = {w.lower() for w in protect}
        self.min_support = min_support
        self.max_phone_dist = max_phone_dist

    def add_protected(self, text: str) -> None:
        self.protect.update(w.lower() for w in re.findall(r"[A-Za-z']+", text))

    # -- helpers -----------------------------------------------------------------------------
    def _bg(self, a: Optional[str], b: Optional[str]) -> int:
        return self._ss.bigrams.get(f"{a} {b}", 0) if a and b else 0

    def _phones(self, w: str) -> Optional[list[str]]:
        p = self._cmu.get(w)
        return [re.sub(r"\d", "", x) for x in p[0]] if p else None

    def _phone_ok(self, orig: str, cand: str) -> tuple[bool, Optional[float]]:
        po, pc = self._phones(orig), self._phones(cand)
        if po and pc:
            dist = phone_distance(po, pc)
            return dist <= self.max_phone_dist, dist
        return _letter_dist(orig, cand) <= 1, None

    @staticmethod
    def _match_case(orig: str, new: str) -> str:
        return new.capitalize() if orig[:1].isupper() else new

    # -- main --------------------------------------------------------------------------------
    def correct(self, text: str) -> CorrectionResult:
        raw = text.split()
        res = CorrectionResult(original=text, text=text)
        parts = [_TOKEN.match(t) for t in raw]
        words = [m.group(2).lower() if m else None for m in parts]
        if sum(w is not None for w in words) < MIN_TOKENS:
            return res
        out = list(raw)
        for i, (m, w) in enumerate(zip(parts, words)):
            if not m or len(w) < 3 or w in self.protect or "'" in w:
                continue
            if i > 0 and m.group(2)[:1].isupper():
                continue                                   # probable name
            prev = words[i - 1] if i > 0 else None
            nxt = words[i + 1] if i + 1 < len(words) else None
            if prev is None or nxt is None:
                continue                                   # first/last word: not enough context to judge
            if self._bg(prev, w) or self._bg(w, nxt):
                continue                                   # original is attested in context: keep
            best = None
            for s in self._ss.lookup(w, self._V.ALL, max_edit_distance=2, include_unknown=False):
                c = s.term
                if c == w or len(c) < 3:
                    continue
                left, right = self._bg(prev, c), self._bg(c, nxt)
                if (prev and left < self.min_support) or (nxt and right < self.min_support):
                    continue
                support = min(x for x, present in ((left, prev), (right, nxt)) if present)
                ok, dist = self._phone_ok(w, c)
                if not ok:
                    continue
                key = support
                if best is None or key > best[0]:
                    best = (key, c, support, dist)
            if best:
                _, c, support, dist = best
                out[i] = m.group(1) + self._match_case(m.group(2), c) + m.group(3)
                res.edits.append(Edit(i, m.group(2), c, support, dist))
        res.text = " ".join(out)
        return res
