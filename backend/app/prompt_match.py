"""Closed-set prompt matching for Svara.

Mirrors the evaluation protocol in the paper: the recogniser's hypothesis y is replaced by the
closest prompt p in a closed prompt set P when sim(y, p) >= tau, otherwise y is kept:

    y_hat = argmax_p sim(y, p)   if max_p sim(y, p) >= tau
          = y                    otherwise

sim is the normalised Indel (LCS-based) character similarity on a 0-100 scale, identical to
rapidfuzz.fuzz.ratio, computed here without extra dependencies. Text is lower-cased and stripped
of punctuation before comparison.

Assumption: the practice prompts are known in advance (the child is practising a listed sentence).
The matcher cannot recover a prompt that is not in the set (see the unseen-prompt analysis in
the paper): in that case the hypothesis is kept unless it happens to resemble another prompt.

Env: PROMPT_MATCH_TAU (default 80; the UltraSuite seed-42 LoRA run used tau=80 tuned on validation).
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Iterable, Optional

DEFAULT_TAU = 80.0
_PUNCT = re.compile(r"[^a-z0-9 ]")
_WS = re.compile(r"\s+")


def normalize(text: str) -> str:
    text = (text or "").lower().replace("'", "")
    return _WS.sub(" ", _PUNCT.sub(" ", text)).strip()


def similarity(a: str, b: str) -> float:
    """Normalised Indel similarity in [0, 100] (== rapidfuzz.fuzz.ratio)."""
    if not a and not b:
        return 100.0
    if not a or not b:
        return 0.0
    prev = [0] * (len(b) + 1)
    for ca in a:
        cur = [0]
        for j, cb in enumerate(b, 1):
            cur.append(prev[j - 1] + 1 if ca == cb else max(prev[j], cur[j - 1]))
        prev = cur
    lcs = prev[-1]
    return 100.0 * 2 * lcs / (len(a) + len(b))


@dataclass(frozen=True)
class MatchResult:
    text: str                 # normalised text after matching (prompt if matched, else hypothesis)
    prompt: Optional[str]     # original prompt string of the best candidate (None if no prompts)
    score: float              # similarity to the best candidate, 0-100
    matched: bool             # True if score >= tau and the hypothesis was replaced


class PromptMatcher:
    def __init__(self, prompts: Iterable[str], tau: Optional[float] = None) -> None:
        self.tau = float(os.getenv("PROMPT_MATCH_TAU", DEFAULT_TAU)) if tau is None else float(tau)
        seen: dict[str, str] = {}
        for p in prompts:
            k = normalize(p)
            if k and k not in seen:
                seen[k] = p
        self._prompts = seen  # normalised -> original

    def __len__(self) -> int:
        return len(self._prompts)

    def match(self, hypothesis: str) -> MatchResult:
        hyp = normalize(hypothesis)
        best_k, best_s = None, -1.0
        for k in self._prompts:            # first best wins on ties (insertion order)
            s = similarity(hyp, k)
            if s > best_s:
                best_k, best_s = k, s
        if best_k is None:
            return MatchResult(hyp, None, 0.0, False)
        if best_s >= self.tau:
            return MatchResult(best_k, self._prompts[best_k], best_s, True)
        return MatchResult(hyp, self._prompts[best_k], best_s, False)

    def similarity_to(self, hypothesis: str, target: str) -> float:
        return similarity(normalize(hypothesis), normalize(target))
