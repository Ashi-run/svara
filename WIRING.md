# Prompt matcher + word-level corrector (pytest backend/tests -> 28 passed in my environment)

Files: prompt_match.py, text_correct.py (copy to backend/app/), test_prompt_match.py, test_text_correct.py
(backend/tests/), validate_prompt_match.py (backend/scripts/), requirements-correct.txt (pip install -r).
Patches (git apply, or copy by hand; your routes_voice.py / voiceApi.js may differ from my originals):
routes_voice.patch, voiceApi.patch, VoiceCloneReplay.patch, test_voice.patch.

main.py, next to set_transcriber(...):
    from .routes_voice import set_prompts
    set_prompts([s["text"] for s in SENTENCES])   # adapt to sentences_data.py; also protects prompt words from the corrector

/api/reconstruct text priority: target_text -> closed-set prompt match (>= tau) -> transcript with word-level
corrections (autocorrect=false disables; edits returned in X-Word-Edits). New: POST /api/match, POST /api/correct.
Env: PROMPT_MATCH_TAU (default 80), TEXT_CORRECT=0 disables the corrector.

IMPORTANT: use the word-level corrector for free speech only. On practice-prompt data it is a no-op when prompt
words are protected and HARMFUL when they are not (UltraSuite minimal-pair lists: LoRA WER 13.91 -> 15.32).
