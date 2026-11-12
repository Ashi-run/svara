"""Reproduce the paper's +PM test results with app/prompt_match.py.

usage: python scripts/validate_prompt_match.py <results_package_dir> <dataset_csv> <model_tag> <tau>
  e.g. ... ultrasuite_seed43_results_package dataset_ultrasuite_seed43.csv LoRA_r_32 65
Candidate set = prompts of the TRAINING split only (closed set), as in the evaluation.
"""
import sys, pandas as pd
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.prompt_match import PromptMatcher, normalize, similarity

pkg, dataset, tag, tau = Path(sys.argv[1]), sys.argv[2], sys.argv[3], float(sys.argv[4])
D = pd.read_csv(dataset)
matcher = PromptMatcher(D[D.split == "train"].transcript.tolist(), tau)
raw = pd.read_csv(pkg / f"test_scored_{tag}.csv")
ref = pd.read_csv(pkg / f"test_scored_{tag}_prompt_match.csv")
exact = prompt_same = 0
for h, p in zip(raw.hyp_norm.fillna(""), ref.hyp_norm.fillna("")):
    r = matcher.match(h)
    # evaluation normaliser expands 's -> is/has and spells the first digit, so compare loosely
    prompt_same += similarity(normalize(r.text), normalize(p)) >= 90
    exact += normalize(r.text) == normalize(p)
n = len(raw)
print(f"{len(matcher)} training prompts, tau={tau:g}: same output as the notebook (similarity>=90) "
      f"{prompt_same}/{n}; exact string match {exact}/{n}")
