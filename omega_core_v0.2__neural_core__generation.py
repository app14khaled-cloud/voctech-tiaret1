import torch


@torch.no_grad()
def generate_tokens(model, idx, max_new_tokens: int = 64, temperature: float = 0.7):
    model.eval()
    for _ in range(max_new_tokens):
        ctx = idx[:, -model.cfg.ctx_len:]
        logits, _ = model(ctx)
        logits = logits[:, -1, :] / max(temperature, 1e-4)
        probs = torch.softmax(logits, dim=-1)
        nxt = torch.multinomial(probs, num_samples=1)
        idx = torch.cat([idx, nxt], dim=1)
    return idx
