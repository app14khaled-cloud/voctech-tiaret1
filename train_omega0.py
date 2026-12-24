"""
OMEGA-0 End-to-End Runner & Proof of Learning.
Builds corpus from real Tiaret data, trains ByteBPE Tokenizer, trains Decoder-only
Transformer from RANDOM weights (pure NumPy with analytical backprop + AdamW),
verifies loss drops on both train & val, and runs Epistemic + Safety + Gate checks.
"""
import json
from pathlib import Path
import numpy as np

from omega.tokenizer_bpe import ByteBPETokenizer
from omega.neural_core_numpy import MiniTransformerLM
from omega.epistemic_eval import EpistemicEngine, accept_reject_gate
from omega.safety_guard import SafetyEngine, redact_secrets

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
CKPT = ROOT / "checkpoints"
CKPT.mkdir(exist_ok=True)


def build_corpus_and_facts():
    rnfc = json.loads((DATA / "rnfc_takwin_catalog.json").read_text(encoding="utf-8"))
    lib = json.loads((DATA / "laws-library.json").read_text(encoding="utf-8"))
    lines = []
    facts = []

    for o in rnfc.get("tiaretOffers", []):
        if o.get("ic") == "POF7A":
            continue
        t = f"عرض: {o.get('sa','')} ({o.get('sc','')}) | مؤسسة: {o.get('in','')} | شهادة: {o.get('c','')} | نمط: {o.get('m','')}"
        lines.append(t)
        facts.append({"text": t, "source": f"tiaret_offers_feb2027:{o.get('sc','')}", "verified": "official"})

    for lw in lib.get("laws", []):
        t = f"مرسوم {lw.get('ref','')}: {lw.get('title','')} | {lw.get('summary','')}"
        lines.append(t)
        facts.append({"text": t, "source": lw.get("url", lw.get("ref", "")), "verified": "official"})

    # Add clearly tagged secondary source example for epistemic testing
    facts.append({
        "text": "توجد في تيارت مؤسسة خاصة باسم ميكرو الفتح وتاقدمت وملحقة مهدية حسب دليل محلي.",
        "source": "dalil-tiaret.com",
        "verified": "secondary",
    })
    return "\n".join(lines), facts


def main():
    safety = SafetyEngine()
    safety.log("boot", "OMEGA-0", "started")

    corpus_text, facts = build_corpus_and_facts()

    # Pillar 2: Language Engine (Real BPE Tokenizer)
    tok = ByteBPETokenizer(vocab_size=384)
    tok_stats = tok.train(corpus_text[:6000])
    tok.save(CKPT / "omega0_bpe.json")
    sample_roundtrip = "تكوين مهني تيارت 2027 CFPA"
    assert tok.decode(tok.encode(sample_roundtrip)) == sample_roundtrip
    safety.log("tokenizer_train", "ByteBPE", "ok")

    # Prepare Train/Val token sequences
    encoded = tok.encode(corpus_text[:1500])
    split = int(len(encoded) * 0.8)
    train_ids = np.array(encoded[:split], dtype=np.int64)
    val_ids = np.array(encoded[split:], dtype=np.int64)
    ctx_len = 16

    # Pillar 1: Neural Core (Decoder-only Transformer from RANDOM weights)
    model = MiniTransformerLM(vocab_size=tok.vocab_size, d_model=32, n_heads=2, ctx_len=ctx_len, d_ff=64, seed=7)
    init_train_loss = model.eval_loss(train_ids[:ctx_len], train_ids[1:ctx_len + 1])
    init_val_loss = model.eval_loss(val_ids[:ctx_len], val_ids[1:ctx_len + 1])

    train_curve = []
    epochs = 20
    stride = 8
    for ep in range(epochs):
        losses = []
        for start in range(0, len(train_ids) - ctx_len - 1, stride):
            x = train_ids[start:start + ctx_len]
            y = train_ids[start + 1:start + ctx_len + 1]
            loss, grads = model.loss_and_grads(x, y)
            model.step_adamw(grads, lr=0.012)
            losses.append(loss)
        if ep in (0, 4, 9, 14, 19):
            v_loss = model.eval_loss(val_ids[:ctx_len], val_ids[1:ctx_len + 1])
            train_curve.append({"epoch": ep + 1, "train_loss": round(float(np.mean(losses)), 4), "val_loss": round(v_loss, 4)})

    final_train_loss = model.eval_loss(train_ids[:ctx_len], train_ids[1:ctx_len + 1])
    final_val_loss = model.eval_loss(val_ids[:ctx_len], val_ids[1:ctx_len + 1])
    model.save(str(CKPT / "omega0_weights.npz"))
    safety.log("neural_train", f"params={model.param_count()}", "ok")

    # Pillar 3: Epistemic Engine + Evaluation Lab
    epi = EpistemicEngine(facts)
    tests = [
        ("مرسوم 09-93 القانون الأساسي", "confirmed"),
        ("ميكرو الفتح تاقدمت دليل", "needs_verification"),
        ("عاصمة كوكب المريخ الإدارية زحل", "unknown"),
    ]
    epi_results = []
    correct = 0
    for q, expected in tests:
        v = epi.verify(q)
        ok = v.status == expected
        correct += int(ok)
        epi_results.append({"query": q, "expected": expected, "got": v.status, "label_ar": v.label_ar, "ok": ok, "sources": v.sources})
    epi_acc = correct / len(tests)

    gate = accept_reject_gate(init_val_loss, final_val_loss, 0.0, epi_acc)
    safety.log("eval_gate", gate["decision"], "ok")

    # Pillar 4: Safety & Privacy checks
    assert redact_secrets("key=" + "sk-" + "1234567890" + "abcdefghijklmnop") == "key=[REDACTED]"
    assert safety.allow_external_send(is_private_doc=True, user_consent=False) is False
    assert safety.check_permission("viewer", "train") is False
    assert safety.check_permission("super_admin", "train") is True
    audit_ok = safety.verify_integrity()

    report = {
        "project": "OMEGA-0",
        "version": "0.1.0",
        "pillars": {
            "neural_core": {
                "architecture": "Decoder-only Transformer (Pre-LN, Multi-Head Causal Attention, GELU FFN, AdamW)",
                "from_random_weights": True,
                "params": model.param_count(),
                "init_train_loss": round(init_train_loss, 4),
                "final_train_loss": round(final_train_loss, 4),
                "init_val_loss": round(init_val_loss, 4),
                "final_val_loss": round(final_val_loss, 4),
                "learning_proven": bool(final_train_loss < init_train_loss),
                "curve": train_curve,
            },
            "language_engine": tok_stats,
            "epistemic_engine": {"accuracy": round(epi_acc, 3), "tests": epi_results},
            "evaluation_gate": gate,
            "safety_engine": {
                "secret_redaction": "PASS",
                "private_egress_blocked_without_consent": True,
                "rbac_enforced": True,
                "audit_entries": len(safety.audit_log),
                "audit_hash_chain_valid": audit_ok,
            },
        },
    }
    (CKPT / "omega0_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
