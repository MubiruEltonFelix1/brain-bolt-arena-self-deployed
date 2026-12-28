"""Offline only. Install torch, transformers==4.48.3 and sentencepiece.
Run python scripts/record-machine.py [optional local model snapshot].
"""
import json
import sys
from pathlib import Path

import torch
from transformers import AutoTokenizer, AutoModelForSeq2SeqLM

root = Path(__file__).resolve().parents[1] / "src/lib"
source = sys.argv[1] if len(sys.argv) > 1 else "google/flan-t5-small"
revision = "0fc9ddf78a1e988dac52e2dac162b0ede4fd74ab"
tokenizer = AutoTokenizer.from_pretrained(source, revision=revision)
model = AutoModelForSeq2SeqLM.from_pretrained(source, revision=revision, use_safetensors=True).eval()
letters = "ABCD"
@torch.inference_mode()
def answer(question, options):
    prompt = question + "\n" + "\n".join(f"({c}) {o}" for c, o in zip(letters, options))
    inputs = tokenizer([prompt + "\nAnswer:"] * len(options), return_tensors="pt")
    targets = tokenizer(options, padding=True, return_tensors="pt")
    labels = targets.input_ids.masked_fill(targets.attention_mask == 0, -100)
    logits = model(**inputs, labels=labels).logits
    losses = torch.nn.functional.cross_entropy(logits.transpose(1, 2), labels, reduction="none")
    return (losses.sum(1) / targets.attention_mask.sum(1)).argmin().item()


rounds = json.loads((root / "machine-rounds.json").read_text())
picks = {r["id"]: [answer(q, options) for q, options, *_ in r["questions"]] for r in rounds}
(root / "machine-picks.json").write_text(json.dumps(picks, indent=2) + "\n")
