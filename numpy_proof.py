"""
OMEGA-0 Neural Core (Pure NumPy): Decoder-only Transformer built from scratch.
Random initialization (ZERO borrowed weights), complete forward & backward pass
with AdamW optimizer to mathematically prove loss decreases on real data.
Components:
  - Token Embeddings + Positional Embeddings
  - Pre-LayerNorm + Multi-Head Causal Self-Attention + Residual
  - Pre-LayerNorm + Feed-Forward Network (GELU) + Residual
  - Final LayerNorm + Linear Output Head + Softmax Cross-Entropy
"""
from __future__ import annotations
import math
from typing import Dict, List, Tuple
import numpy as np


def gelu(x: np.ndarray) -> np.ndarray:
    return 0.5 * x * (1.0 + np.tanh(math.sqrt(2.0 / math.pi) * (x + 0.044715 * (x ** 3))))


def gelu_grad(x: np.ndarray) -> np.ndarray:
    c = math.sqrt(2.0 / math.pi)
    u = c * (x + 0.044715 * (x ** 3))
    th = np.tanh(u)
    du = c * (1.0 + 3.0 * 0.044715 * (x ** 2))
    return 0.5 * (1.0 + th) + 0.5 * x * (1.0 - th * th) * du


def softmax(x: np.ndarray, axis: int = -1) -> np.ndarray:
    xm = x - np.max(x, axis=axis, keepdims=True)
    ex = np.exp(xm)
    return ex / np.sum(ex, axis=axis, keepdims=True)


def layernorm_fwd(x: np.ndarray, gamma: np.ndarray, beta: np.ndarray, eps: float = 1e-5):
    mean = x.mean(axis=-1, keepdims=True)
    var = x.var(axis=-1, keepdims=True)
    inv_std = 1.0 / np.sqrt(var + eps)
    xhat = (x - mean) * inv_std
    out = xhat * gamma + beta
    return out, (xhat, inv_std, gamma)


def layernorm_bwd(dout: np.ndarray, cache):
    xhat, inv_std, gamma = cache
    dgamma = np.sum(dout * xhat, axis=tuple(range(dout.ndim - 1)))
    dbeta = np.sum(dout, axis=tuple(range(dout.ndim - 1)))
    dxhat = dout * gamma
    d_dim = dout.shape[-1]
    dx = (inv_std / d_dim) * (
        d_dim * dxhat
        - np.sum(dxhat, axis=-1, keepdims=True)
        - xhat * np.sum(dxhat * xhat, axis=-1, keepdims=True)
    )
    return dx, dgamma, dbeta


class MiniTransformerLM:
    """Real Decoder-only Transformer from random weights with analytical backprop."""

    def __init__(self, vocab_size: int, d_model: int = 32, n_heads: int = 2, ctx_len: int = 24, d_ff: int = 64, seed: int = 42):
        assert d_model % n_heads == 0, "d_model must be divisible by n_heads"
        self.vocab_size = vocab_size
        self.d_model = d_model
        self.n_heads = n_heads
        self.head_dim = d_model // n_heads
        self.ctx_len = ctx_len
        self.d_ff = d_ff
        rng = np.random.default_rng(seed)

        s = 0.06
        self.params: Dict[str, np.ndarray] = {
            "W_tok": rng.normal(0, s, (vocab_size, d_model)).astype(np.float32),
            "W_pos": rng.normal(0, s, (ctx_len, d_model)).astype(np.float32),
            "ln1_g": np.ones(d_model, dtype=np.float32),
            "ln1_b": np.zeros(d_model, dtype=np.float32),
            "W_q": rng.normal(0, s, (d_model, d_model)).astype(np.float32),
            "W_k": rng.normal(0, s, (d_model, d_model)).astype(np.float32),
            "W_v": rng.normal(0, s, (d_model, d_model)).astype(np.float32),
            "W_o": rng.normal(0, s, (d_model, d_model)).astype(np.float32),
            "ln2_g": np.ones(d_model, dtype=np.float32),
            "ln2_b": np.zeros(d_model, dtype=np.float32),
            "W_ff1": rng.normal(0, s, (d_model, d_ff)).astype(np.float32),
            "b_ff1": np.zeros(d_ff, dtype=np.float32),
            "W_ff2": rng.normal(0, s, (d_ff, d_model)).astype(np.float32),
            "b_ff2": np.zeros(d_model, dtype=np.float32),
            "lnf_g": np.ones(d_model, dtype=np.float32),
            "lnf_b": np.zeros(d_model, dtype=np.float32),
            "W_head": rng.normal(0, s, (d_model, vocab_size)).astype(np.float32),
            "b_head": np.zeros(vocab_size, dtype=np.float32),
        }
        # AdamW state
        self.m = {k: np.zeros_like(v) for k, v in self.params.items()}
        self.v = {k: np.zeros_like(v) for k, v in self.params.items()}
        self.t = 0

    def param_count(self) -> int:
        return int(sum(p.size for p in self.params.values()))

    def forward(self, idx: np.ndarray):
        """idx: (T,) int array with T <= ctx_len."""
        T = len(idx)
        assert T <= self.ctx_len
        p = self.params
        x0 = p["W_tok"][idx] + p["W_pos"][:T]  # (T, D)

        # Block 1: Pre-LN Multi-Head Causal Self-Attention
        ln1, ln1_c = layernorm_fwd(x0, p["ln1_g"], p["ln1_b"])
        Q = ln1 @ p["W_q"]
        K = ln1 @ p["W_k"]
        V = ln1 @ p["W_v"]

        H, hd = self.n_heads, self.head_dim
        Qh = Q.reshape(T, H, hd).transpose(1, 0, 2)  # (H, T, hd)
        Kh = K.reshape(T, H, hd).transpose(1, 0, 2)
        Vh = V.reshape(T, H, hd).transpose(1, 0, 2)

        scores = (Qh @ Kh.transpose(0, 2, 1)) / math.sqrt(hd)  # (H, T, T)
        mask = np.triu(np.ones((T, T), dtype=bool), k=1)
        scores[:, mask] = -1e9
        attn = softmax(scores, axis=-1)  # (H, T, T)
        ctx_h = attn @ Vh  # (H, T, hd)
        ctx = ctx_h.transpose(1, 0, 2).reshape(T, self.d_model)
        attn_out = ctx @ p["W_o"]
        x1 = x0 + attn_out

        # Block 2: Pre-LN Feed-Forward Network (GELU)
        ln2, ln2_c = layernorm_fwd(x1, p["ln2_g"], p["ln2_b"])
        h_pre = ln2 @ p["W_ff1"] + p["b_ff1"]
        h_act = gelu(h_pre)
        ff_out = h_act @ p["W_ff2"] + p["b_ff2"]
        x2 = x1 + ff_out

        # Final LN + Output Head
        lnf, lnf_c = layernorm_fwd(x2, p["lnf_g"], p["lnf_b"])
        logits = lnf @ p["W_head"] + p["b_head"]  # (T, V)

        cache = (idx, ln1, ln1_c, Qh, Kh, Vh, attn, ctx, ln2, ln2_c, h_pre, h_act, lnf, lnf_c, mask)
        return logits, cache

    def loss_and_grads(self, idx: np.ndarray, targets: np.ndarray) -> Tuple[float, Dict[str, np.ndarray]]:
        T = len(idx)
        H, hd = self.n_heads, self.head_dim
        p = self.params
        logits, cache = self.forward(idx)
        (idx, ln1, ln1_c, Qh, Kh, Vh, attn, ctx, ln2, ln2_c, h_pre, h_act, lnf, lnf_c, mask) = cache

        probs = softmax(logits, axis=-1)
        eps = 1e-12
        loss = float(-np.mean(np.log(np.clip(probs[np.arange(T), targets], eps, 1.0))))

        dlogits = probs.copy()
        dlogits[np.arange(T), targets] -= 1.0
        dlogits /= T

        grads: Dict[str, np.ndarray] = {}
        grads["W_head"] = lnf.T @ dlogits
        grads["b_head"] = dlogits.sum(axis=0)
        dlnf = dlogits @ p["W_head"].T

        dx2, grads["lnf_g"], grads["lnf_b"] = layernorm_bwd(dlnf, lnf_c)

        # FFN backprop
        dff_out = dx2
        grads["W_ff2"] = h_act.T @ dff_out
        grads["b_ff2"] = dff_out.sum(axis=0)
        dh_act = dff_out @ p["W_ff2"].T
        dh_pre = dh_act * gelu_grad(h_pre)
        grads["W_ff1"] = ln2.T @ dh_pre
        grads["b_ff1"] = dh_pre.sum(axis=0)
        dln2 = dh_pre @ p["W_ff1"].T

        dx1_ff, grads["ln2_g"], grads["ln2_b"] = layernorm_bwd(dln2, ln2_c)
        dx1 = dx2 + dx1_ff

        # Attention backprop
        dattn_out = dx1
        grads["W_o"] = ctx.T @ dattn_out
        dctx = dattn_out @ p["W_o"].T
        dctx_h = dctx.reshape(T, H, hd).transpose(1, 0, 2)

        dattn = dctx_h @ Vh.transpose(0, 2, 1)
        dVh = attn.transpose(0, 2, 1) @ dctx_h

        # Softmax backward along last axis
        dot = np.sum(dattn * attn, axis=-1, keepdims=True)
        dscores = attn * (dattn - dot)
        dscores[:, mask] = 0.0
        dscores /= math.sqrt(hd)

        dQh = dscores @ Kh
        dKh = dscores.transpose(0, 2, 1) @ Qh

        dQ = dQh.transpose(1, 0, 2).reshape(T, self.d_model)
        dK = dKh.transpose(1, 0, 2).reshape(T, self.d_model)
        dV = dVh.transpose(1, 0, 2).reshape(T, self.d_model)

        grads["W_q"] = ln1.T @ dQ
        grads["W_k"] = ln1.T @ dK
        grads["W_v"] = ln1.T @ dV
        dln1 = dQ @ p["W_q"].T + dK @ p["W_k"].T + dV @ p["W_v"].T

        dx0_attn, grads["ln1_g"], grads["ln1_b"] = layernorm_bwd(dln1, ln1_c)
        dx0 = dx1 + dx0_attn

        dW_tok = np.zeros_like(p["W_tok"])
        np.add.at(dW_tok, idx, dx0)
        grads["W_tok"] = dW_tok
        dW_pos = np.zeros_like(p["W_pos"])
        dW_pos[:T] = dx0
        grads["W_pos"] = dW_pos

        return loss, grads

    def eval_loss(self, idx: np.ndarray, targets: np.ndarray) -> float:
        logits, _ = self.forward(idx)
        probs = softmax(logits, axis=-1)
        return float(-np.mean(np.log(np.clip(probs[np.arange(len(targets)), targets], 1e-12, 1.0))))

    def step_adamw(self, grads: Dict[str, np.ndarray], lr: float = 0.01, b1: float = 0.9, b2: float = 0.999, eps: float = 1e-8, wd: float = 0.01):
        self.t += 1
        for k, g in grads.items():
            g = np.clip(g, -2.0, 2.0)
            self.m[k] = b1 * self.m[k] + (1.0 - b1) * g
            self.v[k] = b2 * self.v[k] + (1.0 - b2) * (g * g)
            mhat = self.m[k] / (1.0 - b1 ** self.t)
            vhat = self.v[k] / (1.0 - b2 ** self.t)
            if k.startswith("W_"):
                self.params[k] -= lr * wd * self.params[k]
            self.params[k] -= lr * mhat / (np.sqrt(vhat) + eps)

    def generate(self, prompt_ids: List[int], max_new_tokens: int = 16, temperature: float = 0.5) -> List[int]:
        ids = list(prompt_ids)
        for _ in range(max_new_tokens):
            ctx = np.array(ids[-self.ctx_len:], dtype=np.int64)
            logits, _ = self.forward(ctx)
            last = logits[-1] / max(temperature, 1e-4)
            probs = softmax(last)
            next_id = int(np.argmax(probs))
            ids.append(next_id)
        return ids

    def save(self, path: str):
        np.savez(path, **self.params)
