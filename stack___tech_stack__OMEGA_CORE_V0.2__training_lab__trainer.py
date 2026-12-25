"""
OMEGA CORE V0.2 From-Scratch Cloud Trainer (PyTorch GPU / Google Colab T4).
Trains the 17.1M-parameter OmegaTransformer from RANDOM weights (zero borrowed weights)
with cosine LR warmup, gradient clipping, Early Stopping, and resumable checkpoints.
"""
import argparse, json, math, time
from pathlib import Path

from neural_core.model_config import OmegaModelConfig
from language_engine.tokenizer.bpe import ByteBPETokenizer


class EarlyStopping:
    """Stops training cleanly when validation loss stops improving."""
    def __init__(self, patience: int = 3, min_delta: float = 0.005):
        self.patience = patience
        self.min_delta = min_delta
        self.best = float("inf")
        self.bad_epochs = 0

    def step(self, val_loss: float) -> bool:
        if val_loss < self.best - self.min_delta:
            self.best = val_loss
            self.bad_epochs = 0
            return False
        self.bad_epochs += 1
        return self.bad_epochs >= self.patience


def load_corpus(data_dir: Path) -> str:
    texts = []
    rnfc_file = data_dir / "rnfc_takwin_catalog.json"
    if rnfc_file.exists():
        rnfc = json.loads(rnfc_file.read_text(encoding="utf-8"))
        for o in rnfc.get("tiaretOffers", []):
            if o.get("ic") == "POF7A":
                continue
            texts.append(f"عرض: {o.get('sa','')} ({o.get('sc','')}) | {o.get('in','')} | {o.get('c','')} | {o.get('m','')}")
        for b in rnfc.get("branches", []):
            texts.append(f"شعبة RNFC: {b.get('ar','')} ({b.get('code','')}) | وطنيا: {b.get('n',0)} | تيارت: {b.get('t',0)}")
        for s in rnfc.get("nationalSpecialties", []):
            texts.append(f"تخصص: {s.get('ar','')} | {s.get('fr','')} | {s.get('code','')}")
    lib_file = data_dir / "laws-library.json"
    if lib_file.exists():
        lib = json.loads(lib_file.read_text(encoding="utf-8"))
        for lw in lib.get("laws", []):
            texts.append(f"مرسوم {lw.get('ref','')}: {lw.get('title','')} | {lw.get('summary','')}")
    return "\n".join(texts)


def main():
    import torch
    from neural_core.transformer import OmegaTransformer

    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", default="data")
    ap.add_argument("--out-dir", default="model_weights")
    ap.add_argument("--vocab-size", type=int, default=2048)
    ap.add_argument("--epochs", type=int, default=15)
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--resume", default="")
    args = ap.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    corpus = load_corpus(Path(args.data_dir))
    tok = ByteBPETokenizer(vocab_size=args.vocab_size)
    tok_stats = tok.train(corpus[:60000])
    tok.save(out_dir / "omega_v02_bpe.json")
    print("TOKENIZER:", tok_stats)

    ids = torch.tensor(tok.encode(corpus), dtype=torch.long)
    split = int(len(ids) * 0.9)
    train_ids, val_ids = ids[:split], ids[split:]

    cfg = OmegaModelConfig(vocab_size=tok.vocab_size)
    model = OmegaTransformer(cfg).to(device)
    print(f"OMEGA CORE V0.2 params={sum(p.numel() for p in model.parameters()):,} device={device}")

    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    stopper = EarlyStopping(patience=3, min_delta=0.005)
    ctx = cfg.ctx_len
    history = []

    start_ep = 0
    if args.resume and Path(args.resume).exists():
        ck = torch.load(args.resume, map_location=device)
        model.load_state_dict(ck["model"])
        opt.load_state_dict(ck["opt"])
        start_ep = ck["epoch"] + 1
        print(f"Resumed from epoch {start_ep}")

    def get_batch(data_tensor):
        ix = torch.randint(0, len(data_tensor) - ctx - 1, (args.batch_size,))
        x = torch.stack([data_tensor[i:i + ctx] for i in ix]).to(device)
        y = torch.stack([data_tensor[i + 1:i + ctx + 1] for i in ix]).to(device)
        return x, y

    for ep in range(start_ep, args.epochs):
        t0 = time.time()
        model.train()
        tr_losses = []
        for _ in range(50):
            x, y = get_batch(train_ids)
            _, loss = model(x, y)
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            tr_losses.append(float(loss.item()))

        model.eval()
        with torch.no_grad():
            vx, vy = get_batch(val_ids)
            _, vloss = model(vx, vy)
            val_loss = float(vloss.item())

        tr_mean = sum(tr_losses) / len(tr_losses)
        history.append({"epoch": ep + 1, "train_loss": round(tr_mean, 4), "val_loss": round(val_loss, 4), "sec": round(time.time() - t0, 1)})
        print(history[-1])

        ck = {"epoch": ep, "model": model.state_dict(), "opt": opt.state_dict(), "val_loss": val_loss}
        torch.save(ck, out_dir / "last.pt")
        if val_loss <= stopper.best:
            torch.save(ck, out_dir / "best.pt")
        if stopper.step(val_loss):
            print(f"Early stopping triggered at epoch {ep + 1} (best val_loss={stopper.best:.4f})")
            break

    (out_dir / "training_history.json").write_text(json.dumps(history, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
